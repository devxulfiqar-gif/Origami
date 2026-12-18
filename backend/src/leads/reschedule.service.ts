import { BadRequestException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DealEntity, LeadEntity, UserEntity } from '../database/entities';
import { SettingsService } from '../settings/settings.service';
import { loadEmailBrand } from '../email/shell';
import { readState, signState } from '../auth/crypto.util';
import { NotifyHub } from '../notifications/notify-hub.service';

export type MeetingKind = 'meeting' | 'site';
const DAY = 86_400_000;
/** The link in an invite keeps working for a while after the meeting -- they may write late. */
export const RESCHEDULE_LINK_DAYS = 120;
const LABEL: Record<MeetingKind, string> = { meeting: 'virtual meeting', site: 'site visit' };
const na = (v?: string | null) => { const t = (v || '').trim(); return /^(n\/?a|none|-+|—)$/i.test(t) ? '' : t; };

/** 1–3 suggested times: real dates, at least an hour ahead, within ~4 months, no repeats, in order. */
export function cleanTimes(raw: unknown, now = Date.now()): string[] {
  const list = (Array.isArray(raw) ? raw : []).map((t) => new Date(String(t ?? '')).getTime()).filter((t) => Number.isFinite(t));
  const ok = [...new Set(list)].filter((t) => t >= now + 3_600_000 && t <= now + RESCHEDULE_LINK_DAYS * DAY).sort((a, b) => a - b).slice(0, 3);
  return ok.map((t) => new Date(t).toISOString());
}

/**
 * Nov 28 deck (slide 4): "is there a rescheduling option?" -- the invite carries a
 * private link where the client suggests up to three other times with a note.
 * The lead's owner is told and picks one on the lead, which updates the same
 * calendar invite. The office keeps control of its calendar.
 */
@Injectable()
export class RescheduleService {
  private readonly log = new Logger('Reschedule');

  constructor(
    @InjectRepository(LeadEntity) private readonly leads: Repository<LeadEntity>,
    @InjectRepository(DealEntity) private readonly deals: Repository<DealEntity>,
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    private readonly settings: SettingsService,
    @Optional() private readonly hub?: NotifyHub,
  ) {}

  async link(leadId: string, kind: MeetingKind) {
    if (kind !== 'meeting' && kind !== 'site') throw new BadRequestException('Unknown meeting.');
    if (!(await this.leads.findOneBy({ id: leadId }))) throw new NotFoundException('Lead not found');
    const token = signState({ mode: 'lead-resched', leadId, kind }, await this.settings.jwtSecret());
    return { url: `${(await this.settings.baseUrl()) || ''}/reschedule?token=${encodeURIComponent(token)}` };
  }

  private async resolve(token: string) {
    const data = readState(String(token || ''), await this.settings.jwtSecret(), RESCHEDULE_LINK_DAYS * DAY);
    if (!data || data.mode !== 'lead-resched' || typeof data.leadId !== 'string' || (data.kind !== 'meeting' && data.kind !== 'site')) {
      throw new BadRequestException('This link isn’t valid or has expired — just reply to our email and we’ll find a time.');
    }
    const lead = await this.leads.findOneBy({ id: data.leadId });
    if (!lead) throw new NotFoundException('Not found');
    return { lead, kind: data.kind as MeetingKind };
  }

  async publicView(token: string) {
    const { lead, kind } = await this.resolve(token);
    const brand = await loadEmailBrand(this.settings);
    const req = lead.rescheduleRequest && lead.rescheduleRequest.kind === kind ? lead.rescheduleRequest : null;
    return {
      company: brand.companyName, accent: brand.accent, kind, label: LABEL[kind],
      project: na(lead.leadName) || 'your project', firstName: na(lead.goByName) || na(lead.firstName) || '',
      currentAt: (kind === 'meeting' ? lead.virtualMeetingAt : lead.siteVisitAt) || null,
      requested: req ? { times: req.times, note: req.note, at: req.at } : null,
    };
  }

  async publicRequest(token: string, body: { times?: unknown; note?: unknown }) {
    const { lead, kind } = await this.resolve(token);
    const times = cleanTimes(body?.times);
    if (!times.length) throw new BadRequestException('Pick at least one time that’s more than an hour from now.');
    const note = String(body?.note ?? '').replace(/\s+/g, ' ').trim().slice(0, 500);
    lead.rescheduleRequest = { kind, times, note, at: new Date().toISOString() };
    await this.leads.save(lead);
    const when = times.map((t) => new Date(t).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles' })).join(' · ');
    const deal = await this.deals.findOneBy({ id: lead.id });
    if (deal) {
      const date = new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      deal.timeline = [...((deal.timeline as unknown[]) || []), { date, at: new Date().toISOString(), action: `Client asked to move the ${LABEL[kind]}: ${when} (Pacific)${note ? ` — “${note}”` : ''}`, role: 'Client', type: 'auto', by: '' }];
      await this.deals.save(deal);
    }
    void this.notify(lead, deal, kind, when, note).catch((e) => this.log.warn('Reschedule notice not sent: ' + (e as Error).message));
    return this.publicView(token);
  }

  /** Staff handled it (picked a time, or called them): the request goes away. */
  async clear(leadId: string) {
    const lead = await this.leads.findOneBy({ id: leadId });
    if (!lead) throw new NotFoundException('Lead not found');
    lead.rescheduleRequest = null;
    await this.leads.save(lead);
    return { ok: true };
  }

  private async notify(lead: LeadEntity, deal: DealEntity | null, kind: MeetingKind, when: string, note: string) {
    if (!this.hub) return;
    const all = await this.users.find();
    const owner = deal?.assignee ? all.find((u) => u.name === deal.assignee && u.status !== 'suspended') : undefined;
    const to = owner ? [owner.id] : all.filter((u) => u.roleKey === 'admin' && u.status !== 'suspended' && u.status !== 'pending').map((u) => u.id);
    await this.hub.deliver(to, 'lead_reschedule', {
      title: `${na(lead.leadName) || 'A client'} asked to move the ${LABEL[kind]}`,
      body: `Suggested: ${when} (Pacific).${note ? ` “${note}”` : ''} Pick one on the lead to update the invite.`,
      path: `/pipeline?lead=${encodeURIComponent(lead.id)}`,
    });
  }
}
