import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes } from 'crypto';
import { LeadEntity, LeadFilesEntity, UserEntity, type LeadAttachment } from '../database/entities';
import { AttachmentsService, type UploadActor } from '../google/attachments.service';
import { GoogleService } from '../google/google.service';
import { SettingsService } from '../settings/settings.service';
import { emailShell, escapeHtml, loadEmailBrand } from '../email/shell';
import { readState, signState } from '../auth/crypto.util';
import { normalizeAttachments, subId } from '../database/task.types';
import { leadStreetAddress } from './lead-address';
import { CONFIG_KEYS, fillTemplate, readWelcome } from '../pipeline/pipeline-config';

export const UPLOAD_LINK_DAYS = 30;
/** Dec 3 (plan sets): a client file over the 25 MB single-request limit goes up in 8 MB pieces, up to 2 GB. */
export const CLIENT_MAX_BYTES = 2 * 1024 * 1024 * 1024;
export const CLIENT_CHUNK_BYTES = 8 * 1024 * 1024;
export const CLIENT_UPLOAD_STAGE = 'client_upload';
const DAY = 86_400_000;
const EMAIL = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;
const clean = (v: unknown, max = 200) => String(v ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, max);
const na = (v?: string | null) => { const t = (v || '').trim(); return /^(n\/?a|none|-+|—)$/i.test(t) ? '' : t; };

/** What the client told us at Initial Questions, as label/value lines for the email -- only what's filled in. */
export function intakeSummary(l: Partial<LeadEntity>): [string, string][] {
  const rows: [string, string][] = [
    ['Project', na(l.leadName)],
    ['Address', leadStreetAddress(l as any)],
    ['Property type', na((l as any).propertyType)],
    ['Type of project', na((l as any).potentialProjectType)],
    ['How you’d like to work with us', na((l as any).contractType)],
    ['What you have in mind', na((l as any).projectVision).slice(0, 700)],
    // Dec 3 (Edward): so the client can check we have the right details and know how we'll reach them.
    ['Your contact details', [[na((l as any).firstName), na((l as any).lastName)].filter(Boolean).join(' '), na((l as any).phone), na((l as any).email)].filter(Boolean).join(' · ')],
    ['How we’ll reach you', contactPreferences(l)],
  ];
  return rows.filter(([, v]) => !!v);
}

/** "Primary: Email, Text · Secondary: Cell Phone Call" from the lead's contact-method grid (or the single answer). */
export function contactPreferences(l: Partial<LeadEntity>): string {
  const m = ((l as any).preferredContactMatrix || {}) as Record<string, string>;
  const parts = ['Primary', 'Secondary'].map((pref) => {
    const ways = Object.keys(m).filter((k) => m[k] === pref && k !== 'No Preference');
    return ways.length ? `${pref}: ${ways.join(', ')}` : '';
  }).filter(Boolean);
  return parts.join(' · ') || na((l as any).preferredContactMethod);
}

const para = (t: string) => escapeHtml(t).replace(/\n/g, '<br>');
const LABEL = 'font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;color:#2F6F68;margin-bottom:6px;';

/**
 * The welcome email's body from the office's template (Settings → Client
 * emails): the intro (or this send's own note), what the client told us, the
 * documents they have, the other documents "if you happen to have any" (each with
 * a line on what it is), "anything else", the closing.
 */
export function welcomeBody({ tpl, vars, note, summary, items }: {
  tpl: import('../pipeline/pipeline-config').WelcomeEmailTemplate; vars: Record<string, string | number>; note: string; summary: [string, string][]; items: string[];
}) {
  const def = (i: string) => {
    const hit = Object.entries(tpl.definitions || {}).find(([k]) => k.trim().toLowerCase() === i.trim().toLowerCase());
    return hit?.[1] ? fillTemplate(hit[1], vars) : '';
  };
  // Nov 28 deck: what the client said they have, then every other document "if you happen to have any".
  const asked = new Set(items.map((i) => i.trim().toLowerCase()));
  const others = Object.keys(tpl.definitions || {}).filter((k) => k.trim() && !asked.has(k.trim().toLowerCase()));
  const intro = (t: string) => `<p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#43514D;">${para(fillTemplate(t, vars))}</p>`;
  const list = (names: string[]) => `<ul style="margin:0 0 16px;padding-left:18px;font-size:13px;line-height:1.6;color:#0B1A12;">${names.map((i) => {
    const d = def(i);
    return `<li style="margin-bottom:4px;"><b>${escapeHtml(i)}</b>${d ? `<span style="color:#43514D;"> — ${para(d)}</span>` : ''}</li>`;
  }).join('')}</ul>`;
  return `
      <p style="margin:0 0 16px;font-size:13.5px;line-height:1.6;color:#43514D;">Thank you for taking the time to walk us through your project. ${note ? para(note) : para(fillTemplate(tpl.intro, vars))}</p>
      ${summary.length ? `<div style="${LABEL}">What you told us</div>
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px;font-size:13px;color:#0B1A12;">
        ${summary.map(([k, v]) => `<tr><td style="padding:3px 16px 3px 0;color:#7E9B93;vertical-align:top;white-space:nowrap;">${escapeHtml(k)}</td><td style="padding:3px 0;line-height:1.5;">${para(v)}</td></tr>`).join('')}
      </table>` : ''}
      ${items.length ? `<div style="${LABEL}">${escapeHtml(fillTemplate(tpl.documentsHeading, vars))}</div>
      ${tpl.haveIntro ? intro(tpl.haveIntro) : ''}
      ${list(items)}` : ''}
      ${others.length ? `<div style="${LABEL}">${escapeHtml(fillTemplate(tpl.othersHeading, vars))}</div>
      ${items.length ? (tpl.othersIntro ? intro(tpl.othersIntro) : '') : intro(tpl.noneYet)}
      ${list(others)}` : ''}
      ${tpl.moreDocuments ? `<p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#43514D;">${para(fillTemplate(tpl.moreDocuments, vars))}</p>` : ''}
      <p style="margin:0;font-size:13px;line-height:1.6;color:#43514D;">${para(fillTemplate(tpl.closing, vars))}</p>
      ${tpl.privacy ? `<p style="margin:18px 0 0;padding-top:12px;border-top:1px solid #E3E8E5;font-size:11.5px;line-height:1.55;color:#7E9B93;">${para(fillTemplate(tpl.privacy, vars))}</p>` : ''}`;
}

/**
 * The client welcome email (F11): after Initial Questions, a thank-you, a
 * summary of what they told us, the documents we still need ("homework"),
 * and a private link to upload them -- no account needed. Uploads land in
 * the lead's Files under "Uploaded by the client" and the person who sent the
 * email is told. A new email, or turning the link off, retires older links.
 */
@Injectable()
export class ClientWelcomeService {
  private readonly log = new Logger('ClientWelcome');

  constructor(
    @InjectRepository(LeadFilesEntity) private readonly files: Repository<LeadFilesEntity>,
    @InjectRepository(LeadEntity) private readonly leads: Repository<LeadEntity>,
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    private readonly attachments: AttachmentsService,
    private readonly google: GoogleService,
    private readonly settings: SettingsService,
  ) {}

  private async row(leadId: string) {
    return (await this.files.findOneBy({ leadId })) || this.files.create({ leadId, attachments: [] });
  }

  private live(r: LeadFilesEntity | null) {
    return !!r?.uploadNonce && !!r.uploadExpiresAt && r.uploadExpiresAt > new Date().toISOString();
  }

  /** For the lead panel: sent when / to whom, link live until, what's been uploaded. */
  async status(leadId: string) {
    const r = await this.files.findOneBy({ leadId });
    const uploads = normalizeAttachments(r?.attachments).filter((a: any) => a.stage === CLIENT_UPLOAD_STAGE);
    return {
      sentAt: r?.welcomeSentAt || null, sentTo: r?.welcomeSentTo || null, sentBy: r?.welcomeSentBy || null,
      linkLive: this.live(r), expiresAt: this.live(r) ? r!.uploadExpiresAt : null, items: r?.uploadItems || [],
      uploads: uploads.length,
    };
  }

  private async link(leadId: string, nonce: string) {
    const token = signState({ mode: 'lead-upload', leadId, n: nonce }, await this.settings.jwtSecret());
    return `${(await this.settings.baseUrl()) || ''}/upload?token=${encodeURIComponent(token)}`;
  }

  async send(leadId: string, dto: { to?: string; note?: string; items?: string[] }, actor: UploadActor) {
    const lead = await this.leads.findOneBy({ id: leadId });
    if (!lead) throw new NotFoundException('Lead not found');
    const to = clean(dto.to || lead.email, 200);
    if (!EMAIL.test(to)) throw new BadRequestException('Give the client’s email address.');
    if (!(await this.google.isConnected())) throw new BadRequestException('No Google account is connected for sending mail (Settings → Integrations).');
    const items = (Array.isArray(dto.items) ? dto.items : lead.homeworkCompleted || []).map((x) => clean(x, 80)).filter(Boolean).slice(0, 40);

    const r = await this.row(leadId);
    r.uploadNonce = randomBytes(9).toString('base64url');
    r.uploadItems = items;
    r.uploadExpiresAt = new Date(Date.now() + UPLOAD_LINK_DAYS * DAY).toISOString();
    const url = await this.link(leadId, r.uploadNonce);

    const brand = await loadEmailBrand(this.settings);
    const first = na(lead.goByName) || na(lead.firstName) || (na(lead.leadName) || '').split(/\s+/)[0] || 'there';
    const note = String(dto.note || '').trim().slice(0, 3000);
    const summary = intakeSummary(lead);
    const tpl = readWelcome(await this.settings.get(CONFIG_KEYS.welcomeEmail).catch(() => null));
    const vars = { project: na(lead.leadName) || 'your project', days: UPLOAD_LINK_DAYS };
    const body = welcomeBody({ tpl, vars, note, summary, items });
    await this.google.sendMail({
      to, replyTo: actor.id ? (await this.users.findOneBy({ id: actor.id }))?.email || undefined : undefined,
      subject: fillTemplate(tpl.subject, vars),
      html: emailShell({ brand, eyebrow: 'Welcome', title: `Hi ${escapeHtml(first)},`, body, cta: { label: 'Upload your documents', url }, footer: `Sent by ${escapeHtml(actor.name)} at ${escapeHtml(brand.companyName)}.` }),
    });
    Object.assign(r, { welcomeSentAt: new Date().toISOString(), welcomeSentTo: to, welcomeSentBy: actor.name, welcomeSentById: actor.id || '', updatedAt: new Date().toISOString() });
    await this.files.save(r);
    return { ...(await this.status(leadId)), url };
  }

  /** Turn the link off -- nothing more can be uploaded with it. */
  async disable(leadId: string) {
    const r = await this.files.findOneBy({ leadId });
    if (r) { r.uploadNonce = ''; r.uploadExpiresAt = ''; await this.files.save(r); }
    return this.status(leadId);
  }

  // ------------------------------------------------------------------ the client's side (no account)

  private async resolve(token: string) {
    const data = readState(String(token || ''), await this.settings.jwtSecret(), UPLOAD_LINK_DAYS * DAY);
    if (!data || data.mode !== 'lead-upload' || typeof data.leadId !== 'string') throw new BadRequestException('This upload link isn’t valid or has expired — ask us for a new one.');
    const r = await this.files.findOneBy({ leadId: data.leadId });
    if (!r || !this.live(r) || r.uploadNonce !== data.n) throw new BadRequestException('This upload link has been replaced or turned off — ask us for a new one.');
    const lead = await this.leads.findOneBy({ id: data.leadId });
    if (!lead) throw new NotFoundException('Not found');
    return { r, lead };
  }

  /** What the upload page shows: whose project, what we asked for, what's already here (names only). */
  async publicView(token: string) {
    const { r, lead } = await this.resolve(token);
    const brand = await loadEmailBrand(this.settings);
    const mine = normalizeAttachments(r.attachments).filter((a: any) => a.stage === CLIENT_UPLOAD_STAGE) as LeadAttachment[];
    return {
      company: brand.companyName, accent: brand.accent,
      project: na(lead.leadName) || 'your project', firstName: na(lead.goByName) || na(lead.firstName) || '',
      items: r.uploadItems || [], expiresAt: r.uploadExpiresAt,
      uploaded: mine.map((a) => ({ name: a.name, ...(a.kind === 'link' ? { link: true } : {}), item: a.stageName === 'Uploaded by the client' ? '' : (a.stageName || '').replace(/^Client: /, ''), at: a.uploadedAt })),
    };
  }

  async publicUpload(token: string, files: any[], item?: string) {
    const { r, lead } = await this.resolve(token);
    if (!files?.length) throw new BadRequestException('Choose a file to upload.');
    const who = [na(lead.firstName), na(lead.lastName)].filter(Boolean).join(' ') || na(lead.leadName) || 'Client';
    const label = clean(item, 80);
    const added = (await this.attachments.upload(files, `Lead ${lead.id} - ${na(lead.leadName) || 'client'}`.slice(0, 100), { name: `${who} (client)` }))
      .map((a) => ({ ...a, stage: CLIENT_UPLOAD_STAGE, stageName: label ? `Client: ${label}` : 'Uploaded by the client' }));
    const fresh = (await this.files.findOneBy({ leadId: lead.id })) || r;
    fresh.attachments = [...normalizeAttachments(fresh.attachments), ...added];
    fresh.updatedAt = new Date().toISOString();
    await this.files.save(fresh);
    void this.notify(fresh, lead, added.map((a) => a.name), label).catch((e) => this.log.warn('Upload notice not sent: ' + (e as Error).message));
    return this.publicView(token);
  }

  /**
   * Nov 28 deck: a link instead of a file (Dropbox, Google Drive, OneDrive, a website),
   * with a note on what it is. Filed with the client's uploads.
   */
  async publicLink(token: string, body: { url?: string; note?: string; item?: string }) {
    const { r, lead } = await this.resolve(token);
    const raw = String(body?.url || '').trim();
    let url: URL;
    try { url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`); } catch { throw new BadRequestException('That doesn’t look like a web link — copy it from your browser and try again.'); }
    if (!/^https?:$/.test(url.protocol) || !url.hostname.includes('.')) throw new BadRequestException('That doesn’t look like a web link — copy it from your browser and try again.');
    if (url.href.length > 2000) throw new BadRequestException('That link is too long.');
    const note = clean(body?.note, 500);
    const label = clean(body?.item, 80);
    const who = [na(lead.firstName), na(lead.lastName)].filter(Boolean).join(' ') || na(lead.leadName) || 'Client';
    const host = url.hostname.replace(/^www\./, '');
    const att: LeadAttachment = {
      id: subId('att'), kind: 'link', url: url.href, name: (note ? `${host} — ${note}` : host).slice(0, 200), ...(note ? { note } : {}),
      uploadedBy: `${who} (client)`, uploadedAt: new Date().toISOString(),
      stage: CLIENT_UPLOAD_STAGE, stageName: label ? `Client: ${label}` : 'Uploaded by the client',
    };
    const fresh = (await this.files.findOneBy({ leadId: lead.id })) || r;
    fresh.attachments = [...normalizeAttachments(fresh.attachments), att];
    fresh.updatedAt = new Date().toISOString();
    await this.files.save(fresh);
    void this.notify(fresh, lead, [`${att.name} (link: ${url.href})`], label).catch((e) => this.log.warn('Upload notice not sent: ' + (e as Error).message));
    return this.publicView(token);
  }

  private chunked = new Map<string, { leadId: string; session: string; name: string; mimeType: string; size: number; label: string; at: number }>();

  /** Start a big file (a full plan set): a resumable Drive upload the browser fills in 8 MB pieces. */
  async startChunked(token: string, f: { name?: string; size?: number; mimeType?: string; item?: string }) {
    const { lead } = await this.resolve(token);
    const name = clean(f.name, 200);
    const size = Number(f.size);
    if (!name) throw new BadRequestException('The file needs a name.');
    if (!Number.isFinite(size) || size <= 0) throw new BadRequestException('That file is empty.');
    if (size > CLIENT_MAX_BYTES) throw new BadRequestException(`${name} is larger than 2 GB — please send a link to it instead.`);
    this.attachments.assertAllowed(name);
    if (!(await this.google.isConnected())) throw new BadRequestException('Uploads aren’t available right now — please reply to our email instead.');
    for (const [k, v] of this.chunked) if (Date.now() - v.at > DAY) this.chunked.delete(k);
    const mimeType = clean(f.mimeType, 120) || 'application/octet-stream';
    const parentId = await this.google.folderForScope(`Lead ${lead.id} - ${na(lead.leadName) || 'client'}`.slice(0, 100));
    const session = await this.google.startResumable({ name, mimeType, size, parentId });
    const id = randomBytes(12).toString('hex');
    this.chunked.set(id, { leadId: lead.id, session, name, mimeType, size, label: clean(f.item, 80), at: Date.now() });
    return { id, chunkSize: CLIENT_CHUNK_BYTES };
  }

  /** One piece. The last one files it on the lead like any client upload and returns the page. */
  async putChunk(token: string, id: string, offset: number, chunk: Buffer) {
    const { lead } = await this.resolve(token);
    const up = this.chunked.get(id);
    if (!up || up.leadId !== lead.id) throw new NotFoundException('That upload has expired — please choose the file again.');
    if (!chunk?.length) throw new BadRequestException('Nothing was sent.');
    if (offset < 0 || offset + chunk.length > up.size) throw new BadRequestException('More was sent than the file holds.');
    const res = await this.google.putResumableChunk(up.session, chunk, offset, up.size);
    up.at = Date.now();
    if (!res.done) return { done: false, received: res.received || offset + chunk.length };
    this.chunked.delete(id);
    const who = [na(lead.firstName), na(lead.lastName)].filter(Boolean).join(' ') || na(lead.leadName) || 'Client';
    const att = {
      id: subId('att'), name: res.file.name || up.name, kind: 'drive' as const, driveId: res.file.id, webViewLink: res.file.webViewLink,
      size: Number(res.file.size) || up.size, mimeType: res.file.mimeType || up.mimeType,
      uploadedBy: `${who} (client)`, uploadedAt: new Date().toISOString(),
      stage: CLIENT_UPLOAD_STAGE, stageName: up.label ? `Client: ${up.label}` : 'Uploaded by the client',
    };
    const fresh = (await this.files.findOneBy({ leadId: lead.id })) || this.files.create({ leadId: lead.id, attachments: [] });
    fresh.attachments = [...normalizeAttachments(fresh.attachments), att as any];
    fresh.updatedAt = new Date().toISOString();
    await this.files.save(fresh);
    void this.notify(fresh, lead, [att.name], up.label).catch((e) => this.log.warn('Upload notice not sent: ' + (e as Error).message));
    this.log.log(`Client upload for ${lead.id}: ${att.name} (${Math.round(up.size / 1048576)} MB, in pieces)`);
    return { done: true, received: up.size, view: await this.publicView(token) };
  }

  /** Tell whoever sent the welcome email that files came in. */
  private async notify(r: LeadFilesEntity, lead: LeadEntity, names: string[], item: string) {
    if (!r.welcomeSentById || !(await this.google.isConnected())) return;
    const user = await this.users.findOneBy({ id: r.welcomeSentById });
    if (!user?.email) return;
    const brand = await loadEmailBrand(this.settings);
    const base = (await this.settings.baseUrl()) || '';
    await this.google.sendMail({
      to: user.email,
      subject: /\(link: /.test(names[0] || '') ? `${na(lead.leadName) || 'A client'} sent a link` : `${na(lead.leadName) || 'A client'} uploaded ${names.length} file${names.length === 1 ? '' : 's'}`,
      html: emailShell({
        brand, eyebrow: 'Client upload', title: `${escapeHtml(na(lead.leadName) || 'A client')} sent documents`,
        body: `<p style="margin:0 0 10px;font-size:13.5px;color:#43514D;">${item ? `For <b>${escapeHtml(item)}</b>:` : 'New files:'}</p><ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.7;">${names.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}</ul>`,
        cta: { label: 'Open the lead', url: `${base}/pipeline` }, footer: 'They’re in the lead’s Files tab, under “Uploaded by the client”.',
      }),
    });
  }
}
