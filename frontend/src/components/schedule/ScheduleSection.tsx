import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api';
import { useApp } from '../../AppContext';
import {
  LINK_LABEL, LINK_TYPES, TASK_TYPES, TASK_TYPE_LABEL, actualConflict, addDays, cleanDay, daysBetween,
  earliestStart, isMilestone, linksOf, logActuals, relinkOnDeactivate, type TaskLink,
} from '../../data/scheduleLinks';
import { TagPicker } from '../TagPicker';

const label = (t: string, hint?: string) => (
  <div title={hint} style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.09em', color: 'var(--muted)', marginBottom: 5 }}>{t}</div>
);
const input: React.CSSProperties = { width: '100%', padding: '7px 9px', border: '1px solid rgba(var(--rgb-shade), 0.14)', borderRadius: 8, fontFamily: 'inherit', fontSize: 12.5, background: 'var(--surface)', color: 'var(--ink)', boxSizing: 'border-box' };
const chip: React.CSSProperties = { padding: '5px 10px', borderRadius: 8, border: '1px solid rgba(var(--rgb-shade), 0.16)', background: 'var(--surface)', fontFamily: 'inherit', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', color: 'var(--ink)' };
const fmt = (d?: string | null) => (d ? new Date(d + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—');

/**
 * Nov 28 deck (slides 42, 44-46): a schedule task's type, dates, links to the
 * tasks before it (End→Start, Start→Start, End→End, with lag), projected vs
 * actual dates (from the team and the daily log), who sees it, and taking it
 * off the Gantt.
 */
export function ScheduleSection({ draft, tasks, canManage, set, onReload }: {
  draft: any;
  tasks: any[];
  canManage: boolean;
  set: (patch: any) => void;
  onReload?: () => void;
}) {
  const { toast } = useApp();
  const links = linksOf(draft);
  const others = useMemo(() => tasks.filter((t) => t.id !== draft.id && t.projectId === draft.projectId && !t.archivedAt), [tasks, draft.id, draft.projectId]);
  const titleOf = (id: string) => tasks.find((t) => t.id === id)?.title || 'A task that is gone';
  const setLinks = (deps: TaskLink[]) => set({ deps, dependsOn: deps.map((l) => l.id) });
  const start = cleanDay(draft.startDate), end = cleanDay(draft.endDate) || cleanDay(draft.dueDate);
  const projected = earliestStart(draft, tasks);
  const milestone = isMilestone(draft);

  // The daily logs' dates for this task (filed logs that name it).
  const [logs, setLogs] = useState<any[] | null>(null);
  useEffect(() => {
    if (draft.projectId == null) return;
    let live = true;
    api.dailyLogs.list({ projectId: Number(draft.projectId) }).then((r: any) => { if (live) setLogs(Array.isArray(r) ? r : []); }).catch(() => live && setLogs([]));
    return () => { live = false; };
  }, [draft.projectId]);
  const fromLog = logs ? logActuals(logs, draft.title) : { start: null, end: null };
  const clash = actualConflict({ start: draft.actualStart, end: draft.actualEnd }, fromLog, draft.actualPick);
  const pick = (k: 'start' | 'end', which: 'log' | 'internal') => {
    const mine = k === 'start' ? draft.actualStart : draft.actualEnd;
    const log = fromLog[k];
    set({ [k === 'start' ? 'actualStart' : 'actualEnd']: which === 'log' ? log : mine, actualPick: { ...(draft.actualPick || {}), [k]: `${mine}|${log}` } });
  };

  // Moving to the projected start keeps the task's length.
  const moveTo = (d: string) => {
    const len = start && end ? Math.max(0, daysBetween(start, end)) : 0;
    set({ startDate: d, endDate: addDays(d, len), dueDate: addDays(d, len) });
  };

  // Taking it off the Gantt: say what the tasks linked to it are linked to instead.
  const [relinking, setRelinking] = useState<{ id: string; deps: TaskLink[] }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const beginDeactivate = () => {
    const plan = relinkOnDeactivate(draft, tasks).map((r) => ({ id: r.id, deps: r.deps }));
    if (!plan.length) { void finishDeactivate([]); return; }
    setRelinking(plan);
  };
  const finishDeactivate = async (plan: { id: string; deps: TaskLink[] }[]) => {
    setBusy(true);
    try {
      await api.projectTasks.deactivate(draft.id, Object.fromEntries(plan.map((p) => [p.id, p.deps])));
      set({ deactivated: true });
      setRelinking(null);
      toast(plan.length ? `Taken off the Gantt — ${plan.length} linked task${plan.length === 1 ? '' : 's'} re-linked` : 'Taken off the Gantt');
      onReload?.();
    } catch (e: any) { toast('⚠ ' + (e?.message || 'Could not deactivate')); } finally { setBusy(false); }
  };
  const reactivate = async () => {
    setBusy(true);
    try {
      const r = await api.projectTasks.reactivate(draft.id);
      set({ deactivated: false });
      toast(r.restored.length ? `Back on the Gantt — ${r.restored.length} task${r.restored.length === 1 ? '' : 's'} got their original links back` : 'Back on the Gantt');
      onReload?.();
    } catch (e: any) { toast('⚠ ' + (e?.message || 'Could not reactivate')); } finally { setBusy(false); }
  };

  const linkRow = (l: TaskLink, i: number, list: TaskLink[], onChange: (next: TaskLink[]) => void, selfId: string) => (
    <div key={l.id + i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 112px 64px 26px', gap: 6, marginBottom: 6 }}>
      <select aria-label="Predecessor" disabled={!canManage} value={l.id} style={input} onChange={(e) => onChange(list.map((x, j) => (j === i ? { ...x, id: e.target.value } : x)))}>
        {!tasks.some((t) => t.id === l.id) && <option value={l.id}>{titleOf(l.id)}</option>}
        {tasks.filter((t) => t.id !== selfId && t.projectId === draft.projectId).map((t) => (
          <option key={t.id} value={t.id} disabled={t.id !== l.id && list.some((x) => x.id === t.id)}>{t.title}{t.deactivated ? ' (off the Gantt)' : ''}</option>
        ))}
      </select>
      <select aria-label="Link type" disabled={!canManage} value={l.type} style={input} onChange={(e) => onChange(list.map((x, j) => (j === i ? { ...x, type: e.target.value as TaskLink['type'] } : x)))}>
        {LINK_TYPES.map((k) => <option key={k} value={k}>{LINK_LABEL[k]}</option>)}
      </select>
      <input aria-label="Lag days" title="Lag: how many days later (e.g. End +5 → Start)" disabled={!canManage} type="number" value={l.lag} style={input}
        onChange={(e) => onChange(list.map((x, j) => (j === i ? { ...x, lag: Math.round(Number(e.target.value) || 0) } : x)))} />
      <button type="button" aria-label="Remove link" disabled={!canManage} onClick={() => onChange(list.filter((_, j) => j !== i))} style={{ ...chip, padding: 0 }}>×</button>
    </div>
  );

  return (
    <div style={{ padding: '16px 22px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--ink)' }}>Schedule</div>
        {canManage && (draft.deactivated
          ? <button type="button" disabled={busy} style={chip} onClick={reactivate}>↺ Put back on the Gantt</button>
          : <button type="button" disabled={busy} style={chip} onClick={beginDeactivate} title="Keeps it in the task list but takes it off the Gantt chart">Deactivate</button>)}
      </div>
      {draft.deactivated && (
        <div style={{ fontSize: 11.5, background: 'var(--amber-light)', borderRadius: 8, padding: '7px 10px', marginBottom: 10 }}>
          Deactivated — it stays in the list but isn’t on the Gantt. Putting it back restores the links the other tasks had to it.
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <div style={{ gridColumn: '1 / -1' }}>
          {label('Type')}
          <select aria-label="Task type" disabled={!canManage} value={draft.taskType || ''} style={input} onChange={(e) => set({ taskType: e.target.value || null })}>
            <option value="">Ordinary task</option>
            {TASK_TYPES.map((k) => <option key={k} value={k}>{TASK_TYPE_LABEL[k]}</option>)}
          </select>
          {draft.taskType === 'unscheduled' && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>Added after construction started.</div>}
        </div>
        <div>
          {label(milestone ? 'Date' : 'Projected start')}
          <input type="date" aria-label="Projected start" disabled={!canManage} value={start || ''} style={input}
            onChange={(e) => set(milestone ? { startDate: e.target.value, endDate: e.target.value, dueDate: e.target.value } : { startDate: e.target.value })} />
        </div>
        {!milestone && (
          <div>
            {label('Projected end')}
            <input type="date" aria-label="Projected end" disabled={!canManage} value={cleanDay(draft.endDate) || ''} style={input}
              onChange={(e) => set({ endDate: e.target.value, ...(draft.dueDate ? {} : { dueDate: e.target.value }) })} />
          </div>
        )}
      </div>
      {projected && start && projected > start && (
        <div style={{ fontSize: 11.5, marginTop: 8, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>⚠ Its links say it can’t start before <b>{fmt(projected)}</b>.</span>
          {canManage && <button type="button" style={chip} onClick={() => moveTo(projected)}>Move it to {fmt(projected)}</button>}
        </div>
      )}

      <div style={{ marginTop: 12 }}>
        {label('Predecessors', 'The tasks this one waits on, and how')}
        {links.length === 0 && <div style={{ fontSize: 11.5, color: 'var(--muted)', marginBottom: 6 }}>None — it doesn’t wait on another task.</div>}
        {links.map((l, i) => linkRow(l, i, links, setLinks, draft.id))}
        {canManage && others.length > 0 && (
          <button type="button" style={chip} onClick={() => {
            const next = others.find((t) => !links.some((l) => l.id === t.id));
            if (next) setLinks([...links, { id: next.id, type: 'FS', lag: 0 }]);
          }}>+ Add predecessor</button>
        )}
      </div>

      <div style={{ marginTop: 14, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <div>
          {label('Actual start', 'From the internal team; the daily log is shown under it')}
          <input type="date" aria-label="Actual start" disabled={!canManage} value={draft.actualStart || ''} style={input} onChange={(e) => set({ actualStart: e.target.value || null })} />
          {fromLog.start && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 3 }}>Daily log: {fmt(fromLog.start)}</div>}
        </div>
        <div>
          {label('Actual end')}
          <input type="date" aria-label="Actual end" disabled={!canManage} value={draft.actualEnd || ''} style={input} onChange={(e) => set({ actualEnd: e.target.value || null })} />
          {fromLog.end && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 3 }}>Daily log: {fmt(fromLog.end)}</div>}
        </div>
      </div>
      {clash.map((k) => (
        <div key={k} role="alert" style={{ fontSize: 11.5, background: 'var(--amber-light)', borderRadius: 8, padding: '8px 10px', marginTop: 8 }}>
          The daily log and the team disagree on the actual {k}: log <b>{fmt(fromLog[k])}</b>, team <b>{fmt(k === 'start' ? draft.actualStart : draft.actualEnd)}</b>. Which one?
          {canManage && (
            <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
              <button type="button" style={chip} onClick={() => pick(k, 'log')}>Use the daily log</button>
              <button type="button" style={chip} onClick={() => pick(k, 'internal')}>Keep the team’s date</button>
            </div>
          )}
        </div>
      ))}

      <div style={{ marginTop: 14 }}>
        <TagPicker leadOnlyAccess tags={draft.tags ?? []} disabled={!canManage} onChange={(tags) => set({ tags })} />
      </div>

      {relinking && (
        <div role="dialog" aria-label="Re-link tasks" className="side-overlay" onClick={() => !busy && setRelinking(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(var(--rgb-shade), 0.45)', zIndex: 200, display: 'grid', placeItems: 'center', padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface)', borderRadius: 14, padding: 20, width: 'min(560px, 100%)', maxHeight: '86vh', overflowY: 'auto', boxShadow: '0 24px 60px rgba(var(--rgb-shade), 0.3)' }}>
            <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 4 }}>Take “{draft.title}” off the Gantt</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 12 }}>
              These tasks are linked to it. Choose what each one waits on instead — we’ve linked them to what came before it. Putting it back restores their original links.
            </div>
            {relinking.map((r) => (
              <div key={r.id} style={{ marginBottom: 12, paddingBottom: 10, borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>{titleOf(r.id)}</div>
                {r.deps.length === 0 && <div style={{ fontSize: 11.5, color: 'var(--muted)', marginBottom: 6 }}>No predecessor.</div>}
                {r.deps.map((l, i) => linkRow(l, i, r.deps, (next) => setRelinking((cur) => cur!.map((x) => (x.id === r.id ? { ...x, deps: next } : x))), r.id))}
                <button type="button" style={chip} onClick={() => {
                  const next = tasks.find((t) => t.id !== r.id && t.id !== draft.id && t.projectId === draft.projectId && !r.deps.some((l) => l.id === t.id));
                  if (next) setRelinking((cur) => cur!.map((x) => (x.id === r.id ? { ...x, deps: [...x.deps, { id: next.id, type: 'FS', lag: 0 }] } : x)));
                }}>+ Add predecessor</button>
              </div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" style={chip} disabled={busy} onClick={() => setRelinking(null)}>Cancel</button>
              <button type="button" disabled={busy} onClick={() => finishDeactivate(relinking)} style={{ ...chip, background: 'var(--forest)', color: '#fff', borderColor: 'var(--forest)' }}>Deactivate and re-link</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
