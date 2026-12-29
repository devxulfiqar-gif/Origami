import type { LetterheadSettings, LhTemplate } from './data/letterhead';
import type { ContractorBid } from './data/contractorBids';
import type { CardScan } from './data/businessCard';
import type { ContactActivity, ContactInteraction, DupMatch } from './data/people';
import type { NotifyFeedItem, NotifyPrefs } from './data/notifications';
import type { Markup } from './data/markup';

/** GET /dashboard/tasks-summary */
export interface TasksSummary {
  attention: { task: string; project: string; dueDate: string }[];
  mine: {
    total: number; open: number; overdue: number; today: number;
    latest: { key: string; title: string; project: string; due?: string; open: boolean; touched: string; to: string }[];
    dated: { key: string; title: string; project: string; due?: string; open: boolean; to: string }[];
  };
  team: { name: string; open: number; done: number }[];
  overdueByProject: [number, number][];
}
import type { BillingMonth } from './data/dashboardCharts';
import type { AuditRow } from './data/audit';
import type { Contract, ContractSigningView, ContractTemplate, ContractTypeInfo } from './data/contracts';
import type { PriorityDef } from './data/priority';
import type { TagInfo } from './data/tagBank';
const API_BASE = '/api';

/** Special actions that can be duplicated or converted: Special Actions Log entry, board task, meeting, RFI, change order. */
export type ActionKind = 'log' | 'board' | 'meeting' | 'rfi' | 'co';
/** A record made by duplicating or converting. */
export interface MadeAction { kind: ActionKind; id: string; label: string; projectId: number | null; projectName: string }
/** What was made from a record ("Converted to CO-003"). */
export interface DerivedRef { kind: ActionKind; id: string; label: string; how: 'converted' | 'duplicated'; projectName?: string; by: string; at: string }

/** Where a record came from, and what was made from it (duplicate / convert). */
export interface ActionTrailFields { sourceType?: string | null; sourceId?: string | null; sourceLabel?: string | null; derivedRefs?: DerivedRef[] | null;
  /** Serial number per kind, project and year: T-2026-0142, FR-2026-0031, MTG-2026-0012. */
  serial?: string | null }

/** A project's week, from its daily reports (Daily Reports -> Weekly). */
export interface WeeklyReport {
  projectId: number; weekStart: string; weekEnd: string;
  days: { date: string; logId: string | null; status: string; worked: string; reason: string; auto: boolean; crew: number; hours: number; supervisor: string; updates: number }[];
  totals: { hours: number; workerDays: number; daysWorked: number; daysNoWork: number; daysMissing: number; equipmentHours: number; equipmentIdle: number; deliveries: number };
  byCode: { code: string; label: string; hours: number; workers: number }[];
  byWorker: { name: string; trade: string; hours: number; days: number }[];
  delays: { date: string; label: string; getWell: string; details: string }[];
  inspections: { date: string; authority: string; what: string; outcome: string }[];
  visitors: { date: string; type: string; name: string; details: string }[];
  deliveries: { date: string; supplier: string; poRef: string; items: string; qty: number | ''; receivedBy: string; condition: string; notes: string }[];
  equipment: { name: string; ownership: string; hoursUsed: number; hoursIdle: number; days: number }[];
  notes: { date: string; text: string }[];
}

/** A checklist made in advance ("Pre-pour inspection"). */
export type PrequalAnswers = { trades?: string; yearsInBusiness?: number | null; references?: string; w9OnFile?: boolean; notes?: string; submittedAt?: string; submittedBy?: string };
export type PrequalRow = {
  id: string; companyName: string; contactPerson?: string; email?: string; phone?: string; tradeIds: string[];
  licenseNumber?: string; licenseExpiry?: string; insuranceProvider?: string; insurancePolicyNumber?: string; insuranceExpiry?: string;
  prequalStatus: 'pending' | 'approved' | 'rejected' | null; prequal: PrequalAnswers | null; prequalAt?: string | null; prequalBy?: string | null; prequalNotes?: string | null;
  attachments: { id: string; name: string }[]; canBid: boolean; reason: string | null;
};
export type PrequalPublic = { companyName: string; licenseNumber?: string; licenseExpiry?: string; insuranceProvider?: string; insurancePolicyNumber?: string; insuranceExpiry?: string; prequal: PrequalAnswers | null; status: string | null; files: string[] };

export type MailTemplate = { id: string; name: string; subject: string | null; html: string; shared: boolean; mine: boolean; ownerName?: string | null };
export type MailLink = { id: string; entityType: 'lead' | 'project' | 'task'; entityId: string; label: string | null; auto?: boolean };
export type MailThreadRow = { id: string; subject: string; from: string; to: string; date: string; snippet: string; count: number; unread: boolean; links: MailLink[] };
export type MailMessage = { id: string; threadId: string; from: string; to: string; cc: string; subject: string; date: string; messageId: string; unread: boolean; snippet: string; html: string; text: string; attachments: { id: string; filename: string; mimeType: string; size: number }[]; /** Opens of a tracked email you sent (Batch 6). */ opens?: { count: number; last: string | null } | null };
export type MailThread = { id: string; subject: string; messages: MailMessage[]; links: MailLink[] };
export type MassSaved = { templates: { id: string; name: string; body: string }[]; groups: { id: string; name: string; people: number[]; leads: string[]; body?: string }[] };
export type LinkedMailRow = { id: string; threadId: string; subject: string | null; ownerName: string | null; mine: boolean; auto: boolean; lastAt: string | null; messages: { from: string; to: string; date: string; subject: string; text: string; attachments: string[] }[] };

export type MassRecipient = { type: 'person' | 'lead'; id: string; name: string; phone: string; status: 'waiting' | 'sent' | 'failed' | 'skipped'; note?: string };

export interface ChecklistTemplate { id: string; name: string; items: { item: string }[];
  /** Added by itself to new records: task, record, record:Observation, label:Safety. */
  autoFor?: string[]; createdById?: string; createdByName?: string; createdAt: string;
  /** general | qaqc (Nov 13). */
  kind?: string }

/** A saved filter set on a list page (Saved views). */
export interface SavedView { id: string; page: string; name: string; filters: Record<string, unknown> | null; createdAt: string }

/** One email of File Room files: what went to whom, when, from whom. */
export type FileShare = { id: string; projectId: number | null; files: { id: string; name: string; folderPath?: string[] }[]; to: string; note?: string | null; sentByName: string; sentAt: string;
  /** When it was opened (null = not yet; absent = sent before tracking). */
  opened?: import('./components/OpenedBadge').Opened | null };

/** A letter rendered on the company letterhead — previewed and sent as a PDF. */
export interface LetterInput {
  to?: string;
  cc?: string;
  bcc?: string;
  subject: string;
  html: string;
  recipient?: string;
  date?: string;
  filename?: string;
  /** The short document label shown as the cover/letter heading -- falls back to `subject`. */
  docTitle?: string;
  /** A line under the cover heading -- typically the project name/address. */
  subtitle?: string;
  /** Prepends a branded cover page before the letter. */
  includeCoverPage?: boolean;
  /** Inserts the "About Us" + "Team" page right after the cover. */
  includeAboutUs?: boolean;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  /** A short email note, sent instead of pasting the whole letter into the email body. */
  noteHtml?: string;
}

const TOKEN_KEY = 'origami.session';

/** The signed-in user's session token, shared by every API call. */
/** Fired when a request finds the session has ended mid-work; the app then asks the person to sign in again. */
export const SESSION_EXPIRED_EVENT = 'origami:session-expired';
/** Fired once they're signed back in, so unsaved work can be sent. */
export const SESSION_RESTORED_EVENT = 'origami:session-restored';

/** Seconds-since-epoch expiry inside a session token, or null if it can't be read. */
export const tokenExpiry = (token: string | null): number | null => {
  try {
    const body = token?.split('.')[1];
    if (!body) return null;
    const json = JSON.parse(atob(body.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof json.exp === 'number' ? json.exp : null;
  } catch { return null; }
};

/** A 401 from anything but the sign-in endpoints means the session ran out while someone was working. */
const noteSignedOut = (status: number, path: string, hadToken: boolean) => {
  if (status === 401 && hadToken && !/^\/auth\/(login|me|refresh|logout)/.test(path)) window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
};

/**
 * Runs a save that isn't on an autosaving form (a stage move, a delete, a
 * section rename). If the server is restarting -- a deploy -- it keeps trying for
 * a while; if the session ran out, it waits for the person to sign back in and
 * then sends. Anything else is handed back, so the screen can say it wasn't saved
 * instead of quietly dropping it.
 */
export function persist<T>(fn: () => Promise<T>, tries = 8): Promise<T> {
  return fn().catch((e: any) => {
    const down = !e?.status || e.status >= 500;
    if (down && tries > 1) {
      return new Promise<T>((resolve, reject) => { window.setTimeout(() => { persist(fn, tries - 1).then(resolve, reject); }, 5000); });
    }
    if (e?.status === 401) {
      return new Promise<T>((resolve, reject) => {
        const again = () => { window.removeEventListener(SESSION_RESTORED_EVENT, again); fn().then(resolve, reject); };
        window.addEventListener(SESSION_RESTORED_EVENT, again);
      });
    }
    throw e;
  });
}

export const session = {
  key: TOKEN_KEY,
  get: (): string | null => {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  },
  set: (token: string) => {
    try { localStorage.setItem(TOKEN_KEY, token); } catch { /* ignore */ }
  },
  clear: () => {
    try { localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
  },
};

/**
 * A short read cache for going back and forth between pages: a list read in
 * the last minute comes from memory instead of the server. Only reads are
 * cached --
 *  - a save, delete or upload (any non-GET) clears the whole cache, so your
 *    own changes always show at once;
 *  - a single record opened to view or edit (a path ending in its id) is
 *    always fetched fresh, as is anything asked for with `cache: 'no-store'`;
 *  - sign-in, the server status and the notification bell are never cached.
 * Someone else's change shows within READ_TTL_MS. Each answer is a copy, so a
 * screen sorting or editing what it got can't change what's cached.
 */
export const READ_TTL_MS = 60_000;
const readCache = new Map<string, { at: number; value: unknown }>();
const readsInFlight = new Map<string, Promise<unknown>>();
// Tasks, the programme and the dashboard are always read fresh (Nov 13 sync: a teammate's
// task update must show on the next refresh, not up to a minute later).
const NEVER_CACHE = /^\/(auth\/|status\b|notifications\/my-tasks|google\/status|tasks\b|project-tasks\b|project-phases\b|dashboard\b)/;
/** The last path segment is a record id (it has a digit), e.g. /tasks/T-2026-0007, /people/42. */
const isRecordPath = (path: string) => /\d/.test(path.split('?')[0].split('/').filter(Boolean).pop() || '');
export const cacheableRead = (path: string, options?: RequestInit) =>
  (options?.method || 'GET').toUpperCase() === 'GET' && options?.cache !== 'no-store' && !NEVER_CACHE.test(path) && !isRecordPath(path);
/** Drop every cached read (after a change, or on signing in or out). */
export function clearReadCache() { readCache.clear(); readsInFlight.clear(); }
// Coming back to the tab (another window, a meeting screen): start from fresh reads.
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') clearReadCache(); });
const copy = <T,>(v: T): T => (v === undefined || v === null ? v : structuredClone(v));

// ---- Busy count: how many reads (and page downloads) are in flight, for the top loading bar ----
let busyCount = 0;
const busyListeners = new Set<(n: number) => void>();
/** Hear the in-flight count change; returns the unsubscribe. */
export function onBusy(fn: (n: number) => void): () => void {
  busyListeners.add(fn);
  fn(busyCount);
  return () => { busyListeners.delete(fn); };
}
/** Count one more thing loading; call the returned function when it's done (safe to call twice). */
export function markBusy(): () => void {
  busyCount++;
  busyListeners.forEach((fn) => fn(busyCount));
  let done = false;
  return () => {
    if (done) return;
    done = true;
    busyCount = Math.max(0, busyCount - 1);
    busyListeners.forEach((fn) => fn(busyCount));
  };
}

/**
 * View as (Nov 13): an administrator sees the app as a role or a person,
 * read-only. Kept per browser tab; sent on every request except the ones
 * about the real session.
 */
const VIEW_AS_KEY = 'origami.viewAs';
export const viewAs = {
  get: (): string | null => { try { return sessionStorage.getItem(VIEW_AS_KEY); } catch { return null; } },
  set: (v: string | null) => { try { if (v) sessionStorage.setItem(VIEW_AS_KEY, v); else sessionStorage.removeItem(VIEW_AS_KEY); } catch { /* private mode */ } clearReadCache(); },
};
const viewAsHeader = (path: string): Record<string, string> => {
  const v = viewAs.get();
  return v && !/^\/auth\/(refresh|logout|2fa)/.test(path) ? { 'X-View-As': v } : {};
};


/** Dec 29: one invoice per sub bill. */
export type SubBillStatus = 'draft' | 'sent' | 'changes_requested' | 'approved' | 'payment_sent' | 'paid';
export interface SubBillNote { at: string; by: string; party: 'contractor' | 'client' | 'staff'; text: string; suggested?: number | null }
export interface SubBillLine {
  id: string; commitmentLineId: string | null; milestone: string; subMilestone: string; description: string; amount: number;
  budget: number | null; previouslyBilled: number | null; remaining: number | null; suggested: number | null; notes: SubBillNote[];
}
export interface SubBillMilestone { id: string; milestone: string; subMilestone: string; description: string; budget: number; previouslyBilled: number; remaining: number }
export interface SubBill {
  id: string; number: string; status: SubBillStatus; statusLabel: string; locked: boolean;
  projectId: number; projectName: string; commitmentId: string; commitmentNumber: string; commitmentTitle: string; approverName: string | null; approverEmail: string | null;
  contractorId: string; vendorName: string; issueDate: string | null; dueDate: string | null; notes: string | null; returnComment: string | null;
  lines: SubBillLine[]; total: number; retentionPct: number; retention: number; net: number;
  contract: { committed: number; billedBefore: number; remainingAfter: number };
  milestones: SubBillMilestone[];
  payment: { date: string; method: string | null; reference: string | null; proof: { id: string; name: string; mimeType: string; size: number } | null } | null;
  releases: { id: string; kind: string | null; label: string; name?: string; checked: boolean }[];
  payBlock: string | null; waitingUnconditional: boolean;
  history: { at: string; by: string; party: string; action: string; comment?: string | null; amountC?: number | null }[];
  migrated: boolean; linkExpiresAt: string | null; clientLink?: string | null; viewer?: string;
  can: { edit: boolean; send: boolean; approve: boolean; return: boolean; recordPayment: boolean; confirmPaid: boolean };
}
export interface SubBillDraft { commitmentId?: string; number?: string; issueDate?: string; dueDate?: string; notes?: string; lines?: { id?: string; commitmentLineId: string; description?: string; amount: string }[] }
export interface SubBillReturn { comment: string; lines: { lineId: string; text?: string; suggestedAmount?: string }[] }
export interface SubBillPayment { date: string; method: string; reference: string; proof: File }
export interface SubBillMigration {
  commitmentId: string; commitmentNumber: string; vendorName: string;
  invoices: { number: string; lines: number; total: number; status: SubBillStatus; statusLabel: string; issueDate: string; dueDate: string | null; paidDate: string | null; paymentRef: string | null; numberTaken: boolean }[];
  skipped: { id: string; why: string; description: string }[];
  totals: { committed: number; invoiced: number; paid: number; draft: number; notYetInvoiced: number; alreadyInvoices: number };
  undoable: number;
}
const payForm = (d: SubBillPayment) => { const f = new FormData(); f.append('date', d.date); f.append('method', d.method); f.append('reference', d.reference); f.append('proof', d.proof, d.proof.name); return f; };

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  if (!cacheableRead(path, options)) {
    try { return await send<T>(path, options); }
    finally { if ((options?.method || 'GET').toUpperCase() !== 'GET') clearReadCache(); }
  }
  const key = (session.get() || '') + ' ' + (viewAs.get() || '') + ' ' + path;
  const hit = readCache.get(key);
  if (hit && Date.now() - hit.at < READ_TTL_MS) return copy(hit.value as T);
  let pending = readsInFlight.get(key) as Promise<T> | undefined;
  if (!pending) {
    pending = send<T>(path, options).then((value) => {
      if (readsInFlight.get(key) === pending) readCache.set(key, { at: Date.now(), value });
      return value;
    }).finally(() => { if (readsInFlight.get(key) === pending) readsInFlight.delete(key); });
    readsInFlight.set(key, pending);
  }
  return copy(await pending);
}

async function send<T>(path: string, options?: RequestInit): Promise<T> {
  const token = session.get();
  // Reads drive the top loading bar; writes have their own Saving… states.
  const done = (options?.method || 'GET').toUpperCase() === 'GET' ? markBusy() : () => { };
  try { return await sendNow<T>(path, options, token); } finally { done(); }
}

async function sendNow<T>(path: string, options: RequestInit | undefined, token: string | null | undefined): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...viewAsHeader(path),
      ...(options?.headers ?? {}),
    },
  });
  if (!res.ok) {
    // Nest returns { message } (or an array of messages) — surface it verbatim so
    // the UI can show the real reason instead of a bare status code.
    const body = await res.json().catch(() => null);
    const msg = body && (Array.isArray(body.message) ? body.message[0] : body.message);
    noteSignedOut(res.status, path, !!token);
    // The status rides along, so callers can tell "signed out" (401) from "server busy" (502/503).
    throw Object.assign(new Error(msg || `API error: ${res.status}`), { status: res.status });
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

/**
 * Multipart POST. Deliberately omits Content-Type so the browser can set the
 * multipart boundary itself, while keeping the Authorization header.
 */
async function requestForm<T>(path: string, form: FormData): Promise<T> {
  // An upload changes data: cached reads are dropped before and after it.
  clearReadCache();
  try { return await sendForm<T>(path, form); } finally { clearReadCache(); }
}

async function sendForm<T>(path: string, form: FormData): Promise<T> {
  const token = session.get();
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...viewAsHeader(path) },
    body: form,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const msg = body && (Array.isArray(body.message) ? body.message[0] : body.message);
    noteSignedOut(res.status, path, !!token);
    throw Object.assign(new Error(msg || `Upload failed: ${res.status}`), { status: res.status });
  }
  return res.json();
}

/**
 * Dec 4 sync (Edward: big drawings fail, and no progress while photos upload):
 * a multipart upload that reports how much has gone up.
 */
function sendFormWithProgress<T>(path: string, form: FormData, onBytes: (sent: number) => void): Promise<T> {
  const token = session.get();
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}${path}`);
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    for (const [k, v] of Object.entries(viewAsHeader(path) as Record<string, string>)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onBytes(e.loaded); };
    xhr.onload = () => {
      let body: any = null;
      try { body = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
      if (xhr.status >= 200 && xhr.status < 300) return resolve(body as T);
      const msg = body && (Array.isArray(body.message) ? body.message[0] : body.message);
      noteSignedOut(xhr.status, path, !!token);
      reject(Object.assign(new Error(msg || `Upload failed: ${xhr.status}`), { status: xhr.status }));
    };
    xhr.onerror = () => reject(new Error('The connection dropped during the upload — try again.'));
    xhr.send(form);
  });
}

/** Files bigger than this go up in pieces (server: File Room chunked upload). */
export const CHUNKED_FROM_BYTES = 20 * 1024 * 1024;

export interface UploadProgress { sent: number; total: number; file: string; done: number; count: number }

/**
 * Put files in a File Room folder with progress. Small files go together in
 * one request; big ones (construction drawings of hundreds of MB) a piece at
 * a time, each piece retried if the connection blips.
 */
export async function uploadToFileRoom(projectId: number, path: string[], list: File[] | FileList, onProgress?: (p: UploadProgress) => void) {
  const files = Array.from(list);
  const total = files.reduce((n, f) => n + f.size, 0) || 1;
  let base = 0; let done = 0;
  const report = (sent: number, file: string) => onProgress?.({ sent: Math.min(total, base + sent), total, file, done, count: files.length });
  const saved: any[] = [];
  clearReadCache();
  try {
    const small = files.filter((f) => f.size <= CHUNKED_FROM_BYTES);
    for (let i = 0; i < small.length; i += 20) {
      const group = small.slice(i, i + 20);
      const form = new FormData();
      form.append('projectId', String(projectId));
      form.append('path', JSON.stringify(path));
      group.forEach((f) => form.append('files', f, f.name));
      const label = group.length === 1 ? group[0].name : `${group.length} files`;
      const out = await sendFormWithProgress<any[]>('/file-room/upload', form, (sent) => report(Math.min(sent, group.reduce((n, f) => n + f.size, 0)), label));
      saved.push(...(Array.isArray(out) ? out : []));
      base += group.reduce((n, f) => n + f.size, 0); done += group.length; report(0, label);
    }
    for (const f of files.filter((x) => x.size > CHUNKED_FROM_BYTES)) {
      const start = await request<{ id: string; chunkSize: number }>('/file-room/chunked', { method: 'POST', body: JSON.stringify({ projectId, path, name: f.name, size: f.size, mimeType: f.type || 'application/octet-stream' }) });
      let offset = 0;
      for (;;) {
        const piece = f.slice(offset, Math.min(f.size, offset + start.chunkSize));
        let r: { done: boolean; received: number; file?: any } | null = null;
        for (let attempt = 1; attempt <= 4; attempt++) {
          try {
            r = await request<{ done: boolean; received: number; file?: any }>(`/file-room/chunked/${encodeURIComponent(start.id)}?offset=${offset}`, { method: 'PUT', body: piece, headers: { 'Content-Type': 'application/octet-stream' } });
            break;
          } catch (e) {
            if (attempt === 4 || (e as { status?: number }).status === 404) throw e;
            await new Promise((ok) => setTimeout(ok, 1500 * attempt));
          }
        }
        if (r!.done) { if (r!.file) saved.push(r!.file); break; }
        offset = r!.received;
        report(offset, f.name);
      }
      base += f.size; done += 1; report(0, f.name);
    }
    return saved;
  } finally { clearReadCache(); }
}

/** A file's bytes, signed in (for the PDF markup viewer and marked-up downloads). */
async function requestBytes(path: string): Promise<ArrayBuffer> {
  const token = session.get();
  const res = await fetch(`${API_BASE}${path}`, { headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...viewAsHeader(path) } });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const msg = body && (Array.isArray(body.message) ? body.message[0] : body.message);
    noteSignedOut(res.status, path, !!token);
    throw Object.assign(new Error(msg || `Couldn’t load the file (${res.status})`), { status: res.status });
  }
  return res.arrayBuffer();
}

/** Build a FormData from a browser FileList / File[]. */
function filesForm(files: File[] | FileList): FormData {
  const form = new FormData();
  Array.from(files).forEach((f) => form.append('files', f, f.name));
  return form;
}

export type AttachmentScope = 'tasks' | 'project-tasks' | 'employee-records' | 'contractors' | 'finance-invoices' | 'finance-change-orders' | 'finance-reimbursables' | 'finance-costs' | 'finance-commitment-shared' | 'rfis' | 'lead-files';

/**
 * Where the browser fetches an attachment's bytes. Relative on purpose: it works
 * through the vite proxy in dev and same-origin in production. The route is
 * scoped to the task, so a Drive id alone can never reach an arbitrary file.
 */
export const attachmentUrl = (
  scope: AttachmentScope,
  taskId: string,
  attId: string,
  thumb = false,
) => `${API_BASE}/${scope}/${encodeURIComponent(taskId)}/attachments/${encodeURIComponent(attId)}/content${thumb ? '?thumb=1' : ''}`;

const qs = (o?: Record<string, unknown>) => { const q = new URLSearchParams(); Object.entries(o || {}).forEach(([k, v]) => { if (v != null && v !== '') q.set(k, String(v)); }); const t = q.toString(); return t ? `?${t}` : ''; };

/** Sub invoices and lien releases (Batch 6). */
export type ReleaseKind = 'conditional_progress' | 'unconditional_progress' | 'conditional_final' | 'unconditional_final';
export const RELEASE_KINDS: { key: ReleaseKind; label: string }[] = [
  { key: 'conditional_progress', label: 'Conditional — progress payment' },
  { key: 'unconditional_progress', label: 'Unconditional — progress payment' },
  { key: 'conditional_final', label: 'Conditional — final payment' },
  { key: 'unconditional_final', label: 'Unconditional — final payment' },
];
export interface LienRelease { id: string; kind: ReleaseKind | null; label: string; name?: string; amount?: number | null; throughDate?: string | null; uploadedAt: string; checked: boolean }
export interface SubInvoice {
  id: string; reference: string | null; commitmentId: string; commitmentNumber?: string; contractorId: string; vendorName?: string; date: string | null;
  status: 'submitted' | 'approved' | 'paid' | 'returned'; gross: number; retentionPct: number; retention: number; net: number; lineIds: string[]; paidDate: string | null;
  releases: LienRelease[]; payBlock: string | null; waitingUnconditional: boolean;
}
/** Funding sources on a project (Batch 6). */
export interface FundingView {
  canManage: boolean; kinds: { key: string; label: string }[];
  sources: { id: string; kind: string; kindLabel: string; name: string; notes: string | null; approved: number; invoiced: number; paid: number; left: number; changeOrders: number; over: boolean }[];
  approved: number; revisedContract: number; gap: number; unassignedInvoiced: number; unassignedCount: number;
  invoices: { id: string; number: string | null; date: string; total: number | null; fundingSourceId: string | null }[];
  changeOrders: { id: string; number: string; title: string; amount: number | null; fundingSourceId: string | null }[];
}
export interface PortalRetention { commitmentId: string; number: string; vendorName?: string; held: number; paidDate: string | null; paymentRef: string | null; block: string | null; waitingUnconditional: boolean; releases: LienRelease[] }

export interface DbBackupStatus {
  enabled: boolean; lastRun: string | null; folder: string; env?: string; schedule?: string; keep: { daily: number; weekly: number; monthly: number } | number; connected: boolean;
  lastResult: { at: string; ok: boolean; verified?: boolean; problems?: string[]; name?: string; bytes?: number; tables?: number; rows?: number; removed?: number; link?: string | null; error?: string } | null;
}

export interface QuoTasksStatus { hasKey: boolean; connected: boolean; webhookId: string | null; url: string; imported: number; lastEvent: { at: string; type: string; taskId: string; action: string } | null }

export const api = {
  auth: {
    /** A session, or -- for staff (Nov 13) -- a ticket for the second step. */
    login: (email: string, password: string) =>
      request<{ token?: string; user?: unknown; twoFactor?: 'setup' | 'code'; ticket?: string; name?: string; email?: string }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
    twoFactorSetup: (ticket: string) => request<{ secret: string; uri: string; account: string }>('/auth/2fa/setup', { method: 'POST', body: JSON.stringify({ ticket }) }),
    twoFactorEnable: (ticket: string, code: string, remember: boolean, method: 'app' | 'sms' | 'email' = 'app') => request<{ token: string; user: unknown; backupCodes: string[] }>('/auth/2fa/enable', { method: 'POST', body: JSON.stringify({ ticket, code, remember, method }) }),
    /** Text / email codes (Nov 13). */
    twoFactorInfo: (ticket: string) => request<{ step: 'setup' | 'code'; method: 'app' | 'sms' | 'email'; methods: ('app' | 'sms' | 'email')[]; sentTo?: string }>('/auth/2fa/info', { method: 'POST', body: JSON.stringify({ ticket }) }),
    twoFactorSend: (ticket: string, choice?: { method: 'sms' | 'email'; phone?: string }) => request<{ sentTo: string }>('/auth/2fa/send', { method: 'POST', body: JSON.stringify({ ticket, ...choice }) }),
    sendOwnCode: () => request<{ sentTo: string }>('/auth/2fa/code', { method: 'POST' }),
    changeMethod: (method: 'app' | 'sms' | 'email', phone?: string) => request<{ method: string; secret?: string; uri?: string; sentTo?: string }>('/auth/2fa/method', { method: 'POST', body: JSON.stringify({ method, phone }) }),
    confirmMethod: (method: 'app' | 'sms' | 'email', code: string) => request<unknown>('/auth/2fa/method/confirm', { method: 'POST', body: JSON.stringify({ method, code }) }),
    twoFactorVerify: (ticket: string, d: { code?: string; backupCode?: string; remember?: boolean }) => request<{ token: string; user: unknown; backupCodesLeft: number }>('/auth/2fa/verify', { method: 'POST', body: JSON.stringify({ ticket, ...d }) }),
    newBackupCodes: (code: string) => request<{ backupCodes: string[] }>('/auth/2fa/backup-codes', { method: 'POST', body: JSON.stringify({ code }) }),
    resetTwoFactor: (userId: string) => request<{ reset: boolean }>(`/auth/2fa/reset/${encodeURIComponent(userId)}`, { method: 'POST' }),
    me: () => request('/auth/me'),
    /** A fresh session token while the current one is still valid. */
    refresh: () => request<{ token: string; expiresIn: number; user: unknown }>('/auth/refresh', { method: 'POST' }),
    setNotificationPrefs: (notifyOnAssignment: boolean) =>
      request('/auth/me/notifications', { method: 'PUT', body: JSON.stringify({ notifyOnAssignment }) }),
    /** Any subset of the newer per-channel/trigger notification preferences. */
    setNotificationPrefsExtra: (prefs: Partial<{ notifyByEmail: boolean; notifyBySms: boolean; notifyOnOverdue: boolean; notifyOnMilestone: boolean; digestFrequency: string }>) =>
      request('/auth/me/notifications', { method: 'PUT', body: JSON.stringify(prefs) }),
    /** Clears the session cookie server-side; the bearer token is dropped locally. */
    logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
    invite: (token: string) => request<{ name: string; email: string; isReset: boolean }>(`/auth/invite/${encodeURIComponent(token)}`),
    setPassword: (token: string, password: string) =>
      request('/auth/set-password', { method: 'POST', body: JSON.stringify({ token, password }) }),
    forgotPassword: (email: string) =>
      request<{ ok: boolean; reason?: string }>('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
    googleLoginUrl: () => `${API_BASE}/google/login`,
  },
  /** Duplicate a special action (to several projects at once) or convert it into another kind. */
  specialActions: {
    /** One project's special actions: open counts, and when each kind last changed (for the blinking buttons). */
    projectSummary: (projectId: number) => request<{ latest: Record<'tasks' | 'rfis' | 'meetings' | 'forRecord' | 'changeOrders', string | null>; counts: { meetingsUpcoming: number; meetings: number; forRecord: number; changeOrdersOpen: number; changeOrders: number; rfisOpen: number } }>(`/special-actions/project/${projectId}`, { cache: 'no-store' }),
    duplicate: (d: { kind: ActionKind; id: string; projectIds: (number | null)[] }) =>
      request<{ created: MadeAction[]; failed: { projectId: number | null; projectName: string; reason: string }[] }>('/special-actions/duplicate', { method: 'POST', body: JSON.stringify(d) }),
    convert: (d: { from: { kind: ActionKind; id: string }; to: ActionKind; topicType?: string; projectId?: number | null; title?: string; body?: string }) =>
      request<MadeAction>('/special-actions/convert', { method: 'POST', body: JSON.stringify(d) }),
  },
  /** Checklists made in advance and added to tasks. */
  checklistTemplates: {
    list: () => request<ChecklistTemplate[]>('/checklist-templates'),
    save: (name: string, items: string[], autoFor?: string[], kind?: string) => request<ChecklistTemplate & { applied?: number }>('/checklist-templates', { method: 'POST', body: JSON.stringify({ name, items, autoFor, kind }) }),
    update: (id: string, d: { name?: string; items?: string[]; autoFor?: string[]; kind?: string }) => request<ChecklistTemplate & { applied?: number }>(`/checklist-templates/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(d) }),
    remove: (id: string) => request(`/checklist-templates/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    /** QA/QC checklists on tasks (Nov 13): per task and template, done of total. */
    qaqc: (projectId?: number) => request<{ taskId: string; projectId: number; title: string; phaseId: string | null; templateId: string; templateName: string; total: number; done: number; dueDate: string | null; assignee: string | null; completed: boolean }[]>(`/checklist-templates/qaqc${projectId ? `?projectId=${projectId}` : ''}`, { cache: 'no-store' } as any),
  },
  /** The caller's own saved filter sets, per list page. */
  views: {
    list: (page: string) => request<SavedView[]>(`/views?page=${encodeURIComponent(page)}`),
    save: (page: string, name: string, filters: Record<string, unknown>) => request<SavedView>('/views', { method: 'POST', body: JSON.stringify({ page, name, filters }) }),
    remove: (id: string) => request(`/views/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
  settings: {
    get: () => request<Record<string, string>>('/settings'),
    save: (data: Record<string, unknown>) => request<Record<string, string>>('/settings', { method: 'PUT', body: JSON.stringify(data) }),
    /** Dec 10: named letterheads and which one each kind of document and the emails use. */
    letterheads: () => request<LetterheadSettings>('/settings/letterheads', { cache: 'no-store' } as any),
    saveLetterheads: (v: { templates: LhTemplate[]; assign: Record<string, string> }) => request<LetterheadSettings>('/settings/letterheads', { method: 'PUT', body: JSON.stringify(v) }),
    previewLetterhead: (template: LhTemplate) => request<{ header: string; footer: string }>('/settings/letterheads/preview', { method: 'POST', body: JSON.stringify({ template }) }),
  },
  /** Nov 20: what Origami used of each paid service, and the credit loaded (admins). */
  usage: {
    status: () => request<{ services: any[] }>('/usage', { cache: 'no-store' } as any),
    setCredits: (credits: Record<string, { amount?: number; units: number; since: string }>) => request<{ services: any[] }>('/usage/credits', { method: 'PUT', body: JSON.stringify(credits) }),
  },
  sms: {
    status: () => request<{ provider?: 'twilio' | 'quo'; configured: boolean; enabled: boolean; fromNumber: string; accountSid: string }>('/sms/status'),
    /** With entityType/entityId the text is recorded on that lead, contact or project. */
    send: (to: string, body: string, link?: { entityType: 'lead' | 'person' | 'project'; entityId: string; templateKey?: string }) =>
      request<{ sent: boolean; to: string; segments: number }>('/sms/send', { method: 'POST', body: JSON.stringify({ to, body, ...link }) }),
    messages: (entityType: 'lead' | 'person' | 'project', entityId: string) =>
      request<import('./data/sms').SmsMessage[]>(`/sms/messages?entityType=${entityType}&entityId=${encodeURIComponent(entityId)}`),
    test: (to: string) =>
      request<{ sent: boolean; to: string }>('/sms/test', { method: 'POST', body: JSON.stringify({ to }) }),
    /** Mass texts (Nov 13): who would get it, then send each their own. */
    massPreview: (pick: { people?: number[]; leads?: string[] }) => request<MassRecipient[]>('/sms/mass/preview', { method: 'POST', body: JSON.stringify(pick) }),
    massSend: (pick: { people?: number[]; leads?: string[] }, body: string) => request<{ id: string }>('/sms/mass', { method: 'POST', body: JSON.stringify({ ...pick, body }) }),
    /** Nov 19: saved message templates and groups for mass texts, shared by the office. */
    massSaved: () => request<MassSaved>('/sms/mass/saved', { cache: 'no-store' } as any),
    massSaveAll: (d: MassSaved) => request<MassSaved>('/sms/mass/saved', { method: 'PUT', body: JSON.stringify(d) }),
    massList: () => request<{ id: string; at: string; body: string; byName: string | null; status: string; total: number; sent: number }[]>('/sms/mass', { cache: 'no-store' } as any),
    massGet: (id: string) => request<{ id: string; status: string; body: string; recipients: MassRecipient[]; sent: number; failed: number; skipped: number; waiting: number }>(`/sms/mass/${encodeURIComponent(id)}`, { cache: 'no-store' } as any),
    massStop: (id: string) => request(`/sms/mass/${encodeURIComponent(id)}/stop`, { method: 'POST' }),
    /** The public text-settings page (link in every text's footer). */
    prefs: (t: string) => request<{ phone: string; stopAll: boolean; off: string[] }>(`/texts/prefs?t=${encodeURIComponent(t)}`, { cache: 'no-store' } as any),
    savePrefs: (t: string, choice: { stopAll: boolean; off: string[] }) => request<{ phone: string; stopAll: boolean; off: string[] }>('/texts/prefs', { method: 'PUT', body: JSON.stringify({ t, ...choice }) }),
  },

  notifications: {
    /** My open board tasks and log entries, a few fields each (the bell). */
    myTasks: () => request<{
      board: { id: string; title: string; projectId: number | null; projectName: string | null; status?: string; updatedAt?: string; createdAt?: string }[];
      log: { id: string; subject?: string; description?: string; project?: string; status?: string; updatedAt?: string }[];
    }>('/notifications/my-tasks'),
    /** Sends the caller a sample assignment email, for checking the template. */
    test: () => request<{ sent: boolean; reason?: string }>('/notifications/test', { method: 'POST' }),
    /** My notification settings: each event's channels, my phone, and what's missing. */
    prefs: () => request<NotifyPrefs>('/notifications/prefs'),
    /** matrix: event -> channels ([] = no notification); null = back to the defaults. */
    setPrefs: (body: { matrix?: Record<string, string[]> | null; phone?: string }) => request<NotifyPrefs>('/notifications/prefs', { method: 'PUT', body: JSON.stringify(body) }),
    feed: (digest?: 'daily' | 'weekly') => request<NotifyFeedItem[]>(`/notifications/feed${digest ? `?digest=${digest}` : ''}`),
  },

  google: {
    status: () => request<GoogleStatus>('/google/status'),
    connectUrl: () => `${API_BASE}/google/connect`,
    disconnect: () => request<GoogleStatus>('/google/disconnect', { method: 'POST' }),
    testEmail: (to?: string) => request<{ sent: boolean; to: string }>('/google/test-email', { method: 'POST', body: JSON.stringify({ to }) }),
    send: (data: { to: string; subject: string; html: string; cc?: string; bcc?: string }) =>
      request('/google/send', { method: 'POST', body: JSON.stringify(data) }),
    /** Email the letter with the branded PDF attached. */
    sendLetter: (data: LetterInput) =>
      request<{ ok: boolean; filename: string }>('/google/send-letter', { method: 'POST', body: JSON.stringify(data) }),
    /** The same PDF the send would attach, as a blob for preview or download. */
    letterPdf: async (data: LetterInput): Promise<Blob> => {
      const token = session.get();
      const res = await fetch(`${API_BASE}/google/letter/pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error((body && body.message) || `Could not render the PDF (${res.status})`);
      }
      return res.blob();
    },
    testDrive: () => request<{ ok: boolean; folderId: string }>('/google/drive/test', { method: 'POST' }),
    driveFiles: (q?: string) => request<DriveFile[]>(`/google/drive/files${q ? `?q=${encodeURIComponent(q)}` : ''}`),
    /** Their own Gmail (Nov 13). */
    myMail: {
      status: () => request<{ connected: boolean; email: string; connectedAt?: string }>('/google/my-mail/status', { cache: 'no-store' } as any),
      connectUrl: () => `${API_BASE}/google/my-mail/connect`,
      disconnect: () => request<{ connected: boolean }>('/google/my-mail/disconnect', { method: 'POST' }),
    },
    myCalendar: {
      status: () => request<{ connected: boolean; email: string; connectedAt: string }>('/google/my-calendar/status'),
      connectUrl: () => `${API_BASE}/google/my-calendar/connect`,
      disconnect: () => request<{ connected: boolean }>('/google/my-calendar/disconnect', { method: 'POST' }),
      /** The signed-in user's own events for a window -- their real calendar. */
      events: (from: string, to: string) =>
        request<{ id: string; summary: string; start: string; end: string; allDay: boolean; htmlLink?: string }[]>(
          `/google/my-calendar/events?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
        ),
      /** Creates a real event (optionally with a Meet link and guests) on the signed-in user's own calendar. */
      createEvent: (body: { summary: string; start: string; end: string; description?: string; video?: boolean; location?: string; attendees?: string[] }) =>
        request<{ id: string; summary: string; start: string; end: string; allDay: boolean; htmlLink?: string; meetLink?: string }>(
          '/google/my-calendar/events', { method: 'POST', body: JSON.stringify(body) },
        ),
    },
  },
  dashboard: {
    /** The Dashboard's task cards, worked out on the server (today = the viewer's YYYY-MM-DD). */
    /** Nov 17: the Today panel -- my urgent / due tasks and my RFIs. */
    today: (today: string) => request<import('./components/TodayPanel').TodayData>(`/dashboard/today?today=${encodeURIComponent(today)}`, { cache: 'no-store' } as any),
    tasksSummary: (today: string) => request<TasksSummary>(`/dashboard/tasks-summary?today=${encodeURIComponent(today)}`),
    /** "My Tasks": my open work (assigned or collaborating), soonest due first -- `limit` rows and the total. */
    myTasks: (limit = 8) => request<{ total: number; rows: { key: string; title: string; context: string; dueDate?: string; priority?: string; where: 'board' | 'log'; to: string }[] }>(`/dashboard/my-tasks?limit=${limit}`),
    kpis: () => request('/dashboard/kpis'),
    budgetVsSpend: () => request('/dashboard/budget-vs-spend'),
    revenueByMonth: () => request('/dashboard/revenue-by-month'),
    leadFunnel: () => request('/dashboard/lead-funnel'),
    workload: () => request('/dashboard/workload'),
  },
  projects: {
    /** Archived projects (Nov 13) are left out unless asked for: 'only' or 'all'. */
    list: (archived?: 'only' | 'all') => request(archived ? `/projects?archived=${archived}` : '/projects'),
    archivePlan: () => request<{ on: boolean; afterDays: number; due: { id: number; name: string; stage: string; since?: string }[]; waiting: { id: number; name: string; stage: string; on?: string }[]; undated: { id: number; name: string; stage: string; on?: string }[] }>('/projects/archive-plan', { cache: 'no-store' } as any),
    applyArchive: () => request<{ archived: number; counting: number }>('/projects/archive-plan', { method: 'POST' }),
    archive: (id: string | number) => request(`/projects/${id}/archive`, { method: 'POST' }),
    restore: (id: string | number) => request(`/projects/${id}/restore`, { method: 'POST' }),
    get: (id: string) => request(`/projects/${id}`),
    create: (data: unknown) => request('/projects', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string | number, data: unknown) => request(`/projects/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id: string | number) => request(`/projects/${id}`, { method: 'DELETE' }),
    /** Put on hold (or change the hold): creates / moves the follow-up task. */
    hold: (id: string | number, body: { until: string; reason?: string; followUpId?: string }) =>
      request(`/projects/${id}/hold`, { method: 'POST', body: JSON.stringify(body) }),
    /** Off hold; its follow-up task is marked done. */
    resume: (id: string | number) => request(`/projects/${id}/resume`, { method: 'POST' }),
  },
  people: {
    /** Which phases someone works on for one project (crm, design, precon, construction). */
    setProjectPhases: (id: number, project: string, phases: string[]) => request<any>(`/people/${id}/project-phases`, { method: 'PUT', body: JSON.stringify({ project, phases }) }),
    list: (project?: string) => request(`/people${project ? `?project=${encodeURIComponent(project)}` : ''}`),
    get: (id: string) => request(`/people/${id}`),
    create: (data: unknown) => request('/people', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string | number, data: unknown) => request(`/people/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id: string | number) => request(`/people/${id}`, { method: 'DELETE' }),
    /** Possible duplicates of a contact being added (same name, email or phone), Expired first. */
    duplicates: (q: Record<string, string>) => request<DupMatch[]>(`/people/duplicates?${new URLSearchParams(q).toString()}`),
    /** Consultants saved with the firm as their name (Nov 10): what each would become, then apply. */
    projectIdPlan: () => request<{ id: number; name: string; projects: { id: number; name: string }[]; unmatched: string[] }[]>('/people/project-ids', { cache: 'no-store' } as any),
    applyProjectIds: () => request<{ applied: boolean; changed?: number }>('/people/project-ids', { method: 'POST', body: JSON.stringify({ confirm: true }) }),
    consultantFix: () => request<{ id: number; nameNow: string; nameAfter: string; company: string }[]>('/people/consultant-fix', { cache: 'no-store' } as any),
    applyConsultantFix: () => request<{ applied: boolean; changed?: number }>('/people/consultant-fix', { method: 'POST', body: JSON.stringify({ confirm: true }) }),
    /** Activity: logged interactions, RFPs / estimates, the company's point of contact, and alerts. */
    activity: (id: number) => request<ContactActivity>(`/people/${id}/activity`),
    logInteraction: (id: number, d: { kind: string; at: string; note?: string }) => request<ContactInteraction>(`/people/${id}/interactions`, { method: 'POST', body: JSON.stringify(d) }),
    removeInteraction: (id: number, interactionId: string) => request(`/people/${id}/interactions/${interactionId}`, { method: 'DELETE' }),
    setPointOfContact: (id: number, on: boolean) => request(`/people/${id}/point-of-contact`, { method: 'PUT', body: JSON.stringify({ on }) }),
    /** "Same person": link two records both ways (read-only Reference on each), or unlink. */
    link: (id: number, otherId: number) => request(`/people/${id}/same-as/${otherId}`, { method: 'POST' }),
    unlink: (id: number, otherId: number) => request(`/people/${id}/same-as/${otherId}`, { method: 'DELETE' }),
    /** Read a business card (front and/or back photo): fields to review, and a token that keeps the photos with the contact. */
    scanCard: (front?: File | null, back?: File | null) => {
      const f = new FormData();
      if (front) f.append('front', front, front.name);
      if (back) f.append('back', back, back.name);
      return requestForm<CardScan>('/people/business-card/scan', f);
    },
    /** Add or replace card photos on a saved contact. */
    addCard: (id: number, front?: File | null, back?: File | null) => {
      const f = new FormData();
      if (front) f.append('front', front, front.name);
      if (back) f.append('back', back, back.name);
      return requestForm<any>(`/people/${id}/business-card`, f);
    },
    removeCard: (id: number, side: 'front' | 'back') => request<any>(`/people/${id}/business-card/${side}`, { method: 'DELETE' }),
    cardUrl: (id: number, side: 'front' | 'back', thumb = false) => `${API_BASE}/people/${id}/business-card/${side}/content${thumb ? '?thumb=1' : ''}`,
    /** Bulk import (People -> Import): the template's columns, Excel -> CSV, and preview / apply. */
    importColumns: () => request('/people/import/columns'),
    importConvert: (file: File) => { const f = new FormData(); f.append('file', file, file.name); return requestForm('/people/import/convert', f); },
    importRows: (rows: Record<string, string>[], dryRun: boolean, update: boolean, defaultKind?: string) => request('/people/import', { method: 'POST', body: JSON.stringify({ rows, dryRun, update, ...(defaultKind ? { defaultKind } : {}) }) }),
  },
  meetings: {
    /** `archived`: include archived meetings (Nov 19). */
    list: (archived?: boolean) => request<import('./data/meetings').Meeting[]>(archived ? '/meetings?archived=1' : '/meetings'),
    /** Archive, bring back or delete several meetings (Nov 19). */
    bulk: (ids: string[], action: 'archive' | 'unarchive' | 'delete') => request<{ updated?: number; removed?: number }>('/meetings/bulk', { method: 'POST', body: JSON.stringify({ ids, action }) }),
    archive: (id: string, on = true) => request(`/meetings/${encodeURIComponent(id)}/${on ? 'archive' : 'unarchive'}`, { method: 'POST' }),
    /** Nov 20: no user = take it over yourself; null = back to the organiser. */
    sorter: (id: string, who?: { userId: string | null; name?: string }) => request<import('./data/meetings').Meeting>(`/meetings/${encodeURIComponent(id)}/sorter`, { method: 'POST', body: JSON.stringify(who ?? {}) }),
    /** Nov 19: meetings from the company Google Calendar -- status, first-run preview, apply (then hourly), on/off. */
    calendarSync: () => request<import('./components/CalendarSyncPanel').CalSyncStatus>('/meetings/calendar-sync', { cache: 'no-store' } as any),
    calendarPreview: () => request<import('./components/CalendarSyncPanel').CalSyncPreview>('/meetings/calendar-sync/preview', { method: 'POST' }),
    calendarApply: () => request<NonNullable<import('./components/CalendarSyncPanel').CalSyncStatus['last']>>('/meetings/calendar-sync/apply', { method: 'POST' }),
    calendarOn: (on: boolean) => request<import('./components/CalendarSyncPanel').CalSyncStatus>('/meetings/calendar-sync/settings', { method: 'POST', body: JSON.stringify({ on }) }),
    /** Grouped "From Special Actions Log" meetings someone hid (the entries stay in the log). */
    hiddenGroups: () => request<string[]>('/meetings/hidden-groups'),
    setHiddenGroups: (keys: string[], hidden: boolean) => request<string[]>('/meetings/hidden-groups', { method: 'POST', body: JSON.stringify({ keys, hidden }) }),
    create: (d: unknown) => request<import('./data/meetings').Meeting>('/meetings', { method: 'POST', body: JSON.stringify(d) }),
    update: (id: string, d: unknown) => request<import('./data/meetings').Meeting>(`/meetings/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(d) }),
    remove: (id: string) => request(`/meetings/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    get: (id: string) => request<import('./data/meetings').Meeting>(`/meetings/${encodeURIComponent(id)}`),
    /** "Notes by Gemini" Docs from the last 30 days, each with the meeting it belongs to (Nov 5). */
    googleNotes: () => request<{ id: string; name: string; link: string | null; modifiedTime: string | null; title: string; date: string | null; time: string | null; meetingId: string | null; meetingTitle: string | null; imported: boolean }[]>('/meetings/google-notes'),
    /** Import one Doc: onto its meeting, or onto a new meeting made from the Doc's name. */
    importGoogleDoc: (d: { docId?: string; link?: string }) => request<{ meeting: import('./data/meetings').Meeting; created: boolean }>('/meetings/google-notes/import', { method: 'POST', body: JSON.stringify(d) }),
    /** Pull the meeting's "Notes by Gemini" from Google: a Doc link, or found by title and date (Nov 3 sync). */
    importGoogle: (id: string, link?: string) => request<import('./data/meetings').Meeting>(`/meetings/${encodeURIComponent(id)}/import-google`, { method: 'POST', body: JSON.stringify({ link: link || undefined }) }),
    /** Raise a task, or a FOR RECORD item (FYI, observation, decision), from the meeting: a Special Actions Log entry linked to it. */
    /** Nov 27: board tasks raised in meetings (yours, or on your projects). */
    boardActions: () => request<import('./components/MoveMeetingTasksBanner').BoardAction[]>('/meetings/board-actions', { cache: 'no-store' } as any),
    moveToBoardPlan: () => request<{ applied: boolean; count: number; rows: { id: string; serial: string | null; subject: string; status: string; assignee: string | null; dueDate: string | null; meetingId: string; projectId: number | null; projectName: string }[] }>('/meetings/move-to-board/plan', { cache: 'no-store' } as any),
    moveToBoardApply: () => request<{ applied: boolean; count: number; moved: { id: string; boardId: string; serial: string }[] }>('/meetings/move-to-board/apply', { method: 'POST', body: JSON.stringify({ confirm: true }) }),
    addAction: (id: string, d: { topicType: string; subject: string; description?: string; assignedTo?: string; assignedToId?: string; dueDate?: string; priority?: string; tags?: string[]; collaborators?: { id: string; name: string }[]; project?: string; projectId?: number | null }) =>
      request<any>(`/meetings/${encodeURIComponent(id)}/actions`, { method: 'POST', body: JSON.stringify(d) }),
  },
  tasks: {
    /** Save pressed in the editor: send the emails held on this entry. */
    notify: (id: string) => request<{ sent: number }>(`/tasks/${encodeURIComponent(id)}/notify`, { method: 'POST' }),
    /** Projects and open leads a task can be linked to. */
    linkTargets: () => request<import('./data/linkTargets').LinkTargets>('/tasks/link-targets'),
    /** The Special Actions Log's statuses (Settings -> Special Actions Log statuses). */
    statuses: () => request<{ name: string; closed?: boolean; color?: string }[]>('/tasks/statuses'),
    /** What each priority means (Settings -> Task priorities). */
    priorities: () => request<PriorityDef[]>('/tasks/priorities'),
    savePriorities: (definitions: PriorityDef[]) => request<PriorityDef[]>('/tasks/priorities', { method: 'PUT', body: JSON.stringify({ definitions }) }),
    saveStatuses: (statuses: unknown) => request<{ name: string; closed?: boolean; color?: string }[]>('/tasks/statuses', { method: 'PUT', body: JSON.stringify({ statuses }) }),
    list: (tab?: string, project?: string, opts?: { slim?: boolean }) => {
      const params = new URLSearchParams();
      if (tab) params.set('tab', tab);
      if (project) params.set('project', project);
      if (opts?.slim) params.set('slim', '1');
      const qs = params.toString();
      return request(`/tasks${qs ? `?${qs}` : ''}`);
    },
    get: (id: string) => request(`/tasks/${id}`),
    /** One page of the Special Actions Log -- filtered, searched and sorted on the server. */
    page: (o: { tab?: string; pf?: string; archived?: boolean; q?: string; tag?: string; csi?: string; scope?: string; person?: string; parts?: string; sort?: string; dir?: string; page?: number; size?: number }) => {
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== '' && v !== false) params.set(k, v === true ? '1' : String(v));
      return request<{
        rows: import('./data/tasks').Task[]; total: number; page: number; size: number; pages: number;
        counts: { tabs: Record<string, number>; archived: number; mine: number; scope: { all: number; mine: number; fromMe: number; assigned: number } };
        facets: { projects: string[]; hasGeneral: boolean; labels: string[]; tags?: Record<string, number> };
      }>(`/tasks/page?${params}`);
    },
    create: (data: unknown) => request('/tasks', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) => request(`/tasks/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    /** Nov 27: deleting needs the reason (kept in the audit trail). */
    remove: (id: string, reason: string) => request(`/tasks/${id}`, { method: 'DELETE', body: JSON.stringify({ reason }) }),
    uploadAttachments: (id: string, files: File[] | FileList) => requestForm(`/tasks/${id}/attachments`, filesForm(files)),
    addLink: (id: string, name: string, url: string) => request(`/tasks/${id}/attachments/link`, { method: 'POST', body: JSON.stringify({ name, url }) }),
    removeAttachment: (id: string, attId: string) => request(`/tasks/${id}/attachments/${attId}`, { method: 'DELETE' }),
    /** One page of a log entry's comments and history from the server, newest first. */
    activity: (id: string, q: { page?: number; size?: number } = {}) => request<import('./components/ActivityFeed').HistoryPage>(`/tasks/${encodeURIComponent(id)}/activity?page=${q.page ?? 1}&size=${q.size ?? 20}`, { cache: 'no-store' }),
    addComment: (id: string, text: string) => request(`/tasks/${id}/comments`, { method: 'POST', body: JSON.stringify({ text }) }),
    /** FOR RECORD: attach an entry to a task or a change order, or detach it. */
    link: (id: string, kind: 'task' | 'changeOrder', targetId: string) => request<any>(`/tasks/${encodeURIComponent(id)}/links`, { method: 'POST', body: JSON.stringify({ kind, targetId }) }),
    unlink: (id: string, kind: 'task' | 'changeOrder', targetId: string) => request<any>(`/tasks/${encodeURIComponent(id)}/links/${kind}/${encodeURIComponent(targetId)}`, { method: 'DELETE' }),
    /** A task driven by the entry, on its project and meeting, linked both ways. */
    linkedTask: (id: string, d: { subject?: string; description?: string; assignedTo?: string; assignedToId?: string; dueDate?: string } = {}) =>
      request<{ task: any; entry: any }>(`/tasks/${encodeURIComponent(id)}/linked-task`, { method: 'POST', body: JSON.stringify(d) }),
  },
  pipeline: {
    /** Dec 4: CRM stage names, owners, response times and the default first-meeting agenda. */
    config: () => request<import('./data/pipeline').PipelineConfig>('/pipeline/config', { cache: 'no-store' } as any),
    setConfig: (c: Partial<Omit<import('./data/pipeline').PipelineConfig, 'welcomeEmail'>> & { welcomeEmail?: import('./data/pipeline').WelcomeEmailTemplate | null }) => request<import('./data/pipeline').PipelineConfig>('/pipeline/config', { method: 'PUT', body: JSON.stringify(c) }),
    teamBackfill: () => request<{ projectId: number; projectName: string; dealName: string; roles: Record<string, string> }[]>('/pipeline/team-backfill', { cache: 'no-store' } as any),
    applyTeamBackfill: () => request<{ applied: boolean; changed?: number; filled?: number }>('/pipeline/team-backfill', { method: 'POST', body: JSON.stringify({ confirm: true }) }),
    /** Archived deals are excluded unless asked for. */
    list: (includeArchived = false) => request(`/pipeline${includeArchived ? '?archived=true' : ''}`),
    stages: () => request('/pipeline/stages'),
    get: (id: string) => request(`/pipeline/${id}`),
    /** quiet: no "Incoming lead" notice yet -- the new-lead form announces it on Done. */
    create: (data: unknown, quiet = false) => request(`/pipeline${quiet ? '?quiet=1' : ''}`, { method: 'POST', body: JSON.stringify(data) }),
    announce: (id: string) => request<{ sent: boolean }>(`/pipeline/${encodeURIComponent(id)}/announce`, { method: 'POST' }),
    updateStage: (id: string, stage: string) => request(`/pipeline/${id}/stage`, { method: 'PUT', body: JSON.stringify({ stage }) }),
    setArchived: (id: string, archived: boolean) =>
      request(`/pipeline/${id}/archived`, { method: 'PUT', body: JSON.stringify({ archived }) }),
    setRoles: (id: string, roles: Record<string, string>) =>
      request(`/pipeline/${id}/roles`, { method: 'PUT', body: JSON.stringify(roles) }),
    /** Why a lead died, in full (Cold / Lost / Cancelled / Pass, reasons, notes). */
    /** Who picks a held lead back up (follow_up) or monitors a referral (monitor). */
    setWatcher: (id: string, body: { role: 'follow_up' | 'monitor'; id: string; name: string }) => request<any>(`/pipeline/${id}/watcher`, { method: 'PUT', body: JSON.stringify(body) }),
    setDeadReason: (id: string, body: import('./data/deadReasons').DeadReason) => request<any>(`/pipeline/${id}/dead-reason`, { method: 'PUT', body: JSON.stringify(body) }),
    setLoss: (id: string, data: { lossReason: string; note?: string }) => request(`/pipeline/${id}/loss`, { method: 'PUT', body: JSON.stringify(data) }),
    setRejection: (id: string, data: { rejectionType: 'internal' | 'client' | 'referred'; rejectionReason?: string; lossReason?: string; referredToName?: string; referredToCompany?: string; referredToContact?: string }) =>
      request(`/pipeline/${id}/rejection`, { method: 'PUT', body: JSON.stringify(data) }),
    logFollowUp: (id: string, data: Record<string, unknown>) =>
      request(`/pipeline/${id}/follow-up`, { method: 'POST', body: JSON.stringify(data) }),
    setNotes: (id: string, data: { notes: unknown[]; action: string; stageName?: string; text?: string }) =>
      request(`/pipeline/${id}/notes`, { method: 'PUT', body: JSON.stringify(data) }),
    addEvent: (id: string, action: string) =>
      request(`/pipeline/${id}/event`, { method: 'PUT', body: JSON.stringify({ action }) }),
    /** Approved lead becomes a project; the card is archived off the board. */
    convert: (id: string, data: { stage?: string; name?: string; contractAmt?: string }) =>
      request<{ project: { id: number; name: string; stage: string }; deal: unknown }>(
        `/pipeline/${id}/convert`, { method: 'POST', body: JSON.stringify(data) }),
    remove: (id: string) => request(`/pipeline/${id}`, { method: 'DELETE' }),
  },
  leads: {
    /** Nov 28 deck: the private link an invite carries, where the client suggests other times. */
    rescheduleLink: (id: string, kind: 'meeting' | 'site') => request<{ url: string }>(`/leads/${encodeURIComponent(id)}/reschedule-link?kind=${kind}`),
    clearReschedule: (id: string) => request<{ ok: boolean }>(`/leads/${encodeURIComponent(id)}/reschedule/clear`, { method: 'POST' }),
    /** What each save of a lead changed, newest first (Full Details history). */
    history: (id: string) => request<{ id: number; at: string; by?: string; changes: Record<string, { from: unknown; to: unknown }> }[]>(`/leads/${encodeURIComponent(id)}/versions`, { cache: 'no-store' }),
    list: () => request('/leads'),
    options: () => request('/leads/options'),
    get: (id: string) => request(`/leads/${id}`),
    create: (data: unknown) => request('/leads', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) => request(`/leads/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => request(`/leads/${id}`, { method: 'DELETE' }),
  },
  scoring: {
    getTemplate: () => request('/scoring/template'),
    saveTemplate: (criteria: unknown) => request('/scoring/template', { method: 'PUT', body: JSON.stringify({ criteria }) }),
  },
  emailTemplates: {
    list: () => request('/email-templates'),
    get: (id: string) => request(`/email-templates/${id}`),
    create: (data: unknown) => request('/email-templates', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) => request(`/email-templates/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => request(`/email-templates/${id}`, { method: 'DELETE' }),
  },
  leadFiles: {
    list: (leadId: string) => request<any[]>(`/lead-files/${encodeURIComponent(leadId)}`),
    /** The client welcome email + private upload link (F11). */
    /** Every file on a lead / project: its own, the client's, its tasks', RFIs', File Room -- numbered. */
    all: (leadId: string) => request<any>(`/lead-files/${encodeURIComponent(leadId)}/all`),
    allForProject: (projectId: number) => request<any>(`/lead-files/project/${projectId}/all`),
    welcomeStatus: (leadId: string) => request<any>(`/lead-files/${encodeURIComponent(leadId)}/welcome`),
    sendWelcome: (leadId: string, d: { to?: string; note?: string; items?: string[] }) => request<any>(`/lead-files/${encodeURIComponent(leadId)}/welcome`, { method: 'POST', body: JSON.stringify(d) }),
    disableWelcome: (leadId: string) => request<any>(`/lead-files/${encodeURIComponent(leadId)}/welcome/disable`, { method: 'POST' }),
    /** `stage` tags the files with the pipeline stage they belong to. */
    upload: (leadId: string, files: File[], stage?: string, stageName?: string, onBytes?: (sent: number) => void) => {
      const path = `/lead-files/${encodeURIComponent(leadId)}/attachments${stage ? `?stage=${encodeURIComponent(stage)}&stageName=${encodeURIComponent(stageName || '')}` : ''}`;
      // Nov 28 deck: a progress bar while several files go up.
      return onBytes ? sendFormWithProgress<any[]>(path, filesForm(files), onBytes) : requestForm<any[]>(path, filesForm(files));
    },
    rename: (leadId: string, attId: string, name: string) => request<any[]>(`/lead-files/${encodeURIComponent(leadId)}/attachments/${encodeURIComponent(attId)}`, { method: 'PUT', body: JSON.stringify({ name }) }),
    link: (leadId: string, name: string, url: string, stage?: string, stageName?: string) =>
      request<any[]>(`/lead-files/${encodeURIComponent(leadId)}/attachments/link`, { method: 'POST', body: JSON.stringify({ name, url, stage, stageName }) }),
    remove: (leadId: string, attId: string) => request<any[]>(`/lead-files/${encodeURIComponent(leadId)}/attachments/${encodeURIComponent(attId)}`, { method: 'DELETE' }),
  },
  /** Nov 28 deck: the client suggests other times for their meeting -- no account, keyed by the invite link's token. */
  reschedule: {
    view: (token: string) => request<any>(`/reschedule?token=${encodeURIComponent(token)}`),
    request: (token: string, body: { times: string[]; note?: string }) => request<any>(`/reschedule?token=${encodeURIComponent(token)}`, { method: 'POST', body: JSON.stringify(body) }),
  },
  /** The client's own upload page -- no account, keyed by the link's token. */
  clientUpload: {
    view: (token: string) => request<any>(`/client-upload?token=${encodeURIComponent(token)}`),
    /** Nov 28 deck: a link (cloud folder, website) with a note, instead of a file. */
    link: (token: string, body: { url: string; note?: string; item?: string }) => request<any>(`/client-upload/link?token=${encodeURIComponent(token)}`, { method: 'POST', body: JSON.stringify(body) }),
    upload: (token: string, files: File[], item?: string) => { const f = filesForm(files); if (item) f.append('item', item); return requestForm<any>(`/client-upload/files?token=${encodeURIComponent(token)}`, f); },
    /** Dec 3: a big file (a full plan set, up to 2 GB) in 8 MB pieces, each retried if the connection blips. */
    uploadBig: async (token: string, file: File, item: string, onProgress?: (sent: number) => void) => {
      const t = encodeURIComponent(token);
      const start = await request<{ id: string; chunkSize: number }>(`/client-upload/chunked?token=${t}`, { method: 'POST', body: JSON.stringify({ name: file.name, size: file.size, mimeType: file.type || 'application/octet-stream', item }) });
      let offset = 0;
      for (;;) {
        const piece = file.slice(offset, Math.min(file.size, offset + start.chunkSize));
        let r: { done: boolean; received: number; view?: any } | null = null;
        for (let attempt = 1; attempt <= 4; attempt++) {
          try {
            r = await request<{ done: boolean; received: number; view?: any }>(`/client-upload/chunked/${encodeURIComponent(start.id)}?token=${t}&offset=${offset}`, { method: 'PUT', body: piece, headers: { 'Content-Type': 'application/octet-stream' } });
            break;
          } catch (e) {
            if (attempt === 4 || (e as { status?: number }).status === 404) throw e;
            await new Promise((ok) => setTimeout(ok, 1500 * attempt));
          }
        }
        if (r!.done) { onProgress?.(file.size); return r!.view; }
        offset = r!.received;
        onProgress?.(offset);
      }
    },
  },
  rfis: {
    access: () => request<{ view: boolean; manage: boolean }>('/rfis/access'),
    /** Nov 19: send a project's RFI Log -- who it can go to, then send. */
    logRecipients: (projectId: number) => request<{ name: string; email: string; kind: string }[]>(`/rfis/log/recipients?projectId=${projectId}`),
    sendLog: (projectId: number, to: string[], note?: string) => request<{ sent: number; total: number; open: number; overdue: number }>('/rfis/log/send', { method: 'POST', body: JSON.stringify({ projectId, to, note }) }),
    /** Nov 17: the RFI's numbered callouts on its drawings; its own draft layer; publishing them to the set. */
    callouts: (id: string) => request<{ id: string; n: number; fileId: string; page: number; kind: string; note: string; authorName: string; draft: boolean }[]>(`/rfis/${encodeURIComponent(id)}/callouts`, { cache: 'no-store' } as any),
    calloutLabel: (id: string, markupId: string, label: string) => request<any[]>(`/rfis/${encodeURIComponent(id)}/callouts/${encodeURIComponent(markupId)}/label`, { method: 'POST', body: JSON.stringify({ label }) }),
    draftLayer: (id: string, fileId: string) => request<{ layer: string; rfiId: string; number: string }>(`/rfis/${encodeURIComponent(id)}/draft-layer`, { method: 'POST', body: JSON.stringify({ fileId }) }),
    publishMarkups: (id: string) => request<{ published: number; layer: string }>(`/rfis/${encodeURIComponent(id)}/publish-markups`, { method: 'POST' }),
    list: (projectId?: number) => request<any[]>(`/rfis${projectId ? `?projectId=${projectId}` : ''}`),
    /** Nov 28 deck: merge duplicate RFIs into this one (the others are voided as merged). */
    merge: (id: string, fromIds: string[]) => request<any>(`/rfis/${encodeURIComponent(id)}/merge`, { method: 'POST', body: JSON.stringify({ fromIds }) }),
    /** One page of the RFI log, filtered and sorted on the server, with its counts and stat cards. */
    page: (o: { projectId?: number; status?: string; q?: string; csi?: string; sort?: string; dir?: string; page?: number; size?: number; today?: string }) => {
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== '') params.set(k, String(v));
      return request<{ rows: any[]; total: number; page: number; size: number; pages: number; any: boolean;
        counts: { open: number; overdue: number; answered: number }; stats: { draft: number; avg: number | null; cost: number; closed: number } }>(`/rfis/page?${params}`);
    },
    get: (id: string) => request<any>(`/rfis/${encodeURIComponent(id)}`),
    create: (data: unknown) => request<any>('/rfis', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) => request<any>(`/rfis/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id: string) => request(`/rfis/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    send: (id: string, note?: string, by: 'email' | 'notify' | 'publish' = 'email') => request<any>(`/rfis/${encodeURIComponent(id)}/send`, { method: 'POST', body: JSON.stringify({ note, by }) }),
    addNote: (id: string, text: string, attachmentIds: string[] = []) => request<any>(`/rfis/${encodeURIComponent(id)}/notes`, { method: 'POST', body: JSON.stringify({ text, attachmentIds }) }),
    markSent: (id: string) => request<any>(`/rfis/${encodeURIComponent(id)}/mark-sent`, { method: 'POST' }),
    requestPublish: (id: string) => request<any>(`/rfis/${encodeURIComponent(id)}/request-publish`, { method: 'POST' }),
    publish: (id: string) => request<any>(`/rfis/${encodeURIComponent(id)}/publish`, { method: 'POST' }),
    answer: (id: string, data: unknown) => request<any>(`/rfis/${encodeURIComponent(id)}/answer`, { method: 'POST', body: JSON.stringify(data) }),
    close: (id: string, note?: string) => request<any>(`/rfis/${encodeURIComponent(id)}/close`, { method: 'POST', body: JSON.stringify({ note }) }),
    reopen: (id: string) => request<any>(`/rfis/${encodeURIComponent(id)}/reopen`, { method: 'POST' }),
    void: (id: string, reason: string) => request<any>(`/rfis/${encodeURIComponent(id)}/void`, { method: 'POST', body: JSON.stringify({ reason }) }),
    pdfUrl: (id: string, download = false) => `${API_BASE}/rfis/${encodeURIComponent(id)}/pdf${download ? '?download=1' : ''}`,
    upload: (id: string, files: File[]) => requestForm<any>(`/rfis/${encodeURIComponent(id)}/attachments`, filesForm(files)),
    link: (id: string, name: string, url: string) => request<any>(`/rfis/${encodeURIComponent(id)}/attachments/link`, { method: 'POST', body: JSON.stringify({ name, url }) }),
    removeAttachment: (id: string, attId: string) => request<any>(`/rfis/${encodeURIComponent(id)}/attachments/${encodeURIComponent(attId)}`, { method: 'DELETE' }),
  },
  reminders: {
    /** Every digest, now (admin). */
    run: () => request<{ sent: number; skipped: number; recipients: string[] }>('/reminders/send-all', { method: 'POST' }),
    /** Just mine, now -- whatever the schedule says. */
    mine: () => request<{ sent: boolean; reason?: string; overdue: number; today: number; soon: number }>('/reminders/mine', { method: 'POST' }),
  },
  /** Backup sheets per project (Oct 30 sync; admins). */
  backup: {
    sheets: () => request<{ enabled: boolean; lastRun: string | null; lastResult: { projects: number; failed: { project: string; error?: string }[] } | null; connected: boolean; folder?: string }>('/backup/sheets', { cache: 'no-store' } as any),
    setSheets: (enabled: boolean) => request<{ enabled: boolean; lastRun: string | null; lastResult: { projects: number; failed: { project: string; error?: string }[] } | null; connected: boolean; folder?: string }>('/backup/sheets', { method: 'PUT', body: JSON.stringify({ enabled }) }),
    /** Drive folder for the sheet, inside the project folder (Nov 13); blank = the project folder. */
    setSheetsFolder: (folder: string) => request<{ enabled: boolean; lastRun: string | null; lastResult: { projects: number; failed: { project: string; error?: string }[] } | null; connected: boolean; folder?: string }>('/backup/sheets', { method: 'PUT', body: JSON.stringify({ folder }) }),
    /** Weekly database copy (Batch 6; admins): zipped JSON in Drive, last 8 kept. */
    database: () => request<DbBackupStatus>('/backup/database', { cache: 'no-store' } as any),
    setDatabase: (enabled: boolean) => request<DbBackupStatus>('/backup/database', { method: 'PUT', body: JSON.stringify({ enabled }) }),
    runDatabase: () => request<{ ok: boolean; verified?: boolean; name: string; bytes: number; tables: number; rows: number; removed: number }>('/backup/database/run', { method: 'POST' }),
    runSheets: (projectId?: number) => request<{ at: string; projects: number; failed: { project: string; error?: string }[] }>('/backup/sheets/run', { method: 'POST', body: JSON.stringify({ projectId }) }),
  },
  /** The shared tag bank (Oct 30 sync): standard tags plus everyone's custom ones. */
  tags: {
    list: () => request<TagInfo[]>('/tags', { cache: 'no-store' } as any),
    add: (name: string) => request<TagInfo>('/tags', { method: 'POST', body: JSON.stringify({ name }) }),
    rename: (key: string, name: string) => request<{ changed: number }>(`/tags/${encodeURIComponent(key)}`, { method: 'PUT', body: JSON.stringify({ name }) }),
    remove: (key: string) => request<{ changed: number }>(`/tags/${encodeURIComponent(key)}`, { method: 'DELETE' }),
  },
  /** The project's internal team (Nov 13): who fills each role; tasks given to a role follow. */
  projectTeam: {
    get: (projectId: number) => request<{ roles: Record<string, string>; summary: { key: string; label: string; userId: string | null; name: string | null; waiting: number }[] }>(`/project-phases/team?projectId=${projectId}`, { cache: 'no-store' } as any),
    set: (projectId: number, roles: Record<string, string>) => request<{ roles: Record<string, string>; summary: { key: string; label: string; userId: string | null; name: string | null; waiting: number }[]; filled: number }>('/project-phases/team', { method: 'PUT', body: JSON.stringify({ projectId, roles }) }),
  },
  users: {
    list: () => request('/users'),
    /** Names and roles of the team, for people pickers -- open to all staff (the full list is admin-only). */
    directory: () => request('/users/directory'),
    create: (data: unknown) => request('/users', { method: 'POST', body: JSON.stringify(data) }),
    /** Logins with no People record (they can't be given projects), and adding them all to People. */
    unlinked: () => request<{ id: string; name: string; email: string; tier: string; roleKey: string }[]>('/users/unlinked', { cache: 'no-store' } as any),
    linkPeople: () => request<{ linked: number }>('/users/link-people', { method: 'POST' }),
    update: (id: string, data: unknown) => request(`/users/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id: string) => request(`/users/${id}`, { method: 'DELETE' }),
    /** Nov 30: open tasks and project roles still theirs, asked before deleting. */
    removalCheck: (id: string) => request<import('./data/userRemoval').RemovalCheck>(`/users/${encodeURIComponent(id)}/removal-check`, { cache: 'no-store' } as any),
    resendInvite: (id: string) => request<{ invite: { sent: boolean; url?: string; error?: string } }>(`/users/${id}/resend-invite`, { method: 'POST' }),
    /** A person's access: their role's settings and their own changes. */
    access: (id: string) => request<{ userId: string; roleKey: string; roleName: string; rolePermissions: import('./data/users').RolePermissions; overrides: Record<string, { level?: string; extent?: string }> }>(`/users/${encodeURIComponent(id)}/access`),
    setAccess: (id: string, overrides: Record<string, { level?: string; extent?: string }>) => request<any>(`/users/${encodeURIComponent(id)}/access`, { method: 'PUT', body: JSON.stringify({ overrides }) }),
  },
  roles: {
    /** Duplicate roles and who would move (Nov 3 sync); merging needs a confirm. */
    duplicates: () => request<{ from: { key: string; name: string }; to: { key: string; name: string }; users: { id: string; name: string; email: string }[] }[]>('/roles/duplicates', { cache: 'no-store' } as any),
    mergeDuplicates: () => request<{ applied: boolean; moved?: number; removed?: string[] }>('/roles/duplicates/merge', { method: 'POST', body: JSON.stringify({ confirm: true }) }),
    /** Field roles vs the access sheet (Nov 10): what would change, and apply it after review. */
    fieldPolicy: () => request<{ key: string; name: string; changes: { key: string; from: string; to: string }[] }[]>('/roles/field-policy', { cache: 'no-store' } as any),
    applyFieldPolicy: () => request<{ applied: boolean; roles?: string[] }>('/roles/field-policy/apply', { method: 'POST', body: JSON.stringify({ confirm: true }) }),
    list: () => request('/roles'),
    create: (data: unknown) => request('/roles', { method: 'POST', body: JSON.stringify(data) }),
    update: (key: string, data: unknown) => request(`/roles/${key}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (key: string) => request(`/roles/${key}`, { method: 'DELETE' }),
    /** The PEOPLE ACCESS sheet's rows: a preview (dryRun) or applied. */
  },
  /** Nov 17: client approval bundles -- RFIs, decisions and change orders sent together, signed once. */
  clientApprovals: {
    candidates: (projectId: number) => request<import('./components/ClientApprovals').Candidates>(`/client-approvals/candidates?projectId=${projectId}`, { cache: 'no-store' } as any),
    list: (projectId: number) => request<import('./components/ClientApprovals').Bundle[]>(`/client-approvals?projectId=${projectId}`, { cache: 'no-store' } as any),
    create: (d: { projectId: number; title?: string; items: { kind: string; id: string }[] }) => request<import('./components/ClientApprovals').Bundle>('/client-approvals', { method: 'POST', body: JSON.stringify(d) }),
    send: (id: string, d: { to?: string; message?: string }) => request<{ sent: boolean; to: string }>(`/client-approvals/${encodeURIComponent(id)}/send`, { method: 'POST', body: JSON.stringify(d) }),
    publicView: (token: string) => request<any>(`/client-approvals/public?token=${encodeURIComponent(token)}`, { cache: 'no-store' } as any),
    publicSign: (token: string, d: unknown) => request<{ signed: boolean }>(`/client-approvals/public/sign?token=${encodeURIComponent(token)}`, { method: 'POST', body: JSON.stringify(d) }),
  },
  /** Nov 17: a board's epics (named groups of tasks) with progress. projectId null = General Tasks. */
  epics: {
    list: (projectId: number | null) => request<import('./data/projectTasks').Epic[]>(`/project-epics?projectId=${projectId == null ? 'general' : projectId}`, { cache: 'no-store' } as any),
    create: (data: { projectId: number | null; name: string; color?: string; dueDate?: string | null }) => request<import('./data/projectTasks').Epic>('/project-epics', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: { name?: string; color?: string; dueDate?: string | null; order?: number }) => request<import('./data/projectTasks').Epic>(`/project-epics/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id: string) => request<{ ok: boolean }>(`/project-epics/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
  projectTasks: {
    /** Nov 17: merge duplicates into one task -- files, comments and history move; duplicates become closed subtasks. */
    merge: (keepId: string, mergeIds: string[]) => request<import('./data/projectTasks').ProjectTask>('/project-tasks/merge', { method: 'POST', body: JSON.stringify({ keepId, mergeIds }) }),
    /** Save pressed in the task editor: send the emails held on the task and its subtasks. */
    notify: (id: string) => request<{ sent: number }>(`/project-tasks/${encodeURIComponent(id)}/notify`, { method: 'POST' }),
    /** Nov 28 deck: off the Gantt; the tasks linked to it are re-linked (relink: taskId -> links). */
    deactivate: (id: string, relink: Record<string, { id: string; type: string; lag: number }[]> = {}) =>
      request<{ task: any; relinked: { id: string; deps: any[] }[] }>(`/project-tasks/${encodeURIComponent(id)}/deactivate`, { method: 'POST', body: JSON.stringify({ relink }) }),
    /** Back on the Gantt; the re-linked tasks get their original links again. */
    reactivate: (id: string) => request<{ task: any; restored: { id: string; deps: any[] }[] }>(`/project-tasks/${encodeURIComponent(id)}/reactivate`, { method: 'POST' }),
    /** projectId: a number scopes to that project; null scopes to the
     *  General Tasks board; omitted (list only) returns everything. */
    board: (projectId: number | null, opts?: { slim?: boolean }) => request(`/project-tasks/board?projectId=${projectId === null ? 'null' : projectId}${opts?.slim ? '&slim=1' : ''}`),
    /** opts.slim: without each task's comments and history (they come with `get` when a task is opened). */
    list: (projectId?: number | null, opts?: { slim?: boolean }) => {
      const params = new URLSearchParams();
      if (projectId !== undefined) params.set('projectId', projectId === null ? 'null' : String(projectId));
      if (opts?.slim) params.set('slim', '1');
      const qs = params.toString();
      return request(`/project-tasks${qs ? `?${qs}` : ''}`);
    },
    /** One task in full, comments and history included. */
    get: (id: string) => request<import('./data/projectTasks').ProjectTask>(`/project-tasks/${encodeURIComponent(id)}`),
    create: (data: unknown) => request('/project-tasks', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) => request(`/project-tasks/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    /** Nov 27: admins and principals move a task (with its subtasks) to another project; null = General. */
    move: (id: string, projectId: number | null) => request<any>(`/project-tasks/${encodeURIComponent(id)}/move`, { method: 'POST', body: JSON.stringify({ projectId }) }),
    /** Nov 27: deleting needs the reason (kept in the audit trail). */
    remove: (id: string, reason: string) => request(`/project-tasks/${id}`, { method: 'DELETE', body: JSON.stringify({ reason }) }),
    reorder: (sectionId: string, ids: string[]) => request('/project-tasks/reorder', { method: 'PUT', body: JSON.stringify({ sectionId, ids }) }),
    uploadAttachments: (id: string, files: File[] | FileList) => requestForm(`/project-tasks/${id}/attachments`, filesForm(files)),
    addLink: (id: string, name: string, url: string) => request(`/project-tasks/${id}/attachments/link`, { method: 'POST', body: JSON.stringify({ name, url }) }),
    removeAttachment: (id: string, attId: string) => request(`/project-tasks/${id}/attachments/${attId}`, { method: 'DELETE' }),
    /** One page of a task's comments and history from the server, newest first. */
    activity: (id: string, q: { page?: number; size?: number } = {}) => request<import('./components/ActivityFeed').HistoryPage>(`/project-tasks/${encodeURIComponent(id)}/activity?page=${q.page ?? 1}&size=${q.size ?? 20}`, { cache: 'no-store' }),
    addComment: (id: string, text: string) => request(`/project-tasks/${id}/comments`, { method: 'POST', body: JSON.stringify({ text }) }),
  },
  projectProgram: {
    get: (projectId: number) => request(`/project-program?projectId=${projectId}`),
    save: (projectId: number, data: unknown) => request('/project-program', { method: 'PUT', body: JSON.stringify({ projectId, data }) }),
    complete: (projectId: number, complete: boolean) => request('/project-program/complete', { method: 'PUT', body: JSON.stringify({ projectId, complete }) }),
    /** The client's own read of their project's program, gated by the People directory. */
    mine: (projectId: number) => request<{
      data: unknown; updatedAt: string; sentAt: string; signedAt: string; signedByName: string; signedByEmail: string;
    }>(`/project-program/mine?projectId=${projectId}`),
    /** The client's e-signature -- image is a base64 PNG from the signature pad. */
    sign: (projectId: number, name: string, image: string) =>
      request<{ signedAt: string; signedByName: string }>('/project-program/sign', { method: 'POST', body: JSON.stringify({ projectId, name, image }) }),
    /** Same document, held against a lead -- the programme is produced before conversion. */
    getForLead: (leadId: string) => request(`/project-program?leadId=${encodeURIComponent(leadId)}`),
    saveForLead: (leadId: string, data: unknown) => request('/project-program', { method: 'PUT', body: JSON.stringify({ leadId, data }) }),
    completeForLead: (leadId: string, complete: boolean) => request('/project-program/complete', { method: 'PUT', body: JSON.stringify({ leadId, complete }) }),
    /** The program on the letterhead, as a blob to preview or download. */
    pdf: async (payload: unknown): Promise<Blob> => {
      const token = session.get();
      const res = await fetch(`${API_BASE}/project-program/pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error((body && body.message) || `Could not render the PDF (${res.status})`);
      }
      return res.blob();
    },
    /** Email it to the client with that same PDF attached -- plus any extra files chosen. */
    send: (payload: unknown) =>
      request<{ ok: boolean; filename: string; to: string; attachmentCount: number }>('/project-program/send', { method: 'POST', body: JSON.stringify(payload) }),
    /** Every past save, newest first -- the living document's history. */
    versions: (owner: { projectId?: number; leadId?: string }) =>
      request<{ id: number; savedAt: string; savedBy: string }[]>(
        `/project-program/versions?${owner.leadId ? `leadId=${encodeURIComponent(owner.leadId)}` : `projectId=${owner.projectId}`}`,
      ),
    getVersion: (id: number, owner: { projectId?: number; leadId?: string }) =>
      request<{ id: number; savedAt: string; savedBy: string; data: unknown }>(
        `/project-program/versions/${id}?${owner.leadId ? `leadId=${encodeURIComponent(owner.leadId)}` : `projectId=${owner.projectId}`}`,
      ),
    restoreVersion: (id: number, owner: { projectId?: number; leadId?: string }) =>
      request(`/project-program/versions/${id}/restore`, { method: 'POST', body: JSON.stringify(owner) }),
  },
  proposals: {
    /** Client contracts sent and not signed yet (Approvals). */
    awaiting: () => request<{ dealId: string; dealName: string; subject: string; amount: string; sentAt: string; sentTo: string }[]>('/proposals/awaiting'),
    get: (dealId: string) => request(`/proposals?dealId=${encodeURIComponent(dealId)}`),
    save: (dealId: string, body: { subject?: string; html?: string; amount?: string; requiresSecondSignatory?: boolean }) =>
      request('/proposals', { method: 'PUT', body: JSON.stringify({ dealId, ...body }) }),
    /** Whatever is currently in the composer, rendered as a PDF to preview -- no save needed first. */
    pdf: async (body: { subject?: string; html?: string; amount?: string; dealName?: string }): Promise<Blob> => {
      const token = session.get();
      const res = await fetch(`${API_BASE}/proposals/pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error((errBody && errBody.message) || `Could not render the PDF (${res.status})`);
      }
      return res.blob();
    },
    /** Emails the proposal with the letterhead PDF attached, plus a 10-day signing link -- and any extra files chosen. */
    send: (dealId: string, to: string, cc?: string, extraAttachments?: { filename: string; mimeType?: string; contentBase64: string }[]) =>
      request<{ ok: boolean; to: string; link: string; attachmentCount: number }>('/proposals/send', { method: 'POST', body: JSON.stringify({ dealId, to, cc, extraAttachments }) }),
    /** The prospect's own view, no account needed -- gated by the signed link's token. */
    public: {
      get: (token: string) => request(`/proposals/public?token=${encodeURIComponent(token)}`),
      sign: (token: string, name: string, email: string, image: string, reviewedAllPages: boolean, slot: 1 | 2 = 1) =>
        request('/proposals/public/sign', { method: 'POST', body: JSON.stringify({ token, name, email, image, reviewedAllPages, slot }) }),
      /** A real, scrollable PDF -- for an <iframe>/<embed>, not a fetch call. */
      pdfUrl: (token: string) => `${API_BASE}/proposals/public/pdf?token=${encodeURIComponent(token)}`,
    },
  },
  /** Contracts signed inside ODIN: templates, drafts, sending, counter-signing, the signed PDF. */
  contracts: {
    types: () => request<{ types: ContractTypeInfo[]; mergeFields: [string, string][]; caClauses?: string }>('/contracts/types'),
    /** Dec 10: how contracts look on paper. */
    style: () => request<{ style: string; styles: { key: string; name: string; hint: string }[] }>('/contracts/style'),
    setStyle: (style: string) => request<{ style: string; styles: { key: string; name: string; hint: string }[] }>('/contracts/style', { method: 'PUT', body: JSON.stringify({ style }) }),
    stylePreview: (style: string) => request<{ html: string }>(`/contracts/style/preview?style=${encodeURIComponent(style)}`),
    templates: () => request<ContractTemplate[]>('/contracts/templates'),
    createTemplate: (d: Partial<ContractTemplate>) => request<ContractTemplate>('/contracts/templates', { method: 'POST', body: JSON.stringify(d) }),
    saveTemplate: (id: string, d: Partial<ContractTemplate>) => request<ContractTemplate>(`/contracts/templates/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(d) }),
    removeTemplate: (id: string) => request(`/contracts/templates/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    /** Email yourself the template filled with sample details, with the PDF it makes (Oct 30 sync). */
    previewTemplate: (t: { name: string; type: string; html: string }) => request<{ to: string }>('/contracts/templates/preview', { method: 'POST', body: JSON.stringify(t) }),
    list: (q: Record<string, string> = {}) => request<Contract[]>(`/contracts?${new URLSearchParams(q).toString()}`),
    get: (id: string) => request<Contract>(`/contracts/${encodeURIComponent(id)}`),
    create: (d: Record<string, unknown>) => request<Contract>('/contracts', { method: 'POST', body: JSON.stringify(d) }),
    update: (id: string, d: Record<string, unknown>) => request<Contract>(`/contracts/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(d) }),
    remove: (id: string) => request(`/contracts/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    send: (id: string, d: { note?: string; resendKeys?: string[] } = {}) => request<{ sent: string[] }>(`/contracts/${encodeURIComponent(id)}/send`, { method: 'POST', body: JSON.stringify(d) }),
    countersign: (id: string, d: { name: string; initials: string; image: string; initialled: number; reviewed: boolean }) => request<Contract>(`/contracts/${encodeURIComponent(id)}/countersign`, { method: 'POST', body: JSON.stringify(d) }),
    void: (id: string, reason: string) => request<Contract>(`/contracts/${encodeURIComponent(id)}/void`, { method: 'POST', body: JSON.stringify({ reason }) }),
    /** The contract as a PDF (signed once it is), for viewing or downloading. */
    pdf: async (id: string) => new Blob([await requestBytes(`/contracts/${encodeURIComponent(id)}/pdf`)], { type: 'application/pdf' }),
    /** File Room files on a project that can go with a contract (estimates, drawings, specs). */
    files: (projectId: number) => request<{ id: string; name: string; folderPath: string[] }[]>(`/contracts/files?projectId=${projectId}`),
    /** A project's change orders and subcontracts / POs, for a contract to be about. */
    links: (projectId: number) => request<{ changeOrders: { id: string; number: string; title: string; amount: number | null; status: string }[]; commitments: { id: string; number: string; title: string; vendorName: string; contractorId?: string | null; type: string }[] }>(`/contracts/links?projectId=${projectId}`),
    public: {
      get: (token: string) => request<ContractSigningView>(`/contracts/public?token=${encodeURIComponent(token)}`),
      sign: (token: string, d: { name: string; initials: string; image: string; initialled: number; reviewed: boolean }) => request<ContractSigningView>('/contracts/public/sign', { method: 'POST', body: JSON.stringify({ token, ...d }) }),
      pdfUrl: (token: string, download = false) => `${API_BASE}/contracts/public/pdf?token=${encodeURIComponent(token)}${download ? '&download=1' : ''}`,
      fileUrl: (token: string, fileId: string) => `${API_BASE}/contracts/public/file?token=${encodeURIComponent(token)}&fileId=${encodeURIComponent(fileId)}`,
    },
  },
  guestAccess: {
    /** Time-limited logins granted to clients/consultants, in place of standing passwords. */
    list: (projectId?: number) => request<{
      id: number; name: string; email: string; tier: string; projectId: number; createdAt: string;
      expiresAt: string; createdBy: string; revokedAt: string; lastUsedAt: string; expired: boolean; hasFullAccount: boolean;
    }[]>(`/guest-access${projectId ? `?projectId=${projectId}` : ''}`),
    create: (body: { name: string; email: string; tier: 'client' | 'consultant'; projectId: number; days?: number }) =>
      request<{ id: number; link: string; expiresAt: string; emailSent: boolean; emailError?: string }>('/guest-access', { method: 'POST', body: JSON.stringify(body) }),
    revoke: (id: number) => request(`/guest-access/${id}/revoke`, { method: 'POST' }),
    promote: (id: number) => request<{ sent: boolean; to?: string }>(`/guest-access/${id}/promote`, { method: 'POST' }),
    /** The guest's own step, off the token in their emailed link -- no account needed until this resolves. */
    resolve: (token: string) => request<{ token: string; expiresIn: number; user: unknown }>('/guest-access/resolve', { method: 'POST', body: JSON.stringify({ token }) }),
  },
  scheduling: {
    /** Whose calendars show up when checking availability -- the office's own configured list. */
    calendars: () => request<{ name: string; email: string }[]>('/scheduling/calendars'),
    setCalendars: (calendars: { name: string; email: string }[]) =>
      request<{ name: string; email: string }[]>('/scheduling/calendars', { method: 'POST', body: JSON.stringify(calendars) }),
    /** Busy blocks for the configured calendars (or an explicit list) between two ISO timestamps. */
    availability: (from: string, to: string, emails?: string[]) =>
      request<{ email: string; busy: { start: string; end: string }[] | null; error?: string }[]>(
        `/scheduling/availability?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${emails?.length ? `&emails=${encodeURIComponent(emails.join(','))}` : ''}`,
      ),
    /** Create or update the real calendar event a booking represents. */
    createEvent: (payload: {
      eventId?: string; summary: string; description?: string; start: string; end: string;
      location?: string; attendees?: (string | { email: string; optional?: boolean; name?: string })[]; video?: boolean;
    }) => request<{ id: string; htmlLink: string; meetLink?: string }>('/scheduling/events', { method: 'POST', body: JSON.stringify(payload) }),
    /** Who a site visit invite goes to by default, each required or optional. */
    siteVisitTeam: () => request<import('./data/siteVisitInvite').Guest[]>('/scheduling/site-visit-team'),
    setSiteVisitTeam: (team: import('./data/siteVisitInvite').Guest[]) =>
      request<import('./data/siteVisitInvite').Guest[]>('/scheduling/site-visit-team', { method: 'POST', body: JSON.stringify(team) }),
  },
  /** Construction -> Progress Photos: a project's photos by track and category (files live in its File Room). */
  progressPhotos: {
    categories: () => request<import('./data/progressPhotos').PhotoCategories>('/progress-photos/categories'),
    list: (projectId: number) => request<{ photos: import('./data/progressPhotos').ProgressPhoto[]; unsorted: import('./data/progressPhotos').UnsortedPhoto[]; notes: import('./data/progressPhotos').ProgressNote[]; progress: import('./data/progressPhotos').ProgressSummary }>(`/progress-photos?projectId=${projectId}`),
    addNote: (d: Record<string, unknown>) => request<import('./data/progressPhotos').ProgressNote>('/progress-photos/notes', { method: 'POST', body: JSON.stringify(d) }),
    updateNote: (id: string, d: Record<string, unknown>) => request<import('./data/progressPhotos').ProgressNote>(`/progress-photos/notes/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(d) }),
    removeNote: (id: string) => request(`/progress-photos/notes/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    upload: (projectId: number, files: File[], meta: Record<string, unknown>, dates: string[], onBytes?: (sent: number) => void) => {
      const form = new FormData();
      form.append('projectId', String(projectId));
      form.append('meta', JSON.stringify(meta));
      form.append('dates', JSON.stringify(dates));
      files.forEach((f) => form.append('files', f, f.name));
      // Dec 4: progress while several photos go up.
      if (onBytes) { clearReadCache(); return sendFormWithProgress<{ uploaded: number }>('/progress-photos/upload', form, onBytes).finally(clearReadCache); }
      return requestForm<{ uploaded: number }>('/progress-photos/upload', form);
    },
    classify: (fileIds: string[], meta: Record<string, unknown>) => request<{ sorted: number }>('/progress-photos/classify', { method: 'POST', body: JSON.stringify({ fileIds, meta }) }),
    update: (id: string, d: Record<string, unknown>) => request<import('./data/progressPhotos').ProgressPhoto>(`/progress-photos/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(d) }),
    remove: (id: string) => request(`/progress-photos/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    /** The photo itself (thumb: Drive's small version; download: as a file). */
    url: (id: string, opts: { thumb?: boolean; download?: boolean; size?: number } = {}) => `${API_BASE}/file-room/files/${encodeURIComponent(id)}/content${opts.thumb ? `?thumb=1${opts.size ? `&size=${opts.size}` : ''}` : opts.download ? '?download=1' : ''}`,
  },
  fileRoom: {
    /** Nov 20 drawing sets: where a drawing stands, its history, publishing, approving, the city flag, who uploads base drawings. */
    drawing: (id: string) => request<import('./components/markup/DrawingSetPanel').DrawingState>(`/file-room/files/${encodeURIComponent(id)}/drawing`, { cache: 'no-store' } as any),
    drawingLog: (id: string) => request<import('./components/markup/DrawingSetPanel').LogRevision[]>(`/file-room/files/${encodeURIComponent(id)}/log`, { cache: 'no-store' } as any),
    setDrawingDate: (id: string, date: string | null) => request<unknown>(`/file-room/files/${encodeURIComponent(id)}/drawing-date`, { method: 'PUT', body: JSON.stringify({ date }) }),
    setPendingSets: (id: string, ids: string[]) => request<unknown>(`/file-room/files/${encodeURIComponent(id)}/pending-sets`, { method: 'PUT', body: JSON.stringify({ ids }) }),
    drawingOpened: (id: string) => request<{ logged: boolean; tab?: string }>(`/file-room/files/${encodeURIComponent(id)}/opened`, { method: 'POST' }),
    drawingHistory: (id: string) => request<import('./components/markup/DrawingSetPanel').DrawingEvent[]>(`/file-room/files/${encodeURIComponent(id)}/history`, { cache: 'no-store' } as any),
    publishLayers: (id: string, layers: string[]) => request<{ id: string; rev: string; markups: number }>(`/file-room/files/${encodeURIComponent(id)}/publish`, { method: 'POST', body: JSON.stringify({ layers }) }),
    approveDrawing: (id: string, on: boolean) => request<unknown>(`/file-room/files/${encodeURIComponent(id)}/approve`, { method: 'POST', body: JSON.stringify({ on }) }),
    setCity: (id: string, body: { notCityApproved: boolean; cityNote?: string | null }) => request<unknown>(`/file-room/files/${encodeURIComponent(id)}/city`, { method: 'PUT', body: JSON.stringify(body) }),
    baseUploaders: () => request<string[]>('/file-room/drawing-sets/uploaders', { cache: 'no-store' } as any),
    setBaseUploaders: (ids: string[]) => request<string[]>('/file-room/drawing-sets/uploaders', { method: 'PUT', body: JSON.stringify({ ids }) }),
    numberDrawings: (apply: boolean) => request<{ count: number; rows?: { id: string; name: string; rev: string }[]; applied?: boolean }>(`/file-room/drawing-sets/number${apply ? '?apply=1' : ''}`, { method: 'POST' }),
    /** Nov 17: tag files Internal / Client / External. */
    /** Nov 27: any combination of internal / client / external. */
    setAccess: (ids: string[], access: ('internal' | 'client' | 'external')[]) => request<{ updated: number; access: string }>('/file-room/files/access', { method: 'PUT', body: JSON.stringify({ ids, access }) }),
    /** Dec 10: every active account -- can it see this file, and what's in the way if not (staff). */
    whoCanSee: (id: string) => request<WhoCanSeeRow[]>(`/file-room/files/${encodeURIComponent(id)}/who-can-see`, { cache: 'no-store' } as any),
    /** Nov 17 (admin): untagged build-set files clients would stop seeing -- preview, then apply (tags them Client). */
    buildSetPlan: () => request<{ applied: boolean; untagged: number; toClient: number; projects: { projectId: number; project: string; files: number }[] }>('/file-room/access/build-set-plan', { cache: 'no-store' } as any),
    applyBuildSetPlan: () => request<{ applied: boolean; untagged: number; toClient: number; projects: { projectId: number; project: string; files: number }[] }>('/file-room/access/build-set-plan/apply', { method: 'POST', body: JSON.stringify({ confirm: true }) }),
    list: (projectId?: number) => request(`/file-room${projectId ? `?projectId=${projectId}` : ''}`),
    /** The tree without the files: projects, folders, file counts per folder (counts[projectId][path joined by '>']) and totals. */
    /** Restricted folders (Nov 13): which folders of a project are kept to some people; set who may open one. */
    folderAccess: (projectId: number) => request<{ path: string[]; pathKey: string; audience: string; people?: { type: 'user' | 'role' | 'company'; id: string; name: string }[] | null }[]>(`/file-room/folder-access?projectId=${projectId}`, { cache: 'no-store' } as any),
    setFolderAccess: (d: { projectId: number; path: string[]; audience: string; people?: unknown[] }) => request<unknown>('/file-room/folder-access', { method: 'PUT', body: JSON.stringify(d) }),
    /** Which top-level folders are the project's build set (Oct 30 sync). */
    setBuildSet: (projectId: number, folders: string[]) => request<{ projectId: number; buildSet: string[] }>(`/file-room/projects/${projectId}/build-set`, { method: 'PUT', body: JSON.stringify({ folders }) }),
    tree: () => request<{
      projects: { id: number; name: string; syncedAt?: string | null; buildSet?: string[] }[]; categories: string[]; folders: any[];
      counts: Record<string, Record<string, number>>; totals: { total: number; recent: number; bytes: number };
    }>('/file-room/tree'),
    /** One page of files: a folder's (projectId + path) or every file's; q, latest, dir. */
    filesPage: (o: { projectId?: number; path?: string[]; q?: string; latest?: boolean; dir?: string; sort?: 'name' | 'date'; page?: number; size?: number; tab?: string }) => {
      const params = new URLSearchParams();
      if (o.projectId) params.set('projectId', String(o.projectId));
      if (o.path) params.set('path', o.path.join('>'));
      if (o.q) params.set('q', o.q);
      if (o.latest) params.set('latest', '1');
      if (o.dir) params.set('dir', o.dir);
      if (o.sort === 'date') params.set('sort', 'date');
      if (o.tab && o.tab !== 'all') params.set('tab', o.tab);
      params.set('page', String(o.page || 1));
      params.set('size', String(o.size || 50));
      return request<{ rows: import('./data/fileRoom').FileRoomFile[]; total: number; page: number; size: number; pages: number; tab?: string | null; tabs?: import('./data/drawingTabs').DrawingTab[]; tabCounts?: Partial<Record<import('./data/drawingTabs').DrawingTab, number>> }>(`/file-room/files/page?${params}`);
    },
    /** One file and all its revisions (fresh: it's the file being looked at). */
    meta: (id: string) => request<{ file: import('./data/fileRoom').FileRoomFile; versions: import('./data/fileRoom').FileRoomFile[] }>(`/file-room/files/${encodeURIComponent(id)}/meta`, { cache: 'no-store' }),
    upload: (projectId: number, path: string[], files: File[] | FileList) => {
      const form = new FormData();
      form.append('projectId', String(projectId));
      form.append('path', JSON.stringify(path));
      Array.from(files).forEach((f) => form.append('files', f, f.name));
      return requestForm('/file-room/upload', form);
    },
    rename: (id: string, name: string) => request(`/file-room/files/${id}`, { method: 'PUT', body: JSON.stringify({ name }) }),
    setNotes: (id: string, notes: string) => request(`/file-room/files/${id}`, { method: 'PUT', body: JSON.stringify({ notes }) }),
    markLatest: (id: string) => request(`/file-room/files/${id}/latest`, { method: 'PUT' }),
    remove: (id: string) => request(`/file-room/files/${id}`, { method: 'DELETE' }),
    createFolder: (projectId: number, path: string[], name: string) =>
      request('/file-room/folders', { method: 'POST', body: JSON.stringify({ projectId, path, name }) }),
    removeFolder: (id: string) => request(`/file-room/folders/${id}`, { method: 'DELETE' }),
    /** Files emailed from the File Room -- for a project or one file. */
    shares: (q: { projectId?: number; fileId?: string }) =>
      request<FileShare[]>(`/file-room/shares?${new URLSearchParams(Object.entries(q).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)]))}`),
    shareMany: (ids: string[]) => request<{ id: string; name: string; url: string }[]>('/file-room/files/share', { method: 'POST', body: JSON.stringify({ ids }) }),
    emailMany: (ids: string[], to: string, note: string) => request<{ sent: boolean; to: string; count: number }>('/file-room/files/email', { method: 'POST', body: JSON.stringify({ ids, to, note }) }),
    moveMany: (ids: string[], folderPath: string[]) => request<{ moved: number }>('/file-room/files/move', { method: 'PUT', body: JSON.stringify({ ids, folderPath }) }),
    move: (id: string, folderPath: string[]) => request(`/file-room/files/${id}/move`, { method: 'PUT', body: JSON.stringify({ folderPath }) }),
    applyTemplate: (projectId: number) => request<{ created: number; template: number }>(`/file-room/template?projectId=${projectId}`, { method: 'POST' }),
    /** Existing projects (Batch 6, administrators): which standard folders each lacks, then lay them out. */
    templatePreview: () => request<{ template: string[]; projects: { projectId: number; name: string; missing: string[] }[]; folders: number }>('/file-room/template/preview', { cache: 'no-store' } as any),
    templateApplyAll: (projectIds?: number[]) => request<{ projects: number; created: number; failed: { projectId: number; error?: string }[] }>('/file-room/template/apply-all', { method: 'POST', body: JSON.stringify({ projectIds }) }),
    /** A file the browser can show: Office and Google documents arrive as PDF. */
    previewUrl: (id: string) => `${API_BASE}/file-room/files/${encodeURIComponent(id)}/preview`,
    share: (id: string) => request<{ url: string; name: string }>(`/file-room/files/${id}/share`, { method: 'POST' }),
    email: (id: string, to: string, note: string) =>
      request<{ sent: boolean; to: string }>(`/file-room/files/${id}/email`, { method: 'POST', body: JSON.stringify({ to, note }) }),
    sync: (projectId: number) =>
      request<{ added: number; updated: number; removed: number; folders: number; syncedAt?: string }>(`/file-room/sync?projectId=${projectId}`, { method: 'POST' }),
    /** The PDF itself, for the markup viewer. */
    bytes: (id: string) => requestBytes(`/file-room/files/${encodeURIComponent(id)}/content`),
    /** A photo for marking up (Nov 10): Drive's JPEG at up to 2400 px instead of the 12-48 MP original, which froze phones. */
    photoBytes: (id: string) => requestBytes(`/file-room/files/${encodeURIComponent(id)}/content?thumb=1&size=2400`),
    markups: (id: string) => request<Markup[]>(`/file-room/files/${encodeURIComponent(id)}/markups`),
    addMarkup: (id: string, m: Pick<Markup, 'kind' | 'page' | 'data' | 'private'> & { layer?: string | null; linkType?: string; linkId?: string }) => request<Markup>(`/file-room/files/${encodeURIComponent(id)}/markups`, { method: 'POST', body: JSON.stringify(m) }),
    editMarkup: (mid: string, patch: Partial<Pick<Markup, 'data' | 'private' | 'layer' | 'linkType' | 'linkId'>>) => request<Markup>(`/file-room/markups/${encodeURIComponent(mid)}`, { method: 'PUT', body: JSON.stringify(patch) }),
    removeMarkup: (mid: string) => request(`/file-room/markups/${encodeURIComponent(mid)}`, { method: 'DELETE' }),
    /** Rename a layer on a drawing (from: its name, or null for someone's own unnamed layer). */
    /** The shared drawing-symbol library (admins add, rename, delete). */
    symbols: () => request<{ id: string; name: string; image: string }[]>('/file-room/symbols'),
    /** Nov 20: the starter symbol set -- what would be added, then add it (admins). */
    starterSymbols: () => request<{ total: number; already: number; toAdd: { group: string; name: string; image: string }[] }>('/file-room/symbols/starter', { cache: 'no-store' } as any),
    addStarterSymbols: () => request<{ added: number }>('/file-room/symbols/starter', { method: 'POST' }),
    addSymbol: (name: string, image: string) => request<{ id: string; name: string; image: string }>('/file-room/symbols', { method: 'POST', body: JSON.stringify({ name, image }) }),
    renameSymbol: (id: string, name: string) => request<{ id: string; name: string; image: string }>(`/file-room/symbols/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ name }) }),
    removeSymbol: (id: string) => request(`/file-room/symbols/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    /** A drawing's sheet names by page ("1": "A100"); saving merges page by page unless `replace`. */
    sheets: (id: string) => request<Record<string, string>>(`/file-room/files/${encodeURIComponent(id)}/sheets`, { cache: 'no-store' } as any),
    /** OCR a scanned sheet's title block (a PNG data URL of the corner) through Google Drive (Nov 3 sync). */
    titleOcr: (image: string) => request<{ text: string }>('/file-room/title-ocr', { method: 'POST', body: JSON.stringify({ image }) }),
    setSheets: (id: string, names: Record<string, string>, replace = false) => request<Record<string, string>>(`/file-room/files/${encodeURIComponent(id)}/sheets`, { method: 'PUT', body: JSON.stringify({ names, replace }) }),
    /** Who sees each layer on a drawing (only restricted ones), and changing one (Oct 30 sync). */
    /** Nov 22: a review layer's state, and "Modify" (copy) by i-1 / i-2. */
    layerState: (id: string, layerKey: string, state: string, audience?: 'internal' | 'everyone') => request<{ layerKey: string; state: string; audience: 'everyone' | 'internal' | 'people'; people?: { type: 'user' | 'company'; id: string; name: string }[] }>(`/file-room/files/${encodeURIComponent(id)}/layers/state`, { method: 'POST', body: JSON.stringify({ layerKey, state, audience }) }),
    duplicateLayer: (id: string, layerKey: string) => request<{ layer: string; layerKey: string; markups: number }>(`/file-room/files/${encodeURIComponent(id)}/layers/duplicate`, { method: 'POST', body: JSON.stringify({ layerKey }) }),
    layerAccess: (id: string) => request<import('./components/markup/LayerAccess').LayerRule[]>(`/file-room/files/${encodeURIComponent(id)}/layer-access`, { cache: 'no-store' } as any),
    setLayerAccess: (id: string, layerKey: string, r: { audience: string; people: unknown[] }) => request<{ layerKey: string; audience: 'everyone' | 'internal' | 'people'; people?: { type: 'user' | 'company'; id: string; name: string }[] }>(`/file-room/files/${encodeURIComponent(id)}/layer-access`, { method: 'PUT', body: JSON.stringify({ layerKey, ...r }) }),
    renameLayer: (id: string, from: string | null, to: string, authorId?: string | null) => request<{ layer: string; updated: number }>(`/file-room/files/${encodeURIComponent(id)}/layers`, { method: 'PUT', body: JSON.stringify({ from, to, authorId }) }),
    /** Nov 28 deck: add to a markup's trail -- a dated note, or photos / files / a sketch. */
    addMarkupTrail: (mid: string, body: { kind: 'note' | 'photo' | 'file' | 'sketch'; text?: string }, files?: File[] | FileList) => {
      const form = files ? filesForm(files) : new FormData();
      form.append('kind', body.kind);
      if (body.text) form.append('text', body.text);
      return requestForm<Markup>(`/file-room/markups/${encodeURIComponent(mid)}/trail`, form);
    },
    addPinPhotos: (mid: string, files: File[] | FileList) => requestForm<Markup>(`/file-room/markups/${encodeURIComponent(mid)}/photos`, filesForm(files)),
    removePinPhoto: (mid: string, fileId: string) => request<Markup>(`/file-room/markups/${encodeURIComponent(mid)}/photos/${encodeURIComponent(fileId)}`, { method: 'DELETE' }),
    /** The PDF with markups drawn in (just these layers, by key, when given). */
    markedUpPdf: (id: string, layers?: string[]) => requestBytes(`/file-room/files/${encodeURIComponent(id)}/markups/pdf${layers?.length ? `?layers=${encodeURIComponent(layers.join(','))}` : ''}`),
    saveMarkedUpCopy: (id: string, layers?: string[]) => request<{ id: string; name: string }>(`/file-room/files/${encodeURIComponent(id)}/markups/copy`, { method: 'POST', body: JSON.stringify({ layers }) }),
    /** Relative on purpose: works through the vite proxy and same-origin in prod. */
    /** The saved small copy: `thumb` (300 px square) or `preview` (1200 px), WebP; `v` changes when it's remade. */
    smallUrl: (id: string, kind: 'thumb' | 'preview', v: string) => `${API_BASE}/file-room/files/${encodeURIComponent(id)}/small?kind=${kind}&v=${encodeURIComponent(v)}`,
    contentUrl: (id: string, opts?: { thumb?: boolean; download?: boolean }) => {
      const q = [opts?.thumb ? 'thumb=1' : '', opts?.download ? 'download=1' : ''].filter(Boolean).join('&');
      return `${API_BASE}/file-room/files/${encodeURIComponent(id)}/content${q ? `?${q}` : ''}`;
    },
  },
  projectPhases: {
    list: (projectId: number) => request(`/project-phases?projectId=${projectId}`),
    board: (projectId: number) => request(`/project-phases/board?projectId=${projectId}`),
    /** Every project's phases with dates worked out from their tasks, for the Schedule. */
    schedule: () => request<any[]>('/project-phases/schedule'),
    /** Every project's phase progress in one call, for the Design board. */
    overview: () => request('/project-phases/overview'),
    /** Bring one project up to the current programme template. */
    applyTemplate: (projectId: number) =>
      request<{ phasesAdded: number; tasksAdded: number; phasesNotInTemplate: string[] }>(
        `/project-phases/apply-template?projectId=${projectId}`, { method: 'POST' }),
    create: (data: unknown) => request('/project-phases', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) => request(`/project-phases/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id: string) => request(`/project-phases/${id}`, { method: 'DELETE' }),
    /** Structures on the lot (Batch 6): adding one copies the programme's phases for it. */
    addStructure: (projectId: number, name: string, mainName?: string) => request<{ structures: { key: string; name: string }[]; phasesAdded: number }>('/project-phases/structures', { method: 'POST', body: JSON.stringify({ projectId, name, mainName }) }),
    renameStructure: (projectId: number, key: string, name: string) => request<{ structures: { key: string; name: string }[] }>(`/project-phases/structures/${encodeURIComponent(key)}`, { method: 'PUT', body: JSON.stringify({ projectId, name }) }),
    removeStructure: (projectId: number, key: string) => request<{ structures: { key: string; name: string }[] }>(`/project-phases/structures/${encodeURIComponent(key)}?projectId=${projectId}`, { method: 'DELETE' }),
    /** Give a project a phase (and its template tasks) it doesn't have yet -- e.g. dropping it onto a board column from a different template. */
    adopt: (projectId: number, key: string) =>
      request(`/project-phases/adopt`, { method: 'POST', body: JSON.stringify({ projectId, key }) }),
  },
  programmeTemplate: {
    /** The whole library -- a kitchen remodel and a ground-up build don't share one shape. */
    list: () => request<{ key: string; name: string; phases: unknown[]; projectTypes?: string[]; category?: string }[]>('/project-phases/templates'),
    /** Create (omit key) or replace (pass key) one named template. */
    save: (key: string | undefined, name: string, phases: unknown, projectTypes?: string[], category?: string) =>
      request<{ key: string; name: string; phases: unknown[]; projectTypes?: string[]; category?: string }>('/project-phases/templates', { method: 'PUT', body: JSON.stringify({ key, name, phases, projectTypes, category }) }),
    remove: (key: string) => request(`/project-phases/templates/${encodeURIComponent(key)}`, { method: 'DELETE' }),
  },

  projectSections: {
    list: (projectId: number) => request(`/project-sections?projectId=${projectId}`),
    create: (data: unknown) => request('/project-sections', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) => request(`/project-sections/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id: string) => request(`/project-sections/${id}`, { method: 'DELETE' }),
    /** The same columns on every board (Oct 27 sync): each change applies to every project's board and General. */
    addEverywhere: (name: string) => request<{ added: number }>('/project-sections/everywhere', { method: 'POST', body: JSON.stringify({ name }) }),
    renameEverywhere: (id: string, name: string) => request<{ renamed: number }>(`/project-sections/${id}/everywhere`, { method: 'PUT', body: JSON.stringify({ name }) }),
    orderEverywhere: (names: string[]) => request('/project-sections/order-everywhere', { method: 'PUT', body: JSON.stringify({ names }) }),
    removeEverywhere: (id: string) => request<{ removed: number }>(`/project-sections/${id}/everywhere`, { method: 'DELETE' }),
    matchAll: (projectId: number | null) => request<{ boards: number }>(`/project-sections/match/${projectId ?? 'general'}`, { method: 'POST' }),
  },
  workflows: {
    list: (projectId?: number | 'none') => request(`/workflows${projectId !== undefined ? `?projectId=${projectId}` : ''}`),
    create: (data: unknown) => request('/workflows', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) => request(`/workflows/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id: string) => request(`/workflows/${id}`, { method: 'DELETE' }),
    apply: (templateId: string, projectId: number) => request('/workflows/apply', { method: 'POST', body: JSON.stringify({ templateId, projectId }) }),
  },
  workflowItems: {
    list: (workflowId: string) => request(`/workflow-items?workflowId=${workflowId}`),
    create: (data: unknown) => request('/workflow-items', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) => request(`/workflow-items/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id: string) => request(`/workflow-items/${id}`, { method: 'DELETE' }),
  },
  tickets: {
    list: () => request('/tickets'),
    create: (data: unknown) => request('/tickets', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) => request(`/tickets/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id: string) => request(`/tickets/${id}`, { method: 'DELETE' }),
  },
  /** Nov 17: Help -> Policies (SOPs, SLA, disaster recovery) -- links, staff read, admins edit. */
  helpDocuments: {
    list: () => request<import('./components/HelpPolicies').HelpDoc[]>('/help-documents', { cache: 'no-store' } as any),
    create: (d: unknown) => request('/help-documents', { method: 'POST', body: JSON.stringify(d) }),
    update: (id: string, d: unknown) => request(`/help-documents/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(d) }),
    remove: (id: string) => request(`/help-documents/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
  faqs: {
    list: () => request('/faqs'),
    create: (data: unknown) => request('/faqs', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) => request(`/faqs/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id: string) => request(`/faqs/${id}`, { method: 'DELETE' }),
  },
  consultants: {
    list: () => request('/consultants'),
    create: (data: unknown) => request('/consultants', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) => request(`/consultants/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id: string) => request(`/consultants/${id}`, { method: 'DELETE' }),
  },
  employees: {
    list: () => request('/employees'),
    get: (id: string) => request(`/employees/${encodeURIComponent(id)}`),
    create: (data: unknown) => request('/employees', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) => request(`/employees/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id: string) => request(`/employees/${id}`, { method: 'DELETE' }),
    uploadPhoto: (id: string, file: File) => requestForm(`/employees/${encodeURIComponent(id)}/photo`, filesForm([file])),
    /** Relative, cookie-authenticated -- usable directly as an <img src>. */
    photoUrl: (id: string, version?: string) => `${API_BASE}/employees/${encodeURIComponent(id)}/photo${version ? `?v=${encodeURIComponent(version)}` : ''}`,
  },
  /** Project financials: contract, schedule of values, earned value, invoices and payments. */
  /** The app-wide audit log (admins): who changed what, newest first. */
  /** Who opened a change order or a share we emailed (Oct 27 backlog item 12). */
  tracking: {
    list: (kind: 'co' | 'share', refId: string) => request<{ kind: string; refId: string; recipient?: string | null; createdAt: string; firstOpenedAt?: string | null; lastOpenedAt?: string | null; opens?: number | null }[]>(`/tracking/${kind}/${encodeURIComponent(refId)}`),
  },
  audit: {
    list: (q: Record<string, string> = {}) => request<AuditRow[]>(`/audit?${new URLSearchParams(q).toString()}`),
    /** One page of the audit log, with the total and every record type to filter by. */
    page: (q: Record<string, string> = {}) => request<{ rows: AuditRow[]; total: number; page: number; size: number; pages: number; types: string[]; capped: boolean }>(`/audit/page?${new URLSearchParams(q).toString()}`),
    /** One project's trail (internal staff; no finance entries). */
    project: (projectId: number) => request<AuditRow[]>(`/audit-project/${projectId}`),
  },
  finance: {
    funding: (projectId: number) => request<FundingView>(`/finance/projects/${projectId}/funding`),
    saveFunding: (projectId: number, d: { id?: string; kind: string; name: string; approvedAmount: number; notes?: string }) => request<FundingView>(`/finance/projects/${projectId}/funding`, { method: 'POST', body: JSON.stringify(d) }),
    removeFunding: (id: string) => request<FundingView>(`/finance/funding/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    assignFunding: (projectId: number, d: { invoiceId?: string; changeOrderId?: string; fundingSourceId: string | null }) => request<FundingView>(`/finance/projects/${projectId}/funding/assign`, { method: 'POST', body: JSON.stringify(d) }),
    subBills: (projectId: number) => request<{ invoices: SubBill[]; canApprove: boolean; canMigrate: boolean }>(`/finance/projects/${projectId}/sub-bills`),
    subBillApprove: (id: string, comment?: string) => request<SubBill>(`/finance/sub-bills/${encodeURIComponent(id)}/approve`, { method: 'POST', body: JSON.stringify({ comment }) }),
    subBillReturn: (id: string, d: SubBillReturn) => request<SubBill>(`/finance/sub-bills/${encodeURIComponent(id)}/return`, { method: 'POST', body: JSON.stringify(d) }),
    subBillPay: (id: string, d: SubBillPayment) => requestForm<SubBill>(`/finance/sub-bills/${encodeURIComponent(id)}/payment`, payForm(d)),
    subBillLink: (id: string) => request<{ link: string; sentTo: string | null }>(`/finance/sub-bills/${encodeURIComponent(id)}/link`, { method: 'POST' }),
    subBillPdf: (id: string) => requestBytes(`/finance/sub-bills/${encodeURIComponent(id)}/pdf`),
    subBillProof: (id: string) => requestBytes(`/finance/sub-bills/${encodeURIComponent(id)}/proof`),
    setApprover: (commitmentId: string, d: { name: string; email: string }) => request<{ approverName: string | null; approverEmail: string | null }>(`/finance/commitments/${encodeURIComponent(commitmentId)}/approver`, { method: 'POST', body: JSON.stringify(d) }),
    subBillMigrationList: (projectId: number) => request<{ commitmentId: string; number: string; vendorName: string; toMove: number; undoable: number }[]>(`/finance/projects/${projectId}/sub-bills-migration`),
    subBillMigrationPreview: (commitmentId: string) => request<SubBillMigration>(`/finance/commitments/${encodeURIComponent(commitmentId)}/sub-bills-migration`),
    subBillMigrationApply: (commitmentId: string) => request<{ made: number; preview: SubBillMigration }>(`/finance/commitments/${encodeURIComponent(commitmentId)}/sub-bills-migration`, { method: 'POST' }),
    subBillMigrationUndo: (commitmentId: string, dryRun = false) => request<any>(`/finance/commitments/${encodeURIComponent(commitmentId)}/sub-bills-migration/undo${dryRun ? '?dryRun=1' : ''}`, { method: 'POST' }),
    subInvoices: (projectId: number) => request<{ invoices: SubInvoice[]; retention: PortalRetention[] }>(`/finance/projects/${projectId}/sub-invoices`),
    markRelease: (id: string, d: { kind: ReleaseKind; amount?: number | null; throughDate?: string | null }) => request(`/finance/lien-releases/${encodeURIComponent(id)}`, { method: 'POST', body: JSON.stringify(d) }),
    releaseFile: (id: string) => requestBytes(`/finance/lien-releases/${encodeURIComponent(id)}/file`),
    setSubInvoiceRetention: (id: string, pct: number) => request(`/finance/sub-invoices/${encodeURIComponent(id)}/retention`, { method: 'POST', body: JSON.stringify({ pct }) }),
    releaseRetention: (commitmentId: string, d: { paidDate?: string; paymentRef?: string }) => request(`/finance/commitments/${encodeURIComponent(commitmentId)}/release-retention`, { method: 'POST', body: JSON.stringify(d) }),
    access: () => request('/finance/access'),
    brand: () => request('/finance/brand'),
    overview: (projectId: number) => request(`/finance/projects/${projectId}`),
    /** Estimates: the prime contract built like the team's sheet (financial tab). */
    estimates: (projectId: number) => request<any>(`/finance/projects/${projectId}/estimates`),
    createEstimate: (projectId: number, d: { title?: string; fromId?: string } = {}) => request<any>(`/finance/projects/${projectId}/estimates`, { method: 'POST', body: JSON.stringify(d) }),
    estimate: (projectId: number, id: string) => request<any>(`/finance/projects/${projectId}/estimates/${encodeURIComponent(id)}`),
    saveEstimate: (projectId: number, id: string, d: unknown) => request<any>(`/finance/projects/${projectId}/estimates/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(d) }),
    saveEstimateSheet: (projectId: number, id: string, d: unknown) => request<any>(`/finance/projects/${projectId}/estimates/${encodeURIComponent(id)}/sheet`, { method: 'PUT', body: JSON.stringify(d) }),
    strategyMap: () => request<{ total: number; estimates: number; groups: { from: string; to: string | null; count: number; samples: string[] }[] }>('/finance/estimate-strategy-map', { cache: 'no-store' } as any),
    applyStrategyMap: () => request<{ applied: boolean; changed?: number }>('/finance/estimate-strategy-map', { method: 'POST', body: JSON.stringify({ confirm: true }) }),
    estimateSent: (projectId: number, id: string) => request<any>(`/finance/projects/${projectId}/estimates/${encodeURIComponent(id)}/sent`, { method: 'POST' }),
    /** K8: the client's copy as a PDF, or the internal workbook, as a blob. */
    estimateFile: async (projectId: number, id: string, kind: 'pdf' | 'xlsx'): Promise<Blob> => {
      const token = session.get();
      const res = await fetch(`${API_BASE}/finance/projects/${projectId}/estimates/${encodeURIComponent(id)}/${kind}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!res.ok) { const body = await res.json().catch(() => null); throw new Error((body && body.message) || `Could not make the file (${res.status})`); }
      return res.blob();
    },
    /** K10: sub bid packages. */
    bidPackages: (projectId: number, estimateId: string) => request<any[]>(`/finance/projects/${projectId}/estimates/${encodeURIComponent(estimateId)}/bid-packages`, { cache: 'no-store' } as any),
    createBidPackage: (projectId: number, estimateId: string, d: { title?: string; scopeIds: string[]; dueDate?: string; notes?: string }) => request<any>(`/finance/projects/${projectId}/estimates/${encodeURIComponent(estimateId)}/bid-packages`, { method: 'POST', body: JSON.stringify(d) }),
    inviteBid: (projectId: number, packageId: string, contractorIds: string[]) => request<{ invited: { contractorId: string; vendorName: string; link: string; emailed: boolean }[] }>(`/finance/projects/${projectId}/bid-packages/${encodeURIComponent(packageId)}/invite`, { method: 'POST', body: JSON.stringify({ contractorIds }) }),
    useBid: (projectId: number, packageId: string, inviteId: string) => request<{ rev: number; changed: number; vendorName: string }>(`/finance/projects/${projectId}/bid-packages/${encodeURIComponent(packageId)}/use/${encodeURIComponent(inviteId)}`, { method: 'POST' }),
    /** Nov 19: bid packages across projects; edit one; suggested subs by CSI; answer a sub's question. */
    bidPackagesAll: () => request<any[]>('/finance/bid-packages', { cache: 'no-store' } as any),
    updateBidPackage: (projectId: number, packageId: string, d: Record<string, unknown>) => request<any>(`/finance/projects/${projectId}/bid-packages/${encodeURIComponent(packageId)}`, { method: 'PUT', body: JSON.stringify(d) }),
    suggestBidSubs: (projectId: number, packageId: string) => request<{ contractorId: string; companyName: string; matches: string[]; trades?: string[]; prequalBlock: string | null; turnedDown: boolean }[]>(`/finance/projects/${projectId}/bid-packages/${encodeURIComponent(packageId)}/suggest`),
    answerBidQuestion: (projectId: number, packageId: string, inviteId: string, questionId: string, answer: string) => request<{ answered: boolean; emailed: boolean }>(`/finance/projects/${projectId}/bid-packages/${encodeURIComponent(packageId)}/invites/${encodeURIComponent(inviteId)}/questions/${encodeURIComponent(questionId)}/answer`, { method: 'POST', body: JSON.stringify({ answer }) }),
    subBillPublic: {
      get: (token: string) => request<SubBill>(`/sub-invoice-link?token=${encodeURIComponent(token)}`),
      approve: (token: string, comment?: string) => request<SubBill>(`/sub-invoice-link/approve?token=${encodeURIComponent(token)}`, { method: 'POST', body: JSON.stringify({ comment }) }),
      giveBack: (token: string, d: SubBillReturn) => request<SubBill>(`/sub-invoice-link/return?token=${encodeURIComponent(token)}`, { method: 'POST', body: JSON.stringify(d) }),
      pay: (token: string, d: SubBillPayment) => requestForm<SubBill>(`/sub-invoice-link/payment?token=${encodeURIComponent(token)}`, payForm(d)),
      pdfUrl: (token: string) => `${API_BASE}/sub-invoice-link/pdf?token=${encodeURIComponent(token)}`,
      proofUrl: (token: string) => `${API_BASE}/sub-invoice-link/proof?token=${encodeURIComponent(token)}`,
    },
    bidPublic: {
      get: (token: string) => request<any>(`/bid-public?token=${encodeURIComponent(token)}`),
      ask: (token: string, text: string) => request<{ asked: boolean }>('/bid-public/question', { method: 'POST', body: JSON.stringify({ token, text }) }),
      attend: (token: string, attending: boolean) => request<{ attending: boolean }>('/bid-public/attend', { method: 'POST', body: JSON.stringify({ token, attending }) }),
      submit: (token: string, d: { decline?: boolean; total?: string | number | null; lineAmounts?: Record<string, string>; notes?: string }) => request<{ status: string }>('/bid-public', { method: 'POST', body: JSON.stringify({ token, ...d }) }),
    },
    estimateSetup: (projectId: number, id: string) => request<any>(`/finance/projects/${projectId}/estimates/${encodeURIComponent(id)}/setup`, { cache: 'no-store' } as any),
    runEstimateSetup: (projectId: number, id: string, steps: string[]) => request<any>(`/finance/projects/${projectId}/estimates/${encodeURIComponent(id)}/setup`, { method: 'POST', body: JSON.stringify({ steps }) }),
    markEstimateAccepted: (projectId: number, id: string, signer: string) => request<any>(`/finance/projects/${projectId}/estimates/${encodeURIComponent(id)}/accepted`, { method: 'POST', body: JSON.stringify({ signer }) }),
    /** Nov 19: valid for Financials -> Precon (several can be), and an estimate's subcontracted lines by sub. */
    estimatesRollup: (projectId: number, ids: string[]) => request<any>(`/finance/projects/${projectId}/estimates-rollup?ids=${ids.map(encodeURIComponent).join(',')}`),
    estimatesCompare: (projectId: number, ids: string[]) => request<any>(`/finance/projects/${projectId}/estimates-compare?ids=${ids.map(encodeURIComponent).join(',')}`),
    /** Nov 23 (Edward p30): the building an estimate prices and who pays for it (all revisions of its number). */
    estimateTags: (projectId: number, id: string, d: { structureKey?: string | null; fundingSourceId?: string | null }) => request<{ number: string; structureKey: string | null; fundingSourceId: string | null }>(`/finance/projects/${projectId}/estimates/${encodeURIComponent(id)}/tags`, { method: 'PUT', body: JSON.stringify(d) }),
    estimateValid: (projectId: number, id: string, valid: boolean) => request<{ id: string; valid: boolean }>(`/finance/projects/${projectId}/estimates/${encodeURIComponent(id)}/valid`, { method: 'PUT', body: JSON.stringify({ valid }) }),
    estimateSubLines: (projectId: number, id: string) => request<{ contractorId: string | null; sub: string; scopes: string[]; lines: number; cost: number | null }[]>(`/finance/projects/${projectId}/estimates/${encodeURIComponent(id)}/sub-lines`),
    sendEstimate: (projectId: number, id: string, d: { to?: string; cc?: string; note?: string }) => request<{ sent: boolean; to: string }>(`/finance/projects/${projectId}/estimates/${encodeURIComponent(id)}/send`, { method: 'POST', body: JSON.stringify(d) }),
    estimatePublic: {
      get: (token: string) => request<any>(`/estimate-public?token=${encodeURIComponent(token)}`),
      /** A client's estimates to review here (Nov 13). */
      mine: () => request<{ id: string; projectId: number; projectName: string; number: string; rev: number; title: string | null; status: string; sentAt: string | null; acceptedAt: string | null; link: string }[]>('/estimate-public/mine', { cache: 'no-store' } as any),
      sign: (token: string, d: { name: string; email?: string; image: string; agree: boolean }) => request<{ accepted: boolean; acceptedAt: string }>('/estimate-public/sign', { method: 'POST', body: JSON.stringify({ token, ...d }) }),
      pdfUrl: (token: string) => `${API_BASE}/estimate-public/pdf?token=${encodeURIComponent(token)}`,
    },
    compareEstimates: (projectId: number, id: string, other: string) => request<any>(`/finance/projects/${projectId}/estimates/${encodeURIComponent(id)}/compare/${encodeURIComponent(other)}`, { cache: 'no-store' } as any),
    reviseEstimate: (projectId: number, id: string) => request<any>(`/finance/projects/${projectId}/estimates/${encodeURIComponent(id)}/revise`, { method: 'POST' }),
    copyEstimateScopes: (projectId: number, id: string, d: { version: number; fromId: string; scopeIds: string[] }) => request<any>(`/finance/projects/${projectId}/estimates/${encodeURIComponent(id)}/copy-scopes`, { method: 'POST', body: JSON.stringify(d) }),
    /** Every estimate you can see, across projects -- to start from one. */
    estimatesAll: () => request<any>('/finance/estimates-all'),
    estimateSource: (id: string) => request<any>(`/finance/estimate-source/${encodeURIComponent(id)}`),
    /** Standard statements for scope notes (all, or one CSI code's plus the general ones). */
    estimateStatements: (csiCodeId?: string | null) => request<any>(`/finance/estimate-statements${csiCodeId === undefined ? '' : `?csiCodeId=${encodeURIComponent(csiCodeId || '')}`}`),
    estimateStatementSuggestions: (csiCodeId: string, kind: string) => request<any>(`/finance/estimate-statements/suggestions?csiCodeId=${encodeURIComponent(csiCodeId)}&kind=${encodeURIComponent(kind)}`),
    createEstimateStatement: (d: { kind: string; text: string; csiCodeId?: string | null }) => request<any>('/finance/estimate-statements', { method: 'POST', body: JSON.stringify(d) }),
    saveEstimateStatement: (id: string, d: unknown) => request<any>(`/finance/estimate-statements/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(d) }),
    deleteEstimateStatement: (id: string) => request<any>(`/finance/estimate-statements/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    estimateTemplates: () => request<any>('/finance/estimate-templates'),
    createEstimateTemplate: (d: { title: string; fromId?: string }) => request<any>('/finance/estimate-templates', { method: 'POST', body: JSON.stringify(d) }),
    estimateTemplate: (id: string) => request<any>(`/finance/estimate-templates/${encodeURIComponent(id)}`),
    saveEstimateTemplate: (id: string, d: unknown) => request<any>(`/finance/estimate-templates/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(d) }),
    saveEstimateTemplateSheet: (id: string, d: unknown) => request<any>(`/finance/estimate-templates/${encodeURIComponent(id)}/sheet`, { method: 'PUT', body: JSON.stringify(d) }),
    deleteEstimateTemplate: (id: string) => request<any>(`/finance/estimate-templates/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    deleteEstimate: (projectId: number, id: string) => request<any>(`/finance/projects/${projectId}/estimates/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    saveSettings: (projectId: number, d: unknown) => request(`/finance/projects/${projectId}`, { method: 'PUT', body: JSON.stringify(d) }),
    addMilestone: (projectId: number, d: unknown) => request(`/finance/projects/${projectId}/milestones`, { method: 'POST', body: JSON.stringify(d) }),
    activity: (projectId: number) => request(`/finance/projects/${projectId}/activity`),
    invoices: (projectId: number) => request(`/finance/projects/${projectId}/invoices`),
    createInvoice: (projectId: number, d: unknown) => request(`/finance/projects/${projectId}/invoices`, { method: 'POST', body: JSON.stringify(d) }),
    /** Nov 17: a draft for pre-construction / design fees from an estimate, outside the contract value. */
    createPreconInvoice: (projectId: number, d: { estimateLabel?: string; lines: { description: string; amount: number }[] }) => request<{ id: string }>(`/finance/projects/${projectId}/invoices/precon`, { method: 'POST', body: JSON.stringify(d) }),
    payments: (projectId: number) => request(`/finance/projects/${projectId}/payments`),
    updateItem: (kind: string, id: string, d: unknown) => request(`/finance/items/${kind}/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(d) }),
    reportProgress: (kind: string, id: string, d: unknown) => request(`/finance/items/${kind}/${encodeURIComponent(id)}/progress`, { method: 'POST', body: JSON.stringify(d) }),
    approveProgress: (kind: string, id: string, d: unknown) => request(`/finance/items/${kind}/${encodeURIComponent(id)}/progress/approve`, { method: 'POST', body: JSON.stringify(d) }),
    progressHistory: (kind: string, id: string) => request(`/finance/items/${kind}/${encodeURIComponent(id)}/progress`),
    itemInvoices: (kind: string, id: string) => request(`/finance/items/${kind}/${encodeURIComponent(id)}/invoices`),
    invoice: (id: string) => request(`/finance/invoices/${id}`),
    updateInvoice: (id: string, d: unknown) => request(`/finance/invoices/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
    deleteInvoice: (id: string) => request(`/finance/invoices/${id}`, { method: 'DELETE' }),
    issueInvoice: (id: string, version: number) => request(`/finance/invoices/${id}/issue`, { method: 'POST', body: JSON.stringify({ version }) }),
    voidInvoice: (id: string, d: unknown) => request(`/finance/invoices/${id}/void`, { method: 'POST', body: JSON.stringify(d) }),
    recordPayment: (invoiceId: string, d: unknown) => request(`/finance/invoices/${invoiceId}/payments`, { method: 'POST', body: JSON.stringify(d) }),
    voidPayment: (id: string, d: unknown) => request(`/finance/payments/${id}/void`, { method: 'POST', body: JSON.stringify(d) }),
    uploadAttachments: (id: string, files: File[]) => requestForm(`/finance-invoices/${id}/attachments`, filesForm(files)),
    addLink: (id: string, name: string, url: string) => request(`/finance-invoices/${id}/attachments/link`, { method: 'POST', body: JSON.stringify({ name, url }) }),
    removeAttachment: (id: string, attId: string) => request(`/finance-invoices/${id}/attachments/${attId}`, { method: 'DELETE' }),
    // --- phase 2
    portfolio: () => request('/finance/portfolio'),
    /** Money received per month across projects, oldest first. */
    /** Invoiced vs collected per month, with what's still open on each month's invoices. */
    billing: (months = 6) => request<BillingMonth[]>(`/finance/billing?months=${months}`),
    collections: (months = 6) => request<{ month: string; amount: number }[]>(`/finance/collections?months=${months}`),
    approvals: () => request('/finance/approvals'),
    audit: (q: Record<string, string> = {}) => request(`/finance/audit?${new URLSearchParams(q).toString()}`),
    requestApproval: (id: string, d: unknown) => request(`/finance/invoices/${id}/request-approval`, { method: 'POST', body: JSON.stringify(d) }),
    approveInvoice: (id: string, d: unknown) => request(`/finance/invoices/${id}/approve`, { method: 'POST', body: JSON.stringify(d) }),
    returnDraft: (id: string, d: unknown) => request(`/finance/invoices/${id}/return`, { method: 'POST', body: JSON.stringify(d) }),
    createCredit: (invoiceId: string, d: unknown) => request(`/finance/invoices/${invoiceId}/credit`, { method: 'POST', body: JSON.stringify(d) }),
    allChangeOrders: () => request('/finance/change-orders'),
    /** One page of the change order log (a project's with projectId), with its summary cards; rows carry no line items. */
    changeOrderPage: (o: { projectId?: number; status?: string; q?: string; sort?: string; dir?: string; page?: number; size?: number }) => {
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== '') params.set(k, String(v));
      type Sum = { total: number; count: number };
      return request<{ rows: any[]; total: number; page: number; size: number; pages: number; any: boolean; summary: { pending: Sum; submitted: Sum; approved: Sum; closed: Sum } }>(`/finance/change-orders/page?${params}`);
    },
    changeOrders: (projectId: number) => request(`/finance/projects/${projectId}/change-orders`),
    createChangeOrder: (projectId: number, d: unknown) => request(`/finance/projects/${projectId}/change-orders`, { method: 'POST', body: JSON.stringify(d) }),
    changeOrder: (id: string) => request(`/finance/change-orders/${id}`),
    // Change events -> CORs -> PCCO -> CCOs (Oct 26 review notes).
    changeEvents: (projectId?: number) => request<any[]>(`/finance/change-events${projectId ? `?projectId=${projectId}` : ''}`, { cache: 'no-store' }),
    changeEvent: (id: string) => request<any>(`/finance/change-events/${id}`, { cache: 'no-store' }),
    createChangeEvent: (projectId: number, d: unknown) => request<any>(`/finance/projects/${projectId}/change-events`, { method: 'POST', body: JSON.stringify(d) }),
    updateChangeEvent: (id: string, d: unknown) => request<any>(`/finance/change-events/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
    sendPco: (id: string, d: unknown) => request<any>(`/finance/change-events/${id}/pco`, { method: 'POST', body: JSON.stringify(d) }),
    directive: (id: string, d: unknown) => request<any>(`/finance/change-events/${id}/directive`, { method: 'POST', body: JSON.stringify(d) }),
    addCor: (id: string, d: unknown) => request<any>(`/finance/change-events/${id}/cors`, { method: 'POST', body: JSON.stringify(d) }),
    priceCor: (id: string, d: unknown) => request<any>(`/finance/cors/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
    decideCor: (id: string, decision: 'validate' | 'hold' | 'reject', note?: string) => request<any>(`/finance/cors/${id}/${decision}`, { method: 'POST', body: JSON.stringify({ note }) }),
    makePcco: (d: { corIds: string[]; title?: string; markupPct?: number }) => request<{ changeOrderId: string; number: string }>('/finance/pccos', { method: 'POST', body: JSON.stringify(d) }),
    ccos: (projectId?: number) => request<any[]>(`/finance/ccos${projectId ? `?projectId=${projectId}` : ''}`, { cache: 'no-store' }),
    actCco: (id: string, action: 'send' | 'sign' | 'void', d: unknown = {}) => request<any>(`/finance/ccos/${id}/${action}`, { method: 'POST', body: JSON.stringify(d) }),
    changeOrderImpact: (id: string) => request(`/finance/change-orders/${id}/impact`),
    updateChangeOrder: (id: string, d: unknown) => request(`/finance/change-orders/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
    deleteChangeOrder: (id: string) => request(`/finance/change-orders/${id}`, { method: 'DELETE' }),
    changeOrderStep: (id: string, action: string, d: unknown) => request(`/finance/change-orders/${id}/${action}`, { method: 'POST', body: JSON.stringify(d) }),
    coUpload: (id: string, files: File[]) => requestForm(`/finance-change-orders/${id}/attachments`, filesForm(files)),
    coLink: (id: string, name: string, url: string) => request(`/finance-change-orders/${id}/attachments/link`, { method: 'POST', body: JSON.stringify({ name, url }) }),
    coRemoveAttachment: (id: string, attId: string) => request(`/finance-change-orders/${id}/attachments/${attId}`, { method: 'DELETE' }),
    allReimbursables: () => request('/finance/reimbursables'),
    reimbursables: (projectId: number) => request(`/finance/projects/${projectId}/reimbursables`),
    createReimbursable: (projectId: number, d: unknown) => request(`/finance/projects/${projectId}/reimbursables`, { method: 'POST', body: JSON.stringify(d) }),
    reimbursable: (id: string) => request(`/finance/reimbursables/${id}`),
    /** Other expenses already carrying this receipt number (same vendor, or no vendor given). */
    receiptCheck: (receipt: string, vendor?: string, exclude?: string) =>
      request<{ id: string; number: string; projectName: string; date: string; cost: number; vendor?: string | null }[]>(`/finance/reimbursables/receipt-check?${new URLSearchParams({ receipt, ...(vendor ? { vendor } : {}), ...(exclude ? { exclude } : {}) }).toString()}`),
    updateReimbursable: (id: string, d: unknown) => request(`/finance/reimbursables/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
    deleteReimbursable: (id: string) => request(`/finance/reimbursables/${id}`, { method: 'DELETE' }),
    decideReimbursable: (id: string, d: unknown) => request(`/finance/reimbursables/${id}/decision`, { method: 'POST', body: JSON.stringify(d) }),
    reUpload: (id: string, files: File[]) => requestForm(`/finance-reimbursables/${id}/attachments`, filesForm(files)),
    reLink: (id: string, name: string, url: string) => request(`/finance-reimbursables/${id}/attachments/link`, { method: 'POST', body: JSON.stringify({ name, url }) }),
    reRemoveAttachment: (id: string, attId: string) => request(`/finance-reimbursables/${id}/attachments/${attId}`, { method: 'DELETE' }),
    retention: (projectId: number) => request(`/finance/projects/${projectId}/retention`),
    requestRelease: (projectId: number, d: unknown) => request(`/finance/projects/${projectId}/retention/releases`, { method: 'POST', body: JSON.stringify(d) }),
    decideRelease: (id: string, d: unknown) => request(`/finance/retention-releases/${id}/decision`, { method: 'POST', body: JSON.stringify(d) }),
    billRelease: (id: string) => request(`/finance/retention-releases/${id}/bill`, { method: 'POST', body: '{}' }),
    // --- phase 3: job cost and reports
    /** A project's Subcontractors tab (any staff; amounts only with cost rights). */
    projectSubcontractors: (projectId: number) => request<any>(`/finance/projects/${projectId}/subcontractors`),
    costs: (projectId: number) => request(`/finance/projects/${projectId}/costs`),
    saveBudgetLine: (projectId: number, d: unknown) => request(`/finance/projects/${projectId}/budget-lines`, { method: 'POST', body: JSON.stringify(d) }),
    removeBudgetLine: (id: string) => request(`/finance/budget-lines/${id}`, { method: 'DELETE' }),
    setForecast: (projectId: number, d: unknown) => request(`/finance/projects/${projectId}/forecasts`, { method: 'PUT', body: JSON.stringify(d) }),
    saveCommitment: (projectId: number, d: unknown) => request(`/finance/projects/${projectId}/commitments`, { method: 'POST', body: JSON.stringify(d) }),
    commitmentStep: (id: string, action: string, d: unknown) => request(`/finance/commitments/${id}/${action}`, { method: 'POST', body: JSON.stringify(d) }),
    saveCost: (projectId: number, d: unknown) => request(`/finance/projects/${projectId}/cost-entries`, { method: 'POST', body: JSON.stringify(d) }),
    costStep: (id: string, action: string, d: unknown) => request(`/finance/cost-entries/${id}/${action}`, { method: 'POST', body: JSON.stringify(d) }),
    costUpload: (id: string, files: File[]) => requestForm(`/finance-costs/${id}/attachments`, filesForm(files)),
    costLink: (id: string, name: string, url: string) => request(`/finance-costs/${id}/attachments/link`, { method: 'POST', body: JSON.stringify({ name, url }) }),
    costRemoveAttachment: (id: string, attId: string) => request(`/finance-costs/${id}/attachments/${attId}`, { method: 'DELETE' }),
    sharedUpload: (id: string, files: File[]) => requestForm(`/finance-commitment-shared/${id}/attachments`, filesForm(files)),
    sharedLink: (id: string, name: string, url: string) => request(`/finance-commitment-shared/${id}/attachments/link`, { method: 'POST', body: JSON.stringify({ name, url }) }),
    sharedRemove: (id: string, attId: string) => request(`/finance-commitment-shared/${id}/attachments/${attId}`, { method: 'DELETE' }),
    portalAccess: (contractorId: string) => request(`/finance-portal/${encodeURIComponent(contractorId)}`),
    portalInvite: (contractorId: string, d: { email?: string; name?: string }) => request(`/finance-portal/${encodeURIComponent(contractorId)}/invite`, { method: 'POST', body: JSON.stringify(d) }),
    portalRevoke: (contractorId: string) => request(`/finance-portal/${encodeURIComponent(contractorId)}/revoke`, { method: 'POST', body: '{}' }),
    report: (name: 'wip' | 'ar-aging' | 'budget-vs-actual' | 'change-orders' | 'retention' | 'contract-vs-invoiced' | 'cash-forecast', q: Record<string, string> = {}) =>
      request(`/finance/reports/${name}?${new URLSearchParams(q).toString()}`),
  },
  /** The subcontractor portal: only a portal account's own subcontracts, invoices and payments. */
  portal: {
    overview: () => request('/portal/overview'),
    subcontract: (id: string) => request(`/portal/subcontracts/${encodeURIComponent(id)}`),
    invoices: () => request('/portal/invoices'),
    submit: (d: unknown) => request('/portal/invoices', { method: 'POST', body: JSON.stringify(d) }),
    attach: (batchId: string, files: File[] | FileList) => requestForm(`/portal/invoices/${encodeURIComponent(batchId)}/attachments`, filesForm(files)),
    /** Lien releases (Batch 6): on an invoice, or a final one on the subcontract; the retention held. */
    invoiceRelease: (batchId: string, file: File, kind?: string) => { const fd = filesForm([file]); if (kind) fd.append('kind', kind); return requestForm(`/portal/invoices/${encodeURIComponent(batchId)}/releases`, fd); },
    finalRelease: (subcontractId: string, file: File, kind?: string) => { const fd = filesForm([file]); if (kind) fd.append('kind', kind); return requestForm(`/portal/subcontracts/${encodeURIComponent(subcontractId)}/releases`, fd); },
    retention: () => request<PortalRetention[]>('/portal/retention'),
    bills: () => request<SubBill[]>('/portal/bills'),
    billNew: (subcontractId: string) => request<{ commitmentId: string; commitmentNumber: string; commitmentTitle: string; approverName: string | null; milestones: SubBillMilestone[] }>(`/portal/bills/new/${encodeURIComponent(subcontractId)}`),
    bill: (id: string) => request<SubBill>(`/portal/bills/${encodeURIComponent(id)}`),
    billCreate: (d: SubBillDraft) => request<SubBill>('/portal/bills', { method: 'POST', body: JSON.stringify(d) }),
    billSave: (id: string, d: SubBillDraft) => request<SubBill>(`/portal/bills/${encodeURIComponent(id)}`, { method: 'POST', body: JSON.stringify(d) }),
    billDelete: (id: string) => request(`/portal/bills/${encodeURIComponent(id)}/delete`, { method: 'POST' }),
    billSend: (id: string, comment?: string) => request<SubBill>(`/portal/bills/${encodeURIComponent(id)}/send`, { method: 'POST', body: JSON.stringify({ comment }) }),
    billAccept: (id: string, lineId: string | 'all') => request<SubBill>(`/portal/bills/${encodeURIComponent(id)}/accept`, { method: 'POST', body: JSON.stringify({ lineId }) }),
    billComment: (id: string, lineId: string, text: string) => request<SubBill>(`/portal/bills/${encodeURIComponent(id)}/lines/${encodeURIComponent(lineId)}/comment`, { method: 'POST', body: JSON.stringify({ text }) }),
    billConfirmPaid: (id: string) => request<SubBill>(`/portal/bills/${encodeURIComponent(id)}/confirm-paid`, { method: 'POST' }),
    billPdf: (id: string) => requestBytes(`/portal/bills/${encodeURIComponent(id)}/pdf`),
    billProof: (id: string) => requestBytes(`/portal/bills/${encodeURIComponent(id)}/proof`),
    billFileUrl: (entryId: string, attId: string) => `${API_BASE}/portal/bills/${encodeURIComponent(entryId)}/files/${encodeURIComponent(attId)}`,
    sharedFileUrl: (subcontractId: string, attId: string) => `${API_BASE}/portal/subcontracts/${encodeURIComponent(subcontractId)}/files/${encodeURIComponent(attId)}`,
  },
  /** Manpower -> Setup -> Picklists: departments, designations, skills. */
  picklists: {
    get: () => request<{ departments: string[]; designations: string[]; skills: string[] }>('/manpower/picklists'),
    save: (data: unknown) => request<{ departments: string[]; designations: string[]; skills: string[] }>('/manpower/picklists', { method: 'PUT', body: JSON.stringify(data) }),
  },
  subcontractorTrades: {
    list: () => request('/subcontractor-trades'),
    create: (data: unknown) => request('/subcontractor-trades', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) => request(`/subcontractor-trades/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id: string) => request(`/subcontractor-trades/${id}`, { method: 'DELETE' }),
  },
  sampleData: {
    status: () => request('/manpower/sample-data'),
    load: () => request('/manpower/sample-data', { method: 'POST' }),
    loadPayroll: () => request('/manpower/sample-data/payroll', { method: 'POST' }),
    remove: () => request('/manpower/sample-data', { method: 'DELETE' }),
  },
  assignments: {
    /** Nov 17 (Site crews): put several workers under one supervisor ('' = no one). */
    setSupervisor: (ids: string[], supervisorId: string | null) => request<{ updated: number }>('/assignments/supervisor', { method: 'PUT', body: JSON.stringify({ ids, supervisorId: supervisorId || '' }) }),
    list: (opts?: { employeeId?: string; projectId?: number; status?: 'current' | 'ended'; workforceRequestId?: string }) => {
      const q = new URLSearchParams();
      if (opts?.employeeId) q.set('employeeId', opts.employeeId);
      if (opts?.projectId != null) q.set('projectId', String(opts.projectId));
      if (opts?.status) q.set('status', opts.status);
      if (opts?.workforceRequestId) q.set('workforceRequestId', opts.workforceRequestId);
      const qs = q.toString();
      return request(`/assignments${qs ? `?${qs}` : ''}`);
    },
    assign: (data: unknown) => request('/assignments', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) => request(`/assignments/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    transfer: (id: string, data: unknown) => request(`/assignments/${id}/transfer`, { method: 'POST', body: JSON.stringify(data) }),
    release: (id: string, data: unknown) => request(`/assignments/${id}/release`, { method: 'POST', body: JSON.stringify(data) }),
    demobilize: (employeeId: string, data: unknown) => request(`/assignments/demobilize/${encodeURIComponent(employeeId)}`, { method: 'POST', body: JSON.stringify(data) }),
  },
  workforceRequests: {
    list: () => request('/workforce-requests'),
    get: (id: string) => request(`/workforce-requests/${id}`),
    create: (data: unknown) => request('/workforce-requests', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) => request(`/workforce-requests/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id: string) => request(`/workforce-requests/${id}`, { method: 'DELETE' }),
    submit: (id: string) => request(`/workforce-requests/${id}/submit`, { method: 'POST' }),
    approve: (id: string, note?: string) => request(`/workforce-requests/${id}/approve`, { method: 'POST', body: JSON.stringify({ note }) }),
    reject: (id: string, note?: string) => request(`/workforce-requests/${id}/reject`, { method: 'POST', body: JSON.stringify({ note }) }),
    cancel: (id: string) => request(`/workforce-requests/${id}/cancel`, { method: 'POST' }),
    fulfill: (id: string) => request(`/workforce-requests/${id}/fulfill`, { method: 'POST' }),
    allocate: (id: string, data: { lineId: string; employeeIds: string[]; startDate?: string; workArea?: string }) =>
      request(`/workforce-requests/${id}/allocate`, { method: 'POST', body: JSON.stringify(data) }),
  },
  /** My mail (Nov 13): the caller's own Gmail, and mail linked to records. */
  /** Quo tasks ↔ ODIN tasks (D6, Nov 15; administrators). */
  quoTasks: {
    status: () => request<QuoTasksStatus>('/quo/tasks', { cache: 'no-store' } as any),
    connect: () => request<QuoTasksStatus>('/quo/tasks/connect', { method: 'POST' }),
    disconnect: () => request<QuoTasksStatus>('/quo/tasks/disconnect', { method: 'POST' }),
    preview: () => request<{ open: number; toImport: { taskId: string; title: string; dueDate: string | null; createdAt: string | null; assignee: string | null; quoAssignee: string | null }[] }>('/quo/tasks/preview', { cache: 'no-store' } as any),
    importOpen: (taskIds?: string[]) => request<{ created: number; failed: { taskId: string; error: string }[] }>('/quo/tasks/import', { method: 'POST', body: JSON.stringify({ taskIds }) }),
  },
  /** Nov 22: Quo call summaries and transcripts -> Call meetings (administrators). */
  quoCalls: {
    status: () => request<{ connected: boolean; url: string; lastEvent: { at: string; type: string; callId: string; action: string } | null; imported: number }>('/quo/calls', { cache: 'no-store' } as any),
    connect: () => request<{ connected: boolean; url: string; lastEvent: any; imported: number }>('/quo/calls/connect', { method: 'POST' }),
    disconnect: () => request<{ connected: boolean; url: string; lastEvent: any; imported: number }>('/quo/calls/disconnect', { method: 'POST' }),
    importCall: (callId: string) => request<{ action: string; meetingId?: string }>('/quo/calls/import', { method: 'POST', body: JSON.stringify({ callId }) }),
  },
  mail: {
    threads: (q = '', page = '', label = 'INBOX') => request<{ threads: MailThreadRow[]; nextPageToken: string | null }>(`/mail/threads?q=${encodeURIComponent(q)}&page=${encodeURIComponent(page)}&label=${encodeURIComponent(label)}`, { cache: 'no-store' } as any),
    /** Drafts (Batch 6): Gmail's own, so they show in Gmail too. */
    drafts: () => request<{ id: string; threadId: string | null; subject: string; to: string; snippet: string; date: string }[]>('/mail/drafts', { cache: 'no-store' } as any),
    draft: (id: string) => request<{ id: string; threadId: string | null; to: string; cc: string; subject: string; html: string; messageId: string; attachments: { id: string; filename: string; mimeType: string; size: number }[]; inReplyTo: string | null }>(`/mail/drafts/${encodeURIComponent(id)}`, { cache: 'no-store' } as any),
    saveDraft: (d: { id?: string; to: string; cc?: string; subject: string; html: string; threadId?: string; inReplyTo?: string }, files: File[] = []) => {
      const f = filesForm(files);
      for (const [k, v] of Object.entries(d)) if (v != null && v !== '') f.append(k, String(v));
      return requestForm<{ id: string; threadId: string | null }>('/mail/drafts', f);
    },
    sendDraft: (id: string, d: { to: string; cc?: string; subject: string; html: string; threadId?: string; inReplyTo?: string; track?: boolean }, files: File[] = []) => {
      const f = filesForm(files);
      for (const [k, v] of Object.entries(d)) if (v != null && v !== '') f.append(k, String(v));
      return requestForm<{ id: string; threadId: string }>(`/mail/drafts/${encodeURIComponent(id)}/send`, f);
    },
    discardDraft: (id: string) => request(`/mail/drafts/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    /** Templates (Batch 6): shared (administrators) and personal. */
    templates: () => request<MailTemplate[]>('/mail/templates', { cache: 'no-store' } as any),
    saveTemplate: (id: string | null, d: { name: string; subject?: string; html: string; shared?: boolean }) => request<MailTemplate>(id ? `/mail/templates/${encodeURIComponent(id)}` : '/mail/templates', { method: 'POST', body: JSON.stringify(d) }),
    removeTemplate: (id: string) => request(`/mail/templates/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    thread: (id: string) => request<MailThread>(`/mail/threads/${encodeURIComponent(id)}`, { cache: 'no-store' } as any),
    /** Nov 27: read / unread, in Gmail too; `reconnect` when the connection lacks the permission. */
    markRead: (id: string, read = true) => request<{ ok: boolean; read: boolean; reconnect?: boolean }>(`/mail/threads/${encodeURIComponent(id)}/read`, { method: 'POST', body: JSON.stringify({ read }) }),
    attachment: async (mid: string, aid: string, name: string) => new Blob([await requestBytes(`/mail/messages/${encodeURIComponent(mid)}/attachments/${encodeURIComponent(aid)}?name=${encodeURIComponent(name)}`)]),
    send: (d: { to: string; cc?: string; subject: string; html: string; threadId?: string; inReplyTo?: string; track?: boolean }, files: File[] = []) => {
      const f = filesForm(files);
      for (const [k, v] of Object.entries(d)) if (v != null && v !== '') f.append(k, String(v));
      return requestForm<{ id: string; threadId: string }>('/mail/send', f);
    },
    contacts: (q: string) => request<{ name: string; email: string; kind: string }[]>(`/mail/contacts?q=${encodeURIComponent(q)}`, { cache: 'no-store' } as any),
    /** Mail with one address, from your own mailbox (Batch 6). */
    withAddress: (email: string) => request<{ connected: boolean; threads: MailThreadRow[] }>(`/mail/with?email=${encodeURIComponent(email)}`, { cache: 'no-store' } as any),
    link: (threadId: string, entityType: 'lead' | 'project' | 'task', entityId: string) => request(`/mail/threads/${encodeURIComponent(threadId)}/link`, { method: 'POST', body: JSON.stringify({ entityType, entityId }) }),
    unlink: (id: string) => request(`/mail/links/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    linked: (entityType: 'lead' | 'project' | 'task', entityId: string) => request<LinkedMailRow[]>(`/mail/linked?entityType=${entityType}&entityId=${encodeURIComponent(entityId)}`, { cache: 'no-store' } as any),
  },
  /** GC & Sub Prequalify (Nov 13). */
  prequal: {
    list: () => request<PrequalRow[]>('/prequal', { cache: 'no-store' } as any),
    save: (id: string, d: Record<string, unknown>) => request<PrequalRow>(`/prequal/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(d) }),
    decide: (id: string, decision: 'approved' | 'rejected' | 'pending', notes?: string) => request<PrequalRow>(`/prequal/${encodeURIComponent(id)}/decision`, { method: 'POST', body: JSON.stringify({ decision, notes }) }),
    link: (id: string) => request<{ link: string; emailed: boolean }>(`/prequal/${encodeURIComponent(id)}/link`, { method: 'POST' }),
    publicView: (token: string) => request<PrequalPublic>(`/prequal-public?token=${encodeURIComponent(token)}`, { cache: 'no-store' } as any),
    publicSubmit: (token: string, d: Record<string, unknown>) => request<PrequalPublic>('/prequal-public', { method: 'POST', body: JSON.stringify({ ...d, token }) }),
    publicUpload: (token: string, files: FileList | File[]) => requestForm<PrequalPublic>(`/prequal-public/files?token=${encodeURIComponent(token)}`, filesForm(files)),
  },
  contractors: {
    list: () => request('/contractors'),
    create: (data: unknown) => request('/contractors', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) => request(`/contractors/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id: string) => request(`/contractors/${id}`, { method: 'DELETE' }),
    uploadAttachments: (id: string, files: File[] | FileList) => requestForm(`/contractors/${id}/attachments`, filesForm(files)),
    addLink: (id: string, name: string, url: string) => request(`/contractors/${id}/attachments/link`, { method: 'POST', body: JSON.stringify({ name, url }) }),
    removeAttachment: (id: string, attId: string) => request(`/contractors/${id}/attachments/${attId}`, { method: 'DELETE' }),
    /** Their estimates, newest first. Each change returns the whole list again. */
    bids: (id: string) => request<ContractorBid[]>(`/contractors/${encodeURIComponent(id)}/bids`),
    addBid: (id: string, d: Partial<ContractorBid>) => request<ContractorBid[]>(`/contractors/${encodeURIComponent(id)}/bids`, { method: 'POST', body: JSON.stringify(d) }),
    updateBid: (bidId: string, d: Partial<ContractorBid>) => request<ContractorBid[]>(`/contractors/bids/${encodeURIComponent(bidId)}`, { method: 'PUT', body: JSON.stringify(d) }),
    removeBid: (bidId: string) => request<ContractorBid[]>(`/contractors/bids/${encodeURIComponent(bidId)}`, { method: 'DELETE' }),
  },
  payroll: {
    /** Tax and deduction summaries: query string from, to, employeeId, drafts=1. */
    report: (qs: string) => request(`/payroll/reports?${qs}`),
    settings: () => request('/payroll/settings'),
    saveSettings: (data: unknown) => request('/payroll/settings', { method: 'PUT', body: JSON.stringify(data) }),
    components: () => request('/payroll/components'),
    createComponent: (data: unknown) => request('/payroll/components', { method: 'POST', body: JSON.stringify(data) }),
    updateComponent: (id: string, data: unknown) => request(`/payroll/components/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    removeComponent: (id: string) => request(`/payroll/components/${id}`, { method: 'DELETE' }),
    runs: () => request('/payroll/runs'),
    run: (id: string) => request(`/payroll/runs/${id}`),
    createRun: (data: unknown) => request('/payroll/runs', { method: 'POST', body: JSON.stringify(data) }),
    recalculate: (id: string) => request(`/payroll/runs/${id}/recalculate`, { method: 'POST' }),
    removeRun: (id: string) => request(`/payroll/runs/${id}`, { method: 'DELETE' }),
    finalize: (id: string) => request(`/payroll/runs/${id}/finalize`, { method: 'POST' }),
    voidRun: (id: string, reason: string) => request(`/payroll/runs/${id}/void`, { method: 'POST', body: JSON.stringify({ reason }) }),
    pay: (id: string, data: { payslipIds?: string[]; method?: string; ref?: string; date?: string }) =>
      request(`/payroll/runs/${id}/pay`, { method: 'POST', body: JSON.stringify(data) }),
    updatePayslip: (id: string, data: unknown) => request(`/payroll/payslips/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    employeePayslips: (employeeId: string) => request(`/payroll/employees/${encodeURIComponent(employeeId)}/payslips`),
  },
  overtime: {
    list: (opts?: { employeeId?: string; status?: string; from?: string; to?: string }) => {
      const q = new URLSearchParams();
      Object.entries(opts || {}).forEach(([k, v]) => { if (v) q.set(k, String(v)); });
      const qs = q.toString();
      return request(`/overtime${qs ? `?${qs}` : ''}`);
    },
    suggestions: (from: string, to: string) => request(`/overtime/suggestions?from=${from}&to=${to}`),
    create: (data: unknown) => request('/overtime', { method: 'POST', body: JSON.stringify(data) }),
    bulk: (items: unknown[]) => request('/overtime/bulk', { method: 'POST', body: JSON.stringify({ items }) }),
    approve: (id: string, note?: string) => request(`/overtime/${id}/approve`, { method: 'POST', body: JSON.stringify({ note }) }),
    reject: (id: string, note?: string) => request(`/overtime/${id}/reject`, { method: 'POST', body: JSON.stringify({ note }) }),
    cancel: (id: string) => request(`/overtime/${id}/cancel`, { method: 'POST' }),
  },
  advances: {
    list: (opts?: { employeeId?: string; status?: string }) => {
      const q = new URLSearchParams();
      Object.entries(opts || {}).forEach(([k, v]) => { if (v) q.set(k, String(v)); });
      const qs = q.toString();
      return request(`/advances${qs ? `?${qs}` : ''}`);
    },
    create: (data: unknown) => request('/advances', { method: 'POST', body: JSON.stringify(data) }),
    approve: (id: string, note?: string) => request(`/advances/${id}/approve`, { method: 'POST', body: JSON.stringify({ note }) }),
    reject: (id: string, note?: string) => request(`/advances/${id}/reject`, { method: 'POST', body: JSON.stringify({ note }) }),
    cancel: (id: string) => request(`/advances/${id}/cancel`, { method: 'POST' }),
    disburse: (id: string, data: { date?: string; method?: string; ref?: string }) => request(`/advances/${id}/disburse`, { method: 'POST', body: JSON.stringify(data) }),
    repay: (id: string, data: { amount: number; date?: string; note?: string }) => request(`/advances/${id}/repay`, { method: 'POST', body: JSON.stringify(data) }),
  },
  leave: {
    types: () => request('/leave/types'),
    createType: (d: unknown) => request('/leave/types', { method: 'POST', body: JSON.stringify(d) }),
    updateType: (id: string, d: unknown) => request(`/leave/types/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
    removeType: (id: string) => request(`/leave/types/${id}`, { method: 'DELETE' }),
    holidays: (year?: number) => request(`/leave/holidays${year ? `?year=${year}` : ''}`),
    addHoliday: (d: { date: string; name: string }) => request('/leave/holidays', { method: 'POST', body: JSON.stringify(d) }),
    removeHoliday: (id: string) => request(`/leave/holidays/${id}`, { method: 'DELETE' }),
    addUsFederalHolidays: (year: number) => request('/leave/holidays/us-federal', { method: 'POST', body: JSON.stringify({ year }) }),
    requests: (o?: { employeeId?: string; status?: string; from?: string; to?: string }) => request(`/leave/requests${qs(o)}`),
    preview: (d: unknown) => request('/leave/requests/preview', { method: 'POST', body: JSON.stringify(d) }),
    create: (d: unknown) => request('/leave/requests', { method: 'POST', body: JSON.stringify(d) }),
    approve: (id: string, note?: string) => request(`/leave/requests/${id}/approve`, { method: 'POST', body: JSON.stringify({ note }) }),
    reject: (id: string, note?: string) => request(`/leave/requests/${id}/reject`, { method: 'POST', body: JSON.stringify({ note }) }),
    cancel: (id: string) => request(`/leave/requests/${id}/cancel`, { method: 'POST' }),
    balances: (year: number, employeeId?: string) => request(`/leave/balances${qs({ year, employeeId })}`),
    adjustments: (employeeId: string) => request(`/leave/adjustments?employeeId=${encodeURIComponent(employeeId)}`),
    adjust: (d: unknown) => request('/leave/adjustments', { method: 'POST', body: JSON.stringify(d) }),
    encash: (d: unknown) => request('/leave/encash', { method: 'POST', body: JSON.stringify(d) }),
    carryForward: (fromYear: number) => request('/leave/carry-forward', { method: 'POST', body: JSON.stringify({ fromYear }) }),
    calendar: (from: string, to: string) => request(`/leave/calendar?from=${from}&to=${to}`),
  },
  shifts: {
    templates: () => request('/shifts/templates'),
    createTemplate: (d: unknown) => request('/shifts/templates', { method: 'POST', body: JSON.stringify(d) }),
    updateTemplate: (id: string, d: unknown) => request(`/shifts/templates/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
    removeTemplate: (id: string) => request(`/shifts/templates/${id}`, { method: 'DELETE' }),
    assignments: (o?: { employeeId?: string; from?: string; to?: string }) => request(`/shifts/assignments${qs(o)}`),
    assign: (d: unknown) => request('/shifts/assignments', { method: 'POST', body: JSON.stringify(d) }),
    end: (id: string, endDate?: string) => request(`/shifts/assignments/${id}/end`, { method: 'POST', body: JSON.stringify({ endDate }) }),
    remove: (id: string) => request(`/shifts/assignments/${id}`, { method: 'DELETE' }),
  },
  assets: {
    list: () => request('/assets'),
    forEmployee: (employeeId: string) => request(`/assets/employee/${encodeURIComponent(employeeId)}`),
    history: (id: string) => request(`/assets/${id}/history`),
    create: (d: unknown) => request('/assets', { method: 'POST', body: JSON.stringify(d) }),
    update: (id: string, d: unknown) => request(`/assets/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
    setStatus: (id: string, status: string) => request(`/assets/${id}/status`, { method: 'POST', body: JSON.stringify({ status }) }),
    issue: (id: string, d: unknown) => request(`/assets/${id}/issue`, { method: 'POST', body: JSON.stringify(d) }),
    returnIssue: (issueId: string, d: unknown) => request(`/assets/issues/${issueId}/return`, { method: 'POST', body: JSON.stringify(d) }),
    reportLost: (issueId: string, d: unknown) => request(`/assets/issues/${issueId}/lost`, { method: 'POST', body: JSON.stringify(d) }),
  },
  accommodation: {
    overview: () => request('/accommodation'),
    forEmployee: (employeeId: string) => request(`/accommodation/employee/${encodeURIComponent(employeeId)}`),
    createUnit: (d: unknown) => request('/accommodation/units', { method: 'POST', body: JSON.stringify(d) }),
    updateUnit: (id: string, d: unknown) => request(`/accommodation/units/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
    removeUnit: (id: string) => request(`/accommodation/units/${id}`, { method: 'DELETE' }),
    allocate: (d: unknown) => request('/accommodation/allocations', { method: 'POST', body: JSON.stringify(d) }),
    checkout: (id: string, date?: string) => request(`/accommodation/allocations/${id}/checkout`, { method: 'POST', body: JSON.stringify({ date }) }),
    reportIssue: (d: unknown) => request('/accommodation/issues', { method: 'POST', body: JSON.stringify(d) }),
    updateIssue: (id: string, d: unknown) => request(`/accommodation/issues/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
  },
  transport: {
    routes: () => request('/transport/routes'),
    forEmployee: (employeeId: string) => request(`/transport/employee/${encodeURIComponent(employeeId)}`),
    create: (d: unknown) => request('/transport/routes', { method: 'POST', body: JSON.stringify(d) }),
    update: (id: string, d: unknown) => request(`/transport/routes/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
    remove: (id: string) => request(`/transport/routes/${id}`, { method: 'DELETE' }),
    addRider: (routeId: string, d: unknown) => request(`/transport/routes/${routeId}/riders`, { method: 'POST', body: JSON.stringify(d) }),
    endRider: (id: string, date?: string) => request(`/transport/riders/${id}/end`, { method: 'POST', body: JSON.stringify({ date }) }),
  },
  employeeRecords: {
    list: (employeeId: string, kind?: string) =>
      request(`/employee-records?employeeId=${encodeURIComponent(employeeId)}${kind ? `&kind=${kind}` : ''}`),
    create: (data: unknown) => request('/employee-records', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) => request(`/employee-records/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id: string) => request(`/employee-records/${id}`, { method: 'DELETE' }),
    uploadAttachments: (id: string, files: File[] | FileList) => requestForm(`/employee-records/${id}/attachments`, filesForm(files)),
    addLink: (id: string, name: string, url: string) => request(`/employee-records/${id}/attachments/link`, { method: 'POST', body: JSON.stringify({ name, url }) }),
    removeAttachment: (id: string, attId: string) => request(`/employee-records/${id}/attachments/${attId}`, { method: 'DELETE' }),
  },
  csiCodes: {
    list: () => request('/csi-codes'),
    create: (data: unknown) => request('/csi-codes', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) => request(`/csi-codes/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id: string) => request(`/csi-codes/${id}`, { method: 'DELETE' }),
  },
  dailyLogs: {
    /** Nov 28 deck: machines to pick from -- company equipment plus what this project has logged. */
    equipmentNames: (projectId: number) => request<{ name: string; source: 'company' | 'project' }[]>(`/daily-logs/equipment-names?projectId=${projectId}`),
    list: (opts?: { status?: string; projectId?: number }) => {
      const q = new URLSearchParams();
      if (opts?.status) q.set('status', opts.status);
      if (opts?.projectId != null) q.set('projectId', String(opts.projectId));
      const qs = q.toString();
      return request(`/daily-logs${qs ? `?${qs}` : ''}`);
    },
    /** A project's day: the asked-for report (`id`) or the latest version, plus every version. */
    day: (projectId: number, date: string, id?: string) => request(`/daily-logs/day?projectId=${projectId}&date=${date}${id ? `&id=${encodeURIComponent(id)}` : ''}`),
    save: (data: {
      projectId: number; date: string; notes?: string; entries?: unknown[];
      id?: string; newVersion?: boolean; sections?: Record<string, unknown> | null; onBehalfOf?: string;
      certifiedName?: string; signatureDataUrl?: string; dupBaseline?: Record<string, unknown> | null; dupFromDate?: string;
    }) => request('/daily-logs', { method: 'POST', body: JSON.stringify(data) }),
    /** Section I figures: % invoiced, % of schedule, task / RFI / change-order counts. No dollars. */
    summary: (projectId: number, date?: string) => request(`/daily-report/summary?projectId=${projectId}${date ? `&date=${date}` : ''}`),
    templates: () => request('/daily-logs/templates'),
    saveTemplate: (data: { name: string; sections?: Record<string, unknown> | null; entries?: unknown[] }) =>
      request('/daily-logs/templates', { method: 'POST', body: JSON.stringify(data) }),
    removeTemplate: (id: string) => request(`/daily-logs/templates/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    submit: (id: string) => request(`/daily-logs/${id}/submit`, { method: 'POST' }),
    approve: (id: string) => request(`/daily-logs/${id}/approve`, { method: 'POST' }),
    reject: (id: string, note?: string) => request(`/daily-logs/${id}/reject`, { method: 'POST', body: JSON.stringify({ note }) }),
    /** A project's week rolled up from its daily reports; `week` is any day in it. */
    weekly: (projectId: number, week: string, span = 'sun-sat') => request<WeeklyReport>(`/daily-logs/weekly?projectId=${projectId}&week=${week}&span=${span}`),
    /** Email the week as PDF + Excel -- to the usual backup list, or to `to` (comma-separated). */
    /** Nov 17: save the week as a PDF in the project's files (Reports / Weekly). Mondays do last week by themselves. */
    saveWeekly: (projectId: number, week: string, span = 'sun-sat') => request<{ saved: boolean; fileId: string | null; name: string; folder: string[]; weekStart: string }>('/daily-logs/weekly/save', { method: 'POST', body: JSON.stringify({ projectId, week, span }) }),
    emailWeekly: (projectId: number, week: string, to?: string, span = 'sun-sat') => request<{ sent: boolean; to: string[]; attachments: string[] }>('/daily-logs/weekly/email', { method: 'POST', body: JSON.stringify({ projectId, week, to, span }) }),
    /** Email the day as PDF + Excel -- to the usual backup list, or to `to` (comma-separated). */
    email: (id: string, to?: string) => request<{ sent: boolean; to: string[]; attachments: string[] }>(`/daily-logs/${id}/email`, { method: 'POST', body: JSON.stringify({ to }) }),
  },
  timesheets: {
    /** Hours supervisors logged on daily logs for someone -- a reference, not a timesheet. */
    logged: (employeeId: string, from: string, to: string) =>
      request(`/timesheets/logged?employeeId=${encodeURIComponent(employeeId)}&from=${from}&to=${to}`),
    me: () => request('/timesheets/me'),
    week: (employeeId: string, weekStart: string) => request(`/timesheets/week${qs({ employeeId, weekStart })}`),
    save: (d: unknown) => request('/timesheets/week', { method: 'PUT', body: JSON.stringify(d) }),
    list: (o?: { from?: string; to?: string; status?: string; employeeId?: string }) => request(`/timesheets/list${qs(o)}`),
    submit: (id: string) => request(`/timesheets/${id}/submit`, { method: 'POST' }),
    /** Submitted timesheets waiting for a decision that the caller should hear about (the bell). */
    pendingNotices: () => request<{ id: string; employeeId: string; employeeName: string; weekStart: string; totalHours: number; submittedAt?: string }[]>('/timesheets/pending-notices'),
    approve: (id: string, note?: string) => request(`/timesheets/${id}/approve`, { method: 'POST', body: JSON.stringify({ note }) }),
    reject: (id: string, note?: string) => request(`/timesheets/${id}/reject`, { method: 'POST', body: JSON.stringify({ note }) }),
    reopen: (id: string, note?: string) => request(`/timesheets/${id}/reopen`, { method: 'POST', body: JSON.stringify({ note }) }),
    remove: (id: string) => request(`/timesheets/${id}`, { method: 'DELETE' }),
  },
};

export interface GoogleStatus {
  configured: boolean;
  connected: boolean;
  connectedEmail: string;
  connectedAt: string;
  senderEmail: string;
  redirectUri: string;
  scopes: string[];
}

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
  iconLink?: string;
}

export interface WhoCanSeeRow { id: string; name: string; email: string; roleKey: string; tier: string; ok: boolean; reason: string | null }
