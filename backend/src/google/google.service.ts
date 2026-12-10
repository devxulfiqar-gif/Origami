import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { SettingsService } from '../settings/settings.service';
import { deliverableOnly } from '../mail/reserved';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';
const GMAIL_SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
const DRIVE_FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';
/** Office formats Drive can open as its own kind of file (and so export as PDF). */
const GOOGLE_EQUIVALENT: Record<string, string> = {
  'application/msword': 'application/vnd.google-apps.document',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'application/vnd.google-apps.document',
  'application/rtf': 'application/vnd.google-apps.document',
  'application/vnd.oasis.opendocument.text': 'application/vnd.google-apps.document',
  'application/vnd.ms-excel': 'application/vnd.google-apps.spreadsheet',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'application/vnd.google-apps.spreadsheet',
  'application/vnd.oasis.opendocument.spreadsheet': 'application/vnd.google-apps.spreadsheet',
  'text/csv': 'application/vnd.google-apps.spreadsheet',
  'application/vnd.ms-powerpoint': 'application/vnd.google-apps.presentation',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'application/vnd.google-apps.presentation',
  'application/vnd.oasis.opendocument.presentation': 'application/vnd.google-apps.presentation',
};
const DOCS_URL = 'https://docs.googleapis.com/v1/documents';
const DRIVE_FILE_FIELDS = 'id,name,mimeType,size,webViewLink,iconLink,thumbnailLink,createdTime';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
/** Google caps uploadType=multipart at 5 MB; anything larger goes resumable. */
const MULTIPART_LIMIT = 5 * 1024 * 1024;

/** Scopes for the workspace account that sends mail and owns Drive files. */
export const WORKSPACE_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/drive',
  // calendar.events: create/update the real events scheduling writes.
  // calendar.freebusy: read only whether a calendar is busy at a time, for
  // anyone whose calendar the connected account can see -- not their event
  // details or attendees, just yes/no availability.
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.freebusy',
];

/** Scopes for a person connecting their OWN Gmail (Nov 13): read, send and draft their mail -- nothing else. */
// Nov 27 (Weekly Sync): + gmail.modify, so a message opened in Odin is marked read in Gmail too.
export const MY_MAIL_SCOPES = ['openid', 'email', 'profile', 'https://www.googleapis.com/auth/gmail.readonly', 'https://www.googleapis.com/auth/gmail.send', 'https://www.googleapis.com/auth/gmail.compose', 'https://www.googleapis.com/auth/gmail.modify'];

/** Scopes for "Sign in with Google" — identity only. */
export const LOGIN_SCOPES = ['openid', 'email', 'profile'];

/**
 * Scopes for a staff member connecting their OWN calendar -- deliberately not
 * the workspace scopes: this account may not even be the same one the
 * office's shared connection uses, and nothing here should be able to send
 * mail or touch Drive as that person. `calendar.events` (rather than the
 * full `calendar` scope) lets Origami create/update events the person makes
 * from My Calendar without being able to see or touch their calendar list.
 */
export const MY_CALENDAR_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/calendar.events',
  // Nov 13: read the "Notes by Gemini" Docs shared with them, so notes of meetings they attend (not organise),
  // and on another domain (apogeec.com), still reach Origami.
  'https://www.googleapis.com/auth/drive.readonly',
];

export interface GoogleProfile {
  sub: string;
  email: string;
  name?: string;
  picture?: string;
  email_verified?: boolean;
}

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
  iconLink?: string;
  thumbnailLink?: string;
  createdTime?: string;
}

@Injectable()
export class GoogleService {
  private readonly log = new Logger('GoogleService');
  /** Cached workspace access token (they last an hour). */
  private accessToken: { value: string; expiresAt: number } | null = null;
  /** Resolved Drive folder ids, keyed by `parent/name`. */
  private folderIds = new Map<string, string>();

  constructor(private readonly settings: SettingsService) {}

  // ---------------------------------------------------------------- config

  /**
   * The OAuth client to use. The company connection (Gmail, Drive, shared
   * calendars) can have its own client -- one in an "Internal" Google Cloud
   * project, which Google doesn't put through app verification or a security
   * assessment because only the company's own Workspace accounts can use it.
   * Sign-in and My Calendar always use the main (public) client. With no
   * separate client set, everything uses the main one, as before.
   */
  async credentials(purpose: 'public' | 'workspace' = 'public'): Promise<{ clientId: string; clientSecret: string; redirectUri: string }> {
    if (purpose === 'workspace') {
      const wid = (await this.settings.get('google.workspaceClientId')) || '';
      const wsecret = (await this.settings.get('google.workspaceClientSecret')) || '';
      if (wid && wsecret) return { clientId: wid, clientSecret: wsecret, redirectUri: await this.redirectUri() };
    }
    const clientId = (await this.settings.get('google.clientId')) || '';
    const clientSecret = (await this.settings.get('google.clientSecret')) || '';
    if (!clientId || !clientSecret) {
      throw new BadRequestException(
        'Google is not configured. Add the Client ID and Client Secret under Settings -> Integrations -> Google Workspace.',
      );
    }
    return { clientId, clientSecret, redirectUri: await this.redirectUri() };
  }

  async isConfigured(): Promise<boolean> {
    return !!(await this.settings.get('google.clientId')) && !!(await this.settings.get('google.clientSecret'));
  }

  /** The single redirect URI to register in the Google Cloud console. */
  async redirectUri(): Promise<string> {
    const base = await this.settings.baseUrl();
    if (!base) {
      throw new BadRequestException(
        'App base URL is not set. Add it under Settings -> Integrations -> Google Workspace so Google knows where to send users back.',
      );
    }
    return `${base}/api/google/callback`;
  }

  /** Where the browser should be sent to start a consent flow. */
  async consentUrl(mode: 'connect' | 'login' | 'my-calendar' | 'my-mail', state: string): Promise<string> {
    const { clientId, redirectUri } = await this.credentials(mode === 'connect' ? 'workspace' : 'public');
    const scopes = mode === 'connect' ? WORKSPACE_SCOPES : mode === 'my-calendar' ? MY_CALENDAR_SCOPES : mode === 'my-mail' ? MY_MAIL_SCOPES : LOGIN_SCOPES;
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: scopes.join(' '),
      state,
      include_granted_scopes: 'true',
    });
    if (mode === 'connect' || mode === 'my-calendar' || mode === 'my-mail') {
      // Offline + forced consent is the only way Google hands back a refresh token.
      params.set('access_type', 'offline');
      params.set('prompt', 'consent');
    } else {
      params.set('prompt', 'select_account');
    }
    const hd = await this.settings.get('google.hostedDomain');
    // Personal connections may be on another domain (Nov 13: apogeec.com and the Origami one).
    if (hd && mode !== 'my-mail' && mode !== 'my-calendar') params.set('hd', hd);
    return `${AUTH_URL}?${params.toString()}`;
  }

  // ----------------------------------------------------------------- OAuth

  async exchangeCode(code: string, mode: 'connect' | 'login' | 'my-calendar' | 'my-mail' = 'login'): Promise<{ access_token: string; refresh_token?: string; expires_in: number }> {
    const { clientId, clientSecret, redirectUri } = await this.credentials(mode === 'connect' ? 'workspace' : 'public');
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }).toString(),
    });
    const body: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      this.log.error(`Token exchange failed: ${JSON.stringify(body)}`);
      throw new BadRequestException(body?.error_description || 'Google rejected the sign-in.');
    }
    return body;
  }

  async profile(accessToken: string): Promise<GoogleProfile> {
    const res = await fetch(USERINFO_URL, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!res.ok) throw new BadRequestException('Could not read the Google profile.');
    return (await res.json()) as GoogleProfile;
  }

  /** Store the workspace refresh token so the server can send mail on its own. */
  async saveConnection(refreshToken: string | undefined, profile: GoogleProfile) {
    if (refreshToken) await this.settings.set('google.refreshToken', refreshToken);
    await this.settings.set('google.connectedEmail', profile.email);
    if (!(await this.settings.get('google.senderEmail'))) {
      await this.settings.set('google.senderEmail', profile.email);
    }
    await this.settings.set('google.connectedAt', new Date().toISOString());
    this.accessToken = null;
  }

  async disconnect() {
    await this.settings.set('google.refreshToken', '');
    await this.settings.set('google.connectedEmail', '');
    await this.settings.set('google.connectedAt', '');
    await this.settings.set('google.attachmentsFolderId', '');
    this.accessToken = null;
    this.folderIds.clear();
  }

  async status() {
    const connectedEmail = (await this.settings.get('google.connectedEmail')) || '';
    const hasRefresh = !!(await this.settings.get('google.refreshToken'));
    let redirectUri = '';
    try { redirectUri = await this.redirectUri(); } catch { /* base URL not set yet */ }
    return {
      configured: await this.isConfigured(),
      connected: hasRefresh && !!connectedEmail,
      connectedEmail,
      connectedAt: (await this.settings.get('google.connectedAt')) || '',
      senderEmail: (await this.settings.get('google.senderEmail')) || connectedEmail,
      redirectUri,
      scopes: WORKSPACE_SCOPES,
    };
  }

  /** A live access token for the connected workspace account. */
  async workspaceToken(): Promise<string> {
    if (this.accessToken && this.accessToken.expiresAt > Date.now() + 60_000) return this.accessToken.value;
    const refreshToken = await this.settings.get('google.refreshToken');
    if (!refreshToken) {
      throw new BadRequestException(
        'No Google account is connected. Connect one under Settings -> Integrations -> Google Workspace.',
      );
    }
    const { clientId, clientSecret } = await this.credentials('workspace');
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        refresh_token: refreshToken,
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'refresh_token',
      }).toString(),
    });
    const body: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      this.log.error(`Refresh failed: ${JSON.stringify(body)}`);
      throw new BadRequestException('The Google connection expired. Reconnect it in Settings.');
    }
    this.accessToken = { value: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 };
    return this.accessToken.value;
  }

  // ------------------------------------------------------------------ mail

  /** Send an HTML email through Gmail as the connected workspace account. */
  async sendMail(opts: {
    to: string; subject: string; html: string; text?: string; cc?: string; bcc?: string;
    /** Where replies go, when not the sending account (e.g. the RFI's owner). */
    replyTo?: string;
    attachments?: Array<{ filename: string; mimeType: string; content: Buffer }>;
  }) {
    // Dec 10: never mail reserved example/test domains (seeded demo accounts) -- they only bounce.
    opts = { ...opts, to: deliverableOnly(opts.to), cc: deliverableOnly(opts.cc) || undefined, bcc: deliverableOnly(opts.bcc) || undefined };
    if (!opts.to) {
      this.log.log(`Skipped "${opts.subject}": no deliverable recipient`);
      return { id: '', threadId: '', from: '', to: '' };
    }
    const token = await this.workspaceToken();
    const from = (await this.settings.get('google.senderEmail')) || (await this.settings.get('google.connectedEmail')) || '';
    const raw = buildMime({ ...opts, from });
    const res = await fetch(GMAIL_SEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw }),
    });
    const body: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      this.log.error(`Gmail send failed: ${JSON.stringify(body)}`);
      throw new BadRequestException(body?.error?.message || 'Gmail rejected the message.');
    }
    this.log.log(`Sent "${opts.subject}" to ${opts.to}`);
    return { id: body.id as string, threadId: body.threadId as string, from, to: opts.to };
  }

  // ----------------------------------------------------------------- drive

  /** True when a Google account is connected — never throws, unlike credentials(). */
  async isConnected(): Promise<boolean> {
    return !!(await this.settings.get('google.refreshToken')) && !!(await this.settings.get('google.connectedEmail'));
  }

  /** Escape a value for use inside a Drive `q` string literal. */
  private q(value: string): string {
    return value.replace(/['\\]/g, '\\$&');
  }

  /** Find a folder by name (optionally within a parent), creating it if absent. */
  async ensureFolder(name: string, parentId?: string): Promise<string> {
    const cacheKey = `${parentId ?? 'root'}/${name}`;
    const cached = this.folderIds.get(cacheKey);
    if (cached) return cached;

    const token = await this.workspaceToken();
    const clauses = [
      `name = '${this.q(name)}'`,
      `mimeType = '${FOLDER_MIME}'`,
      'trashed = false',
      parentId ? `'${this.q(parentId)}' in parents` : '',
    ].filter(Boolean);
    const params = new URLSearchParams({ q: clauses.join(' and '), fields: 'files(id)', pageSize: '1' });
    const found = await fetch(`${DRIVE_FILES_URL}?${params}`, { headers: { Authorization: `Bearer ${token}` } });
    const foundBody: any = await found.json().catch(() => ({}));
    const existing = foundBody?.files?.[0]?.id;
    if (existing) {
      this.folderIds.set(cacheKey, existing);
      return existing;
    }

    const made = await fetch(`${DRIVE_FILES_URL}?fields=id`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, mimeType: FOLDER_MIME, ...(parentId ? { parents: [parentId] } : {}) }),
    });
    const madeBody: any = await made.json().catch(() => ({}));
    if (!made.ok) throw new BadRequestException(madeBody?.error?.message || 'Could not create the Drive folder.');
    this.folderIds.set(cacheKey, madeBody.id);
    return madeBody.id;
  }

  /** The shared root folder every Origami attachment lives under. */
  async attachmentsRootId(): Promise<string> {
    const saved = await this.settings.get('google.attachmentsFolderId');
    if (saved) return saved;
    const name = (await this.settings.get('google.attachmentsFolder')) || 'Origami Attachments';
    const id = await this.ensureFolder(name);
    await this.settings.set('google.attachmentsFolderId', id);
    return id;
  }

  /** A per-scope subfolder, e.g. "Project 12" or "Request Log". */
  async folderForScope(scope: string): Promise<string> {
    return this.ensureFolder(scope || 'General', await this.attachmentsRootId());
  }

  /**
   * Resolve (creating as needed) a nested folder path under a named root, so the
   * Drive mirrors the tree people see rather than dumping everything flat.
   */
  async folderForPath(root: string, segments: string[]): Promise<string> {
    let parent = await this.ensureFolder(root);
    for (const segment of segments) {
      const clean = (segment || '').trim();
      if (!clean) continue;
      parent = await this.ensureFolder(clean, parent);
    }
    return parent;
  }

  /** Upload a file into Drive. Small files go multipart, larger ones resumable. */
  async uploadDriveFile(opts: { name: string; mimeType: string; buffer: Buffer; parentId: string }): Promise<DriveFile> {
    const token = await this.workspaceToken();
    const metadata = { name: opts.name, parents: [opts.parentId] };
    const mimeType = opts.mimeType || 'application/octet-stream';

    if (opts.buffer.length <= MULTIPART_LIMIT) {
      const boundary = 'origami_up_' + Math.random().toString(36).slice(2);
      const body = Buffer.concat([
        Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`, 'utf8'),
        Buffer.from(`--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`, 'utf8'),
        opts.buffer,
        Buffer.from(`\r\n--${boundary}--`, 'utf8'),
      ]);
      const res = await fetch(`${DRIVE_UPLOAD_URL}?uploadType=multipart&supportsAllDrives=true&fields=${DRIVE_FILE_FIELDS}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: body as any,
      });
      const out: any = await res.json().catch(() => ({}));
      if (!res.ok) {
        this.log.error(`Drive upload failed: ${JSON.stringify(out)}`);
        throw new BadRequestException(out?.error?.message || 'Drive rejected the upload.');
      }
      return out as DriveFile;
    }

    // Resumable: ask for a session URL, then send the whole buffer in one PUT.
    const start = await fetch(`${DRIVE_UPLOAD_URL}?uploadType=resumable&supportsAllDrives=true&fields=${DRIVE_FILE_FIELDS}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': mimeType,
        'X-Upload-Content-Length': String(opts.buffer.length),
      },
      body: JSON.stringify(metadata),
    });
    const session = start.headers.get('location');
    if (!start.ok || !session) {
      throw new BadRequestException('Drive would not start the upload session.');
    }
    const put = await fetch(session, {
      method: 'PUT',
      headers: { 'Content-Type': mimeType, 'Content-Length': String(opts.buffer.length) },
      body: opts.buffer as any,
    });
    const out: any = await put.json().catch(() => ({}));
    if (!put.ok) {
      this.log.error(`Drive resumable upload failed: ${JSON.stringify(out)}`);
      throw new BadRequestException(out?.error?.message || 'Drive rejected the upload.');
    }
    return out as DriveFile;
  }

  /**
   * Dec 4 sync (large drawings, 230 MB+): start a resumable Drive upload and
   * return its session URL; the file then arrives a piece at a time
   * (putResumableChunk), so no request holds the whole file or runs long.
   */
  async startResumable(opts: { name: string; mimeType: string; size: number; parentId: string }): Promise<string> {
    const token = await this.workspaceToken();
    const start = await fetch(`${DRIVE_UPLOAD_URL}?uploadType=resumable&supportsAllDrives=true&fields=${DRIVE_FILE_FIELDS}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': opts.mimeType || 'application/octet-stream',
        'X-Upload-Content-Length': String(opts.size),
      },
      body: JSON.stringify({ name: opts.name, parents: [opts.parentId] }),
    });
    const session = start.headers.get('location');
    if (!start.ok || !session) throw new BadRequestException('Drive would not start the upload session.');
    return session;
  }

  /**
   * Send one piece of a resumable upload. Drive answers 308 while more is
   * expected (with the bytes it holds in Range) and 200/201 with the file once
   * the last piece lands.
   */
  async putResumableChunk(session: string, chunk: Buffer, offset: number, total: number): Promise<{ done: true; file: DriveFile } | { done: false; received: number }> {
    const end = offset + chunk.length - 1;
    const res = await fetch(session, {
      method: 'PUT',
      headers: { 'Content-Length': String(chunk.length), 'Content-Range': `bytes ${offset}-${end}/${total}` },
      body: chunk as any,
    });
    if (res.status === 308) {
      const range = res.headers.get('range');
      const m = range ? /bytes=0-(\d+)/.exec(range) : null;
      return { done: false, received: m ? Number(m[1]) + 1 : 0 };
    }
    const out: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      this.log.error(`Drive chunk upload failed (${res.status}): ${JSON.stringify(out)}`);
      throw new BadRequestException(out?.error?.message || 'Drive rejected part of the upload.');
    }
    return { done: true, file: out as DriveFile };
  }

  /**
   * Stream a Drive file's bytes back. Callers must have already established that
   * the requester is entitled to this particular file — see the task-scoped
   * content endpoints, which look the id up on the task first.
   */
  async downloadDriveFile(id: string, thumb = false, size?: number): Promise<{ body: any; mimeType: string; size?: string }> {
    const token = await this.workspaceToken();

    if (thumb) {
      const meta = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(id)}?fields=thumbnailLink,mimeType&supportsAllDrives=true`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const metaBody: any = await meta.json().catch(() => ({}));
      if (meta.ok && metaBody?.thumbnailLink) {
        // Drive thumbnails are served from a token-authenticated CDN URL.
        const thumbRes = await fetch(thumbnailAt(metaBody.thumbnailLink, size), { headers: { Authorization: `Bearer ${token}` } });
        if (thumbRes.ok) {
          return { body: thumbRes.body, mimeType: thumbRes.headers.get('content-type') || 'image/jpeg' };
        }
      }
      // Thumbnails lag a few seconds after upload — fall through to the original.
    }

    const res = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const err = await res.text().catch(() => '');
      this.log.error(`Drive download failed for ${id}: ${err.slice(0, 200)}`);
      throw new BadRequestException('Could not read that file from Drive.');
    }
    return {
      body: res.body,
      mimeType: res.headers.get('content-type') || 'application/octet-stream',
      size: res.headers.get('content-length') || undefined,
    };
  }

  /**
   * Drive's own picture of a file at a given size (photos, HEIC, PDF and
   * Office first pages), or null when Drive hasn't made one (yet). Unlike
   * downloadDriveFile(thumb) it never falls back to the original.
   */
  async driveThumbnail(id: string, size = 1600): Promise<Buffer | null> {
    const token = await this.workspaceToken();
    const meta = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(id)}?fields=thumbnailLink,hasThumbnail&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
    const body: any = await meta.json().catch(() => ({}));
    if (!meta.ok || !body?.thumbnailLink) return null;
    const res = await fetch(thumbnailAt(body.thumbnailLink, size), { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  }

  /** A Drive file's bytes in memory (for files small enough to process). */
  async driveFileBuffer(id: string): Promise<Buffer> {
    const token = await this.workspaceToken();
    const res = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new BadRequestException('Could not read that file from Drive.');
    return Buffer.from(await res.arrayBuffer());
  }

  /** Everything directly inside a Drive folder — files and subfolders alike. */
  async listChildren(folderId: string): Promise<DriveFile[]> {
    const token = await this.workspaceToken();
    const out: DriveFile[] = [];
    let pageToken: string | undefined;
    do {
      const params = new URLSearchParams({
        q: `'${this.q(folderId)}' in parents and trashed = false`,
        fields: `nextPageToken, files(${DRIVE_FILE_FIELDS})`,
        pageSize: '200',
        supportsAllDrives: 'true',
        includeItemsFromAllDrives: 'true',
      });
      if (pageToken) params.set('pageToken', pageToken);
      const res = await fetch(`${DRIVE_FILES_URL}?${params}`, { headers: { Authorization: `Bearer ${token}` } });
      const body: any = await res.json().catch(() => ({}));
      if (!res.ok) throw new BadRequestException(body?.error?.message || 'Could not read that Drive folder.');
      out.push(...((body.files ?? []) as DriveFile[]));
      pageToken = body.nextPageToken;
    } while (pageToken);
    return out;
  }

  /** True when a Drive entry is a folder rather than a file. */
  static isFolder(f: DriveFile) {
    return f.mimeType === FOLDER_MIME;
  }

  /**
   * Grant "anyone with the link can view" and hand back the Drive URL.
   *
   * This genuinely makes the file readable by anyone holding the link — the
   * caller is responsible for saying so before offering it.
   */
  async shareLink(id: string): Promise<string> {
    const token = await this.workspaceToken();
    const grant = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(id)}/permissions?supportsAllDrives=true`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'reader', type: 'anyone' }),
    });
    if (!grant.ok) {
      const err: any = await grant.json().catch(() => ({}));
      this.log.warn(`Could not make ${id} link-readable: ${JSON.stringify(err)}`);
    }
    const meta = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(id)}?fields=webViewLink&supportsAllDrives=true`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const body: any = await meta.json().catch(() => ({}));
    if (!meta.ok || !body?.webViewLink) throw new BadRequestException('Could not produce a share link.');
    return body.webViewLink as string;
  }

  /**
   * Render HTML as a PDF.
   *
   * Drive does the conversion: the HTML is uploaded as a Google Doc, exported as
   * PDF, and the temporary Doc is trashed. That keeps this app free of a PDF or
   * headless-browser dependency, which matters here because a new package means
   * an npm install on every container start.
   */
  async htmlToPdf(html: string, name = 'document', running?: { header?: string; footer?: string }, landscape = false): Promise<Buffer> {
    const token = await this.workspaceToken();
    const boundary = 'origami_pdf_' + Math.random().toString(36).slice(2);
    const metadata = { name, mimeType: 'application/vnd.google-apps.document' };
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`, 'utf8'),
      Buffer.from(`--${boundary}\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n`, 'utf8'),
      Buffer.from(html, 'utf8'),
      Buffer.from(`\r\n--${boundary}--`, 'utf8'),
    ]);

    const created = await fetch(`${DRIVE_UPLOAD_URL}?uploadType=multipart&supportsAllDrives=true&fields=id`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: body as any,
    });
    const doc: any = await created.json().catch(() => ({}));
    if (!created.ok || !doc?.id) {
      this.log.error(`PDF conversion upload failed: ${JSON.stringify(doc)}`);
      throw new BadRequestException(doc?.error?.message || 'Could not render the document.');
    }

    try {
      // A header written into the HTML only appears where it sits in the flow.
      // A real repeating one is a property of the document, so it is set on the
      // Doc before the export. Best effort: a document without a running head
      // is still the document, and is not worth failing the export over.
      if (running?.header || running?.footer) {
        await this.setRunningHeadFoot(doc.id, running).catch((err: Error) =>
          this.log.warn(`Running header/footer skipped: ${err.message}`));
      }
      if (landscape) {
        await this.setPageOrientation(doc.id, true).catch((err: Error) =>
          this.log.warn(`Landscape orientation skipped: ${err.message}`));
      }
      const res = await fetch(`${DRIVE_FILES_URL}/${doc.id}/export?mimeType=application/pdf`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new BadRequestException('Drive could not export the document as PDF.');
      return Buffer.from(await res.arrayBuffer());
    } finally {
      // The Doc is scaffolding; don't leave it lying around in Drive.
      await this.trashDriveFile(doc.id).catch(() => undefined);
    }
  }

  /**
   * Read the text on a photo (a business card): Drive converts the image to a
   * Google Doc with OCR, the Doc is exported as plain text, and trashed.
   */
  async imageToText(image: Buffer, mimeType: string, name = 'scan'): Promise<string> {
    const token = await this.workspaceToken();
    const boundary = 'origami_ocr_' + Math.random().toString(36).slice(2);
    const metadata = { name, mimeType: 'application/vnd.google-apps.document' };
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`, 'utf8'),
      Buffer.from(`--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`, 'utf8'),
      image,
      Buffer.from(`\r\n--${boundary}--`, 'utf8'),
    ]);
    const created = await fetch(`${DRIVE_UPLOAD_URL}?uploadType=multipart&supportsAllDrives=true&ocrLanguage=en&fields=id`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: body as any,
    });
    const doc: any = await created.json().catch(() => ({}));
    if (!created.ok || !doc?.id) {
      this.log.error(`OCR upload failed: ${JSON.stringify(doc)}`);
      throw new BadRequestException(doc?.error?.message || 'Could not read the card.');
    }
    try {
      const res = await fetch(`${DRIVE_FILES_URL}/${doc.id}/export?mimeType=text/plain`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new BadRequestException('Drive could not read the text on the card.');
      return (await res.text()).replace(/^\uFEFF/, '');
    } finally {
      await this.trashDriveFile(doc.id).catch(() => undefined);
    }
  }

  /**
   * Turn CSV into a real Excel file (.xlsx), the same way as the PDF: Drive
   * imports it as a Google Sheet, exports it as xlsx, and the Sheet is trashed.
   */
  /**
   * An Excel (or ODS) upload as CSV, through Drive's own conversion -- the
   * first sheet only. The temporary Google Sheet is trashed afterwards.
   */
  async spreadsheetToCsv(file: Buffer, mimeType: string, name = 'import'): Promise<string> {
    const token = await this.workspaceToken();
    const boundary = 'origami_csv_' + Math.random().toString(36).slice(2);
    const metadata = { name, mimeType: 'application/vnd.google-apps.spreadsheet' };
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`, 'utf8'),
      Buffer.from(`--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`, 'utf8'),
      file,
      Buffer.from(`\r\n--${boundary}--`, 'utf8'),
    ]);
    const created = await fetch(`${DRIVE_UPLOAD_URL}?uploadType=multipart&supportsAllDrives=true&fields=id`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: body as any,
    });
    const sheet: any = await created.json().catch(() => ({}));
    if (!created.ok || !sheet?.id) throw new BadRequestException(sheet?.error?.message || 'Could not read the spreadsheet.');
    try {
      const res = await fetch(`${DRIVE_FILES_URL}/${sheet.id}/export?mimeType=text%2Fcsv`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new BadRequestException('Drive could not read the spreadsheet.');
      return await res.text();
    } finally {
      await this.trashDriveFile(sheet.id).catch(() => undefined);
    }
  }

  async csvToXlsx(csv: string, name = 'sheet'): Promise<Buffer> {
    const token = await this.workspaceToken();
    const boundary = 'origami_xlsx_' + Math.random().toString(36).slice(2);
    const metadata = { name, mimeType: 'application/vnd.google-apps.spreadsheet' };
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`, 'utf8'),
      Buffer.from(`--${boundary}\r\nContent-Type: text/csv; charset=UTF-8\r\n\r\n`, 'utf8'),
      Buffer.from(csv, 'utf8'),
      Buffer.from(`\r\n--${boundary}--`, 'utf8'),
    ]);
    const created = await fetch(`${DRIVE_UPLOAD_URL}?uploadType=multipart&supportsAllDrives=true&fields=id`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: body as any,
    });
    const sheet: any = await created.json().catch(() => ({}));
    if (!created.ok || !sheet?.id) throw new BadRequestException(sheet?.error?.message || 'Could not build the spreadsheet.');
    try {
      const res = await fetch(`${DRIVE_FILES_URL}/${sheet.id}/export?mimeType=${encodeURIComponent('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new BadRequestException('Drive could not export the spreadsheet.');
      return Buffer.from(await res.arrayBuffer());
    } finally {
      await this.trashDriveFile(sheet.id).catch(() => undefined);
    }
  }

  /**
   * Landscape, by swapping the page's width and height. US Letter is
   * 612x792pt portrait; this makes it 792x612. Margins are left as Docs'
   * defaults -- the document's own tables are already width="100%", so they
   * simply reflow wider rather than needing a margin change to look right.
   */
  private async setPageOrientation(docId: string, landscape: boolean) {
    const token = await this.workspaceToken();
    const res = await fetch(`${DOCS_URL}/${encodeURIComponent(docId)}:batchUpdate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requests: [{
          updateDocumentStyle: {
            documentStyle: {
              pageSize: landscape
                ? { width: { magnitude: 792, unit: 'PT' }, height: { magnitude: 612, unit: 'PT' } }
                : { width: { magnitude: 612, unit: 'PT' }, height: { magnitude: 792, unit: 'PT' } },
            },
            fields: 'pageSize',
          },
        }],
      }),
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.error?.message || `Docs API said ${res.status}`);
  }

  /**
   * Give a Doc a real running header and footer, repeated on every printed
   * page. Text only: an inline image needs a fetchable URI, and the letterhead
   * logo is a data URL in settings, so it stays on the section bands instead.
   *
   * Two round trips because the segment id only exists once the header has
   * been created, and the text has to be inserted into that segment.
   */
  private async setRunningHeadFoot(docId: string, running: { header?: string; footer?: string }) {
    const token = await this.workspaceToken();
    const call = async (requests: unknown[]) => {
      const res = await fetch(`${DOCS_URL}/${encodeURIComponent(docId)}:batchUpdate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests }),
      });
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error?.message || `Docs API said ${res.status}`);
      return json;
    };

    const create: unknown[] = [];
    if (running.header) create.push({ createHeader: { type: 'DEFAULT' } });
    if (running.footer) create.push({ createFooter: { type: 'DEFAULT' } });
    const made = await call(create);

    const replies: any[] = made?.replies || [];
    const headerId = replies.find((r) => r?.createHeader)?.createHeader?.headerId;
    const footerId = replies.find((r) => r?.createFooter)?.createFooter?.footerId;

    const fill: unknown[] = [];
    const write = (segmentId: string, text: string, align: string) => {
      fill.push({ insertText: { location: { segmentId, index: 0 }, text } });
      fill.push({
        updateTextStyle: {
          range: { segmentId, startIndex: 0, endIndex: text.length },
          textStyle: { fontSize: { magnitude: 8, unit: 'PT' }, foregroundColor: { color: { rgbColor: { red: 0.49, green: 0.61, blue: 0.58 } } } },
          fields: 'fontSize,foregroundColor',
        },
      });
      fill.push({
        updateParagraphStyle: {
          range: { segmentId, startIndex: 0, endIndex: text.length },
          paragraphStyle: { alignment: align },
          fields: 'alignment',
        },
      });
    };
    if (headerId && running.header) write(headerId, running.header, 'START');
    if (footerId && running.footer) write(footerId, running.footer, 'CENTER');
    if (fill.length) await call(fill);
  }

  /** Rename a Drive file and/or move it into another folder. */
  async updateDriveFile(id: string, opts: { name?: string; folderId?: string }): Promise<void> {
    const token = await this.workspaceToken();
    const params = new URLSearchParams({ supportsAllDrives: 'true', fields: 'id' });
    if (opts.folderId) {
      const meta = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(id)}?fields=parents&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
      const body: any = await meta.json().catch(() => ({}));
      const parents: string[] = Array.isArray(body?.parents) ? body.parents : [];
      if (!parents.includes(opts.folderId)) {
        params.set('addParents', opts.folderId);
        if (parents.length) params.set('removeParents', parents.join(','));
      }
    }
    const res = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(id)}?${params}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(opts.name ? { name: opts.name } : {}),
    });
    if (!res.ok) {
      const err: any = await res.json().catch(() => ({}));
      this.log.error(`Drive update failed for ${id}: ${JSON.stringify(err).slice(0, 200)}`);
      throw new BadRequestException(err?.error?.message || 'Google Drive refused the change.');
    }
  }

  /**
   * A PDF of a document so it can be read in the browser instead of downloaded.
   * Google Docs/Sheets/Slides export straight to PDF; Word, Excel and
   * PowerPoint files are copied as a Google file, exported, and the copy is
   * trashed. Returns null for anything Drive can't turn into a PDF.
   */
  async previewPdf(id: string, mimeType: string, name = 'preview'): Promise<Buffer | null> {
    const target = GOOGLE_EQUIVALENT[mimeType] || (mimeType.startsWith('application/vnd.google-apps.') ? '' : undefined);
    if (target === undefined) return null;
    const token = await this.workspaceToken();
    let exportId = id;
    let temp = '';
    if (target) {
      const copy = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(id)}/copy?supportsAllDrives=true&fields=id`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: `${name} (preview)`, mimeType: target }),
      });
      const made: any = await copy.json().catch(() => ({}));
      if (!copy.ok || !made?.id) { this.log.warn(`Preview copy failed for ${id}: ${made?.error?.message || copy.status}`); return null; }
      exportId = temp = made.id;
    }
    try {
      const res = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(exportId)}/export?mimeType=application%2Fpdf`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) return null;
      return Buffer.from(await res.arrayBuffer());
    } finally {
      if (temp) await this.trashDriveFile(temp).catch(() => undefined);
    }
  }

  /** Move a file to Drive's trash — recoverable, unlike a hard delete. */
  async trashDriveFile(id: string): Promise<void> {
    const token = await this.workspaceToken();
    const res = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(id)}?supportsAllDrives=true`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ trashed: true }),
    });
    if (!res.ok) this.log.warn(`Could not trash Drive file ${id} (already gone?)`);
  }

  /** End-to-end check: create the folder, upload, read back, trash. */
  async testDrive(): Promise<{ ok: true; folderId: string }> {
    const parentId = await this.folderForScope('Health check');
    const file = await this.uploadDriveFile({
      name: `origami-healthcheck-${Date.now()}.txt`,
      mimeType: 'text/plain',
      buffer: Buffer.from('Origami Drive access is working.', 'utf8'),
      parentId,
    });
    await this.downloadDriveFile(file.id);
    await this.trashDriveFile(file.id);
    return { ok: true, folderId: parentId };
  }

  async listDriveFiles(q?: string, pageSize = 25): Promise<DriveFile[]> {
    const token = await this.workspaceToken();
    const escaped = (q ?? '').replace(/['\\]/g, '\\$&');
    const params = new URLSearchParams({
      pageSize: String(pageSize),
      orderBy: 'modifiedTime desc',
      fields: 'files(id,name,mimeType,modifiedTime,size,webViewLink,iconLink)',
      q: escaped ? `name contains '${escaped}' and trashed = false` : 'trashed = false',
    });
    const res = await fetch(`${DRIVE_FILES_URL}?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const body: any = await res.json().catch(() => ({}));
    if (!res.ok) throw new BadRequestException(body?.error?.message || 'Drive request failed.');
    return (body.files ?? []) as DriveFile[];
  }

  /** Google Docs matching a raw Drive query (Nov 3 sync: finding a meeting's "Notes by Gemini"). */
  async findDocs(query: string, pageSize = 10): Promise<DriveFile[]> {
    const token = await this.workspaceToken();
    const params = new URLSearchParams({
      pageSize: String(pageSize), orderBy: 'modifiedTime desc', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true',
      fields: 'files(id,name,mimeType,modifiedTime,webViewLink)',
      q: `${query} and mimeType = 'application/vnd.google-apps.document' and trashed = false`,
    });
    const res = await fetch(`${DRIVE_FILES_URL}?${params.toString()}`, { headers: { Authorization: `Bearer ${token}` } });
    const body: any = await res.json().catch(() => ({}));
    if (!res.ok) throw new BadRequestException(body?.error?.message || 'Drive search failed.');
    return (body.files ?? []) as DriveFile[];
  }

  /** A Google Doc as plain text (the connected account must be able to open it). */
  async exportDocText(id: string): Promise<{ name: string; text: string; link: string }> {
    const token = await this.workspaceToken();
    const meta = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(id)}?fields=id,name,webViewLink,mimeType&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
    const m: any = await meta.json().catch(() => ({}));
    if (!meta.ok) throw new BadRequestException(meta.status === 404 ? 'That Doc isn’t shared with the connected Google account.' : m?.error?.message || 'Could not open the Doc.');
    const res = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(id)}/export?mimeType=text/plain`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new BadRequestException('Could not read the Doc’s text.');
    return { name: m.name || '', link: m.webViewLink || `https://docs.google.com/document/d/${id}`, text: (await res.text()).replace(/^\uFEFF/, '') };
  }
}

/** MIME line ending. Built from char codes so no editor can normalise it away. */
const CRLF = String.fromCharCode(13, 10);

/** RFC-2822 message, base64url encoded the way the Gmail API wants it. */
export function buildMime(opts: {
  from: string; to: string; subject: string; html: string; text?: string; cc?: string; bcc?: string; replyTo?: string;
  attachments?: Array<{ filename: string; mimeType: string; content: Buffer }>;
}) {
  const alt = 'alt_' + Math.random().toString(36).slice(2);
  const mixed = 'mix_' + Math.random().toString(36).slice(2);
  const files = opts.attachments ?? [];

  const headers = [
    `From: ${opts.from}`,
    `To: ${opts.to}`,
    opts.cc ? `Cc: ${opts.cc}` : '',
    opts.bcc ? `Bcc: ${opts.bcc}` : '',
    opts.replyTo ? `Reply-To: ${opts.replyTo}` : '',
    `Subject: =?UTF-8?B?${Buffer.from(opts.subject, 'utf8').toString('base64')}?=`,
    'MIME-Version: 1.0',
    files.length
      ? `Content-Type: multipart/mixed; boundary="${mixed}"`
      : `Content-Type: multipart/alternative; boundary="${alt}"`,
  ].filter(Boolean);

  const text = opts.text ?? opts.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const bodyParts = [
    `--${alt}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 7bit',
    '',
    text,
    `--${alt}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: 7bit',
    '',
    opts.html,
    `--${alt}--`,
  ];

  if (!files.length) {
    return encode([...headers, '', ...bodyParts].join(CRLF));
  }

  const parts: string[] = [
    `--${mixed}`,
    `Content-Type: multipart/alternative; boundary="${alt}"`,
    '',
    ...bodyParts,
  ];
  for (const file of files) {
    parts.push(
      `--${mixed}`,
      `Content-Type: ${file.mimeType}; name="${file.filename}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${file.filename}"`,
      '',
      // Base64 in a MIME body has to be wrapped, or some servers reject it.
      file.content.toString('base64').replace(/(.{76})/g, '$1' + CRLF),
    );
  }
  parts.push(`--${mixed}--`);

  return encode([...headers, '', ...parts].join(CRLF));
}

function encode(message: string) {
  return Buffer.from(message, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * A Drive thumbnail link at another size: the link ends in "=s220"; a larger
 * one (up to 2000px) is a JPEG preview of any photo, HEIC included.
 */
export function thumbnailAt(link: string, size?: number): string {
  if (!size) return link;
  const px = Math.max(64, Math.min(2000, Math.round(size)));
  return /=s\d+(-[a-z]+)?$/i.test(link) ? link.replace(/=s\d+(-[a-z]+)?$/i, `=s${px}`) : `${link}=s${px}`;
}
