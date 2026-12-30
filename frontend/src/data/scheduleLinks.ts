/**
 * Nov 28 deck (slides 42, 44-46): how schedule tasks link and move.
 *
 * - A link says which task comes first and how: FS (finish to start: when the
 *   previous ends the next starts), SS (start to start) or FF (finish to
 *   finish), with a lag in days (FS +5 = starts five days after it ends).
 * - A task is a scheduled task, an unscheduled one (added after construction
 *   started), or a progress / inspection milestone.
 * - Deactivating a task keeps it in the list but takes it off the Gantt; the
 *   tasks that hung off it are re-linked, and reactivating it puts their
 *   original links back.
 *
 * Pure: no database, so the service and its spec share it. The frontend copy
 * (data/scheduleLinks.ts) adds the daily-log reading and labels.
 */
export type LinkType = 'FS' | 'SS' | 'FF';
export interface TaskLink { id: string; type: LinkType; lag: number }
export const LINK_TYPES: LinkType[] = ['FS', 'SS', 'FF'];
export const TASK_TYPES = ['scheduled', 'unscheduled', 'progress', 'inspection'] as const;
export type TaskType = typeof TASK_TYPES[number];
/** Links a task had before a predecessor was deactivated, and which one. */
export interface SavedLinks { by: string; deps: TaskLink[] }

const MAX_LINKS = 30;
const MAX_LAG = 3650;

/** A clean list of links: known types, whole-day lag, no self-link or repeats. */
export function cleanLinks(raw: unknown, selfId?: string): TaskLink[] {
  if (!Array.isArray(raw)) return [];
  const out: TaskLink[] = [];
  for (const r of raw) {
    const id = String((typeof r === 'string' ? r : (r as any)?.id) ?? '').trim().slice(0, 64);
    if (!id || id === selfId || out.some((x) => x.id === id)) continue;
    const t = String((r as any)?.type || 'FS').toUpperCase();
    const type: LinkType = (LINK_TYPES as string[]).includes(t) ? (t as LinkType) : 'FS';
    const n = Math.round(Number((r as any)?.lag) || 0);
    out.push({ id, type, lag: Math.max(-MAX_LAG, Math.min(MAX_LAG, n)) });
    if (out.length >= MAX_LINKS) break;
  }
  return out;
}

/** A task's links: the typed ones, or the old id-only list read as finish-to-start. */
export function linksOf(t: { deps?: unknown; dependsOn?: unknown; id?: string }): TaskLink[] {
  const typed = cleanLinks(t.deps, t.id);
  return typed.length || Array.isArray(t.deps) ? typed : cleanLinks(t.dependsOn, t.id);
}

export function cleanTaskType(v: unknown): TaskType | null {
  const s = String(v ?? '').trim().toLowerCase();
  return (TASK_TYPES as readonly string[]).includes(s) ? (s as TaskType) : null;
}

export const isMilestone = (t: { taskType?: string | null }) => t.taskType === 'progress' || t.taskType === 'inspection';

/** yyyy-mm-dd, or null. */
export function cleanDay(v: unknown): string | null {
  const s = String(v ?? '').trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

const DAY = 86400000;
const at = (s: string) => Date.parse(s + 'T12:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (s: string, n: number) => iso(at(s) + n * DAY);
export const daysBetween = (a: string, b: string) => Math.round((at(b) - at(a)) / DAY);

interface Dated { id: string; startDate?: string | null; endDate?: string | null; dueDate?: string | null }
const startOf = (t: Dated) => cleanDay(t.startDate) || cleanDay(t.endDate) || cleanDay(t.dueDate);
const endOf = (t: Dated) => cleanDay(t.endDate) || cleanDay(t.dueDate) || cleanDay(t.startDate);

/**
 * The earliest the links allow this task to start (projected), or null when
 * none of its predecessors has dates. Its length is kept: an FF link moves the
 * start so that the end lands where the link says.
 */
export function earliestStart(task: Dated & { deps?: unknown; dependsOn?: unknown }, all: Dated[]): string | null {
  const s0 = startOf(task), e0 = endOf(task);
  const len = s0 && e0 ? Math.max(0, daysBetween(s0, e0)) : 0;
  let best: string | null = null;
  for (const l of linksOf(task)) {
    const p = all.find((x) => x.id === l.id);
    if (!p) continue;
    const ps = startOf(p), pe = endOf(p);
    let d: string | null = null;
    if (l.type === 'FS' && pe) d = addDays(pe, 1 + l.lag);
    else if (l.type === 'SS' && ps) d = addDays(ps, l.lag);
    else if (l.type === 'FF' && pe) d = addDays(pe, l.lag - len);
    if (d && (!best || d > best)) best = d;
  }
  return best;
}

/**
 * Deactivating `gone`: each task linked to it is re-linked to gone's own
 * predecessors (the link to `gone` swapped for links to what came before it,
 * keeping the type and adding the lags), unless the user chose other links.
 * Returns the new links per dependent, plus the originals to restore later.
 */
export function relinkOnDeactivate(
  gone: { id: string; deps?: unknown; dependsOn?: unknown },
  dependents: { id: string; deps?: unknown; dependsOn?: unknown }[],
  chosen: Record<string, unknown> = {},
): { id: string; deps: TaskLink[]; saved: SavedLinks }[] {
  const before = linksOf(gone);
  return dependents
    .filter((d) => d.id !== gone.id && linksOf(d).some((l) => l.id === gone.id))
    .map((d) => {
      const orig = linksOf(d);
      let deps: TaskLink[];
      if (Object.prototype.hasOwnProperty.call(chosen, d.id)) deps = cleanLinks(chosen[d.id], d.id);
      else {
        const via = orig.find((l) => l.id === gone.id)!;
        const rest = orig.filter((l) => l.id !== gone.id);
        const bridged = before.map((b) => ({ id: b.id, type: via.type, lag: via.lag + b.lag }));
        deps = cleanLinks([...rest, ...bridged], d.id);
      }
      return { id: d.id, deps, saved: { by: gone.id, deps: orig } };
    });
}

/** Reactivating `back`: the tasks re-linked when it went get their original links again. */
export function restoreOnReactivate(
  backId: string,
  rows: { id: string; depsSaved?: SavedLinks | null }[],
): { id: string; deps: TaskLink[] }[] {
  return rows
    .filter((r) => r.depsSaved && r.depsSaved.by === backId)
    .map((r) => ({ id: r.id, deps: cleanLinks(r.depsSaved!.deps, r.id) }));
}

/**
 * Actual dates from two places (slide 42): the internal team and the daily log.
 * They disagree when both are set and differ and nobody has picked one yet.
 */
export function actualConflict(
  internal: { start?: string | null; end?: string | null },
  log: { start?: string | null; end?: string | null },
  picked: { start?: string; end?: string } | null | undefined,
): ('start' | 'end')[] {
  const out: ('start' | 'end')[] = [];
  for (const k of ['start', 'end'] as const) {
    const a = cleanDay(internal[k]), b = cleanDay(log[k]);
    if (a && b && a !== b && picked?.[k] !== `${a}|${b}`) out.push(k);
  }
  return out;
}

/**
 * Actual dates as the daily logs show them: the first and last filed log whose
 * subcontractor work or notes name the task. Drafts and replaced versions don't count.
 */
export function logActuals(logs: { date?: string; status?: string; notes?: string | null; sections?: any }[], title: string): { start: string | null; end: string | null } {
  const name = String(title || '').trim().toLowerCase();
  if (name.length < 4) return { start: null, end: null };
  const days = logs
    .filter((l) => l && l.status !== 'draft' && l.status !== 'superseded' && cleanDay(l.date))
    .filter((l) => {
      const s = l.sections || {};
      const text = [l.notes, ...(s.subs?.rows || []).map((r: any) => r?.work), ...(Array.isArray(s.notes) ? s.notes : []).map((r: any) => r?.text)]
        .filter(Boolean).join('\n').toLowerCase();
      return text.includes(name);
    })
    .map((l) => cleanDay(l.date)!)
    .sort();
  return { start: days[0] ?? null, end: days.length ? days[days.length - 1] : null };
}

export const LINK_LABEL: Record<LinkType, string> = { FS: 'End → Start', SS: 'Start → Start', FF: 'End → End' };
export const TASK_TYPE_LABEL: Record<TaskType, string> = {
  scheduled: 'Scheduled task', unscheduled: 'Unscheduled task', progress: 'Progress milestone', inspection: 'Inspection milestone',
};
