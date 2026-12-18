import { api } from '../api';

/** One thing waiting on a decision, from whichever module holds it. */
export interface Waiting {
  key: string;
  kind: Kind;
  title: string;
  sub: string;
  since?: string;
  amount?: number | null;
  /** Where to go to decide it. */
  to: string;
  /** The caller can decide it (not just see it). */
  canAct: boolean;
  /** The project it's for, when it has one. */
  project?: string;
  /** Nov 19 (Edward): a daily report can be approved or sent back right here. */
  dailyLogId?: string;
}
export type Kind = 'change_order' | 'contract' | 'client_contract' | 'reimbursable' | 'finance' | 'daily_report' | 'timesheet' | 'workforce';
export const KIND: Record<Kind, string> = {
  change_order: 'Change order', contract: 'Contract', client_contract: 'Client contract', reimbursable: 'Reimbursement', finance: 'Finance',
  daily_report: 'Daily report', timesheet: 'Timesheet', workforce: 'Workforce request',
};
type Can = (moduleKey: string, action?: 'view' | 'manage') => boolean;

/**
 * Everything waiting on a decision that the signed-in person may see, oldest
 * first: finance items, client contracts out for signature, submitted daily
 * reports, timesheets and workforce requests. Shared by Approvals and My Work.
 */
export async function loadWaiting(can: Can): Promise<Waiting[]> {
  const canManpower = can('manpower_con', 'manage');
  const safe = <T,>(p: Promise<T>, fallback: T) => p.catch(() => fallback);
  const canContracts = can('pipeline', 'view') || can('projects', 'view');
  const [projects, finance, logs, sheets, requests, proposals] = await Promise.all([
    safe(api.projects.list() as Promise<any[]>, []),
    can('fin_project', 'view') || can('changeorders', 'view') || can('reimbursement', 'view') ? safe(api.finance.approvals() as Promise<any[]>, []) : Promise.resolve([]),
    canManpower ? safe(api.dailyLogs.list({ status: 'submitted' }) as Promise<any[]>, []) : Promise.resolve([]),
    safe(api.timesheets.pendingNotices(), []),
    canManpower ? safe(api.workforceRequests.list() as Promise<any[]>, []) : Promise.resolve([]),
    canContracts ? safe(api.proposals.awaiting(), []) : Promise.resolve([]),
  ]);
  const name = new Map<number, string>((Array.isArray(projects) ? projects : []).map((p: any) => [p.id, p.name]));
  const pn = (id: number) => name.get(id) || `Project ${id}`;
  const out: Waiting[] = [];
  for (const p of Array.isArray(finance) ? finance : []) {
    const k: Kind = p.type === 'change_order' ? 'change_order' : p.type === 'commitment' ? 'contract' : p.type === 'reimbursable' ? 'reimbursable' : 'finance';
    out.push({
      key: 'f' + p.type + p.id, kind: k, title: p.title, sub: [p.projectName, p.detail].filter(Boolean).join(' · '), since: p.since, amount: p.amount, canAct: !!p.canAct, project: p.projectName,
      to: k === 'change_order' ? `/changeorders?co=${encodeURIComponent(p.id)}` : k === 'reimbursable' ? '/reimbursement' : '/fin_project',
    });
  }
  // Client contracts sent and waiting for the client's signature.
  for (const c of Array.isArray(proposals) ? proposals : []) {
    const amt = Number(String(c.amount || '').replace(/[^0-9.]/g, ''));
    out.push({
      key: 'p' + c.dealId, kind: 'client_contract', title: c.subject || `Contract — ${c.dealName}`, sub: [c.dealName, c.sentTo && 'sent to ' + c.sentTo, 'waiting for the client to sign'].filter(Boolean).join(' · '),
      since: c.sentAt, amount: Number.isFinite(amt) && amt > 0 ? amt : null, canAct: true, to: `/pipeline?open=${encodeURIComponent(c.dealId)}`,
    });
  }
  for (const l of Array.isArray(logs) ? logs : []) {
    out.push({ key: 'd' + l.id, kind: 'daily_report', project: pn(l.projectId), title: `${pn(l.projectId)} — daily report`, sub: [l.supervisorName && 'by ' + l.supervisorName, l.totalHours != null && `${l.totalHours} h`].filter(Boolean).join(' · '), since: l.submittedAt || l.date, canAct: canManpower, to: `/daily_reports?report=${encodeURIComponent(l.id)}`, dailyLogId: l.id });
  }
  for (const t of Array.isArray(sheets) ? sheets : []) {
    out.push({ key: 't' + t.id, kind: 'timesheet', title: `${t.employeeName} — week of ${new Date(t.weekStart + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`, sub: `${t.totalHours} h`, since: t.submittedAt, canAct: true, to: '/manpower_con?tab=approvals' });
  }
  for (const r of (Array.isArray(requests) ? requests : []).filter((x: any) => x.status === 'submitted')) {
    const people = (r.lines || []).reduce((a: number, ln: any) => a + (Number(ln.quantity) || 0), 0);
    out.push({ key: 'w' + r.id, kind: 'workforce', project: pn(r.projectId), title: `${pn(r.projectId)} — ${r.workArea || 'workforce request'}`, sub: [r.requestedByName && 'by ' + r.requestedByName, people ? `${people} people` : '', r.requiredDate && 'needed ' + new Date(r.requiredDate + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })].filter(Boolean).join(' · '), since: r.submittedAt, canAct: canManpower, to: '/manpower_con?tab=requests' });
  }
  out.sort((a, b) => String(a.since || '').localeCompare(String(b.since || '')));
  return out;
}
