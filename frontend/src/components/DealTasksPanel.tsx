import { useEffect, useMemo, useState } from 'react';
import { askDeleteReason } from '../data/deleteReason';
import { isLogClosed, useLogStatuses } from '../data/logStatuses';
import { api } from '../api';
import { useApp } from '../AppContext';
import { DraftScope, SaveBar } from '../autosave';
import { NewTaskDrawer } from './NewTaskDrawer';
import { RequestLogTaskDrawer } from './RequestLogTaskDrawer';
import { askCompletionNote } from './CompletionNote';
import { logTaskDetails, logTaskTitle, type Task } from '../data/tasks';
import { Skeleton } from './Skeleton';
import { todayISO } from '../data/localDate';

const input: React.CSSProperties = {
  boxSizing: 'border-box', padding: '8px 10px', borderRadius: 8,
  border: '1px solid rgba(var(--rgb-shade), 0.12)', background: 'var(--surface)', fontSize: 12.5,
  fontFamily: 'inherit', color: 'var(--ink)', outline: 'none',
};

const NOTE_FIELDS: (keyof Task)[] = ['resolution'];
/** Labels are free tags on the task -- this one records which pipeline stage it was filed under. */
const SECTION_PREFIX = 'section:';

/**
 * Action items tied to this lead, one list per pipeline stage -- a lead
 * passes through several sections before it's won, and a follow-up made
 * sense for "Virtual F2F meeting" doesn't belong mixed in with one from
 * "Proposal Sent". Same underlying task log as the Full Details tab
 * elsewhere (filtered to this card's id as its "project"), tagged by stage
 * via its labels, so nothing new had to be built on the backend.
 */
export function DealTasksPanel({
  dealId, dealName, currentStageName, stages, openTaskId, addNonce,
}: {
  dealId: string;
  dealName: string;
  currentStageName: string;
  /** Every stage name the lead could have a task filed under -- the picker's options. */
  stages: string[];
  /** A task to open as soon as it's loaded -- e.g. one just converted from a note. */
  openTaskId?: string | null;
  /** Bumped by the lead header's "+ Task" button: opens the new-task form. */
  addNonce?: number;
}) {
  const statuses = useLogStatuses();
  const { toast } = useApp();
  // Opens over the lead, so reading a task never takes you out of the CRM.
  const [openId, setOpenId] = useState<string | null>(null);
  // A task made moments ago (from a note, or "+ Add task") opens in full, where files, labels and a checklist go.
  const [pendingOpen, setPendingOpen] = useState<string | null>(openTaskId || null);
  useEffect(() => { if (openTaskId) setPendingOpen(openTaskId); }, [openTaskId]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  useEffect(() => { if (addNonce) setAdding(true); }, [addNonce]);
  const [showClosed, setShowClosed] = useState(false);
  const [openNotes, setOpenNotes] = useState<Record<string, boolean>>({});

  const load = () => {
    setLoading(true);
    api.tasks.list(undefined, dealId, { slim: true })
      .then((r: any) => setTasks(Array.isArray(r) ? r : []))
      .catch(() => { })
      .finally(() => setLoading(false));
  };
  useEffect(load, [dealId]);
  useEffect(() => {
    if (pendingOpen && tasks.some((t) => t.id === pendingOpen)) { setOpenId(pendingOpen); setPendingOpen(null); }
  }, [pendingOpen, tasks]);

  const sectionOf = (t: Task) => (t.labels || []).find((l) => l.startsWith(SECTION_PREFIX))?.slice(SECTION_PREFIX.length) || 'Other';

  const setStatus = async (t: Task, status: string) => {
    // Marking it complete says what was done.
    const completionNote = isLogClosed(status) && !isLogClosed(t.status) ? await askCompletionNote(logTaskTitle(t)) : undefined;
    if (completionNote === null) return;
    setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, status: status as Task['status'] } : x)));
    api.tasks.update(t.id, { status, dateClosed: isLogClosed(status) ? todayISO() : '', ...(completionNote ? { completionNote } : {}) })
      .catch((e: Error) => { toast('⚠ ' + (e.message || 'Not saved')); load(); });
  };

  const remove = (t: Task) => {
    const reason = askDeleteReason(t.subject || '');
    if (!reason) return;
    setTasks((prev) => prev.filter((x) => x.id !== t.id));
    api.tasks.remove(t.id, reason).catch(() => load());
  };

  const toggleNotes = (id: string) => setOpenNotes((prev) => ({ ...prev, [id]: !prev[id] }));
  const putTask = (res: Task) => setTasks((prev) => prev.map((x) => (x.id === res.id ? res : x)));

  const visible = tasks.filter((t) => showClosed || !isLogClosed(t.status));

  // Grouped by section, in the order the lead actually moves through the
  // board -- current stage first, everything else after, "Other" last.
  const grouped = useMemo(() => {
    const bySection = new Map<string, Task[]>();
    for (const t of visible) {
      const key = sectionOf(t);
      if (!bySection.has(key)) bySection.set(key, []);
      bySection.get(key)!.push(t);
    }
    const order = [currentStageName, ...stages.filter((s) => s !== currentStageName), 'Other'];
    return order
      .filter((s) => bySection.has(s))
      .map((s) => ({ section: s, tasks: bySection.get(s)! }));
  }, [visible, stages, currentStageName]);

  return (
    <div style={{ padding: '18px 20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4, flexWrap: 'wrap', gap: 8 }}>
        <div>
          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Tasks for {dealName}</div>
          <div style={{ fontSize: 11.5, color: 'var(--c-9aa39d)', marginTop: 2 }}>Each section of the pipeline keeps its own list.</div>
        </div>
        <div onClick={() => setAdding(true)} style={{ padding: '9px 16px', borderRadius: 999, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', background: 'var(--forest)', color: 'white', flexShrink: 0 }}>
          + Add task
        </div>
      </div>

      {openId && tasks.find((x) => x.id === openId) && (
        <RequestLogTaskDrawer
          task={tasks.find((x) => x.id === openId)!}
          allLabels={Array.from(new Set(tasks.flatMap((x) => x.labels ?? []))).sort()}
          zIndex={210}
          onClose={() => setOpenId(null)}
          onChanged={(res) => setTasks((prev) => prev.map((x) => (x.id === res.id ? res : x)))}
          onDeleted={(id) => setTasks((prev) => prev.filter((x) => x.id !== id))}
        />
      )}

      {adding && (
        <NewTaskDrawer
          onClose={() => setAdding(false)}
          onCreated={(c) => { if (c?.task?.id) setPendingOpen(c.task.id); load(); }}
          fixedProject={{ id: dealId, name: dealName }}
          sections={stages}
          defaultSection={currentStageName}
        />
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8, marginTop: 14 }}>
        <span onClick={() => setShowClosed((v) => !v)} style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', cursor: 'pointer' }}>{showClosed ? 'Hide closed' : 'Show closed'}</span>
      </div>

      {loading ? (
        <Skeleton label="Loading…" />
      ) : grouped.length === 0 ? (
        <div style={{ fontSize: 12, color: 'var(--c-9aa39d)', fontStyle: 'italic' }}>No tasks on this lead yet.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {grouped.map(({ section: sec, tasks: secTasks }) => (
            <div key={sec}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                <span style={{ fontSize: 10.5, fontWeight: 700, color: sec === currentStageName ? 'var(--forest)' : 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{sec}</span>
                <span style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--c-9aa39d)', background: 'var(--c-efede8)', padding: '1px 7px', borderRadius: 999 }}>{secTasks.length}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {secTasks.map((t) => (
                  <div key={t.id} style={{ background: 'var(--surface)', border: '1px solid rgba(var(--rgb-shade), 0.06)', borderRadius: 10, opacity: isLogClosed(t.status) ? 0.6 : 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', flexWrap: 'wrap' }}>
                      <div onClick={() => setOpenId(t.id)} style={{ flex: '1 1 200px', minWidth: 0, cursor: 'pointer' }}>
                        <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink)', textDecoration: isLogClosed(t.status) ? 'line-through' : 'none' }}>{logTaskTitle(t)}</div>
                        {logTaskDetails(t) && (
                          <div style={{ fontSize: 11.5, color: 'var(--c-5c6b65)', lineHeight: 1.45, whiteSpace: 'pre-wrap', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{logTaskDetails(t)}</div>
                        )}
                        <div style={{ fontSize: 11, color: 'var(--muted)' }}>{t.assignedTo || 'Unassigned'}{t.dueDate ? ` · Due ${t.dueDate}` : ''}</div>
                      </div>
                      <select value={t.status} onChange={(e) => setStatus(t, e.target.value)} style={{ ...input, width: 'auto', padding: '5px 8px', fontSize: 11.5 }}>
                        {[...statuses.map((s) => s.name), ...(statuses.some((s) => s.name === t.status) || !t.status ? [] : [t.status])].map((s) => <option key={s}>{s}</option>)}
                      </select>
                      <span onClick={() => toggleNotes(t.id)} style={{ fontSize: 11, fontWeight: 700, color: t.resolution ? 'var(--forest)' : 'var(--muted)', cursor: 'pointer' }}>
                        {openNotes[t.id] ? 'Hide notes' : t.resolution ? 'Notes' : '+ Notes'}
                      </span>
                      <span onClick={() => remove(t)} style={{ fontSize: 11, fontWeight: 700, color: '#8E2E0A', cursor: 'pointer' }}>Remove</span>
                    </div>
                    {openNotes[t.id] && (
                      <DraftScope key={'notes' + t.id} record={t} fields={NOTE_FIELDS} label="task notes"
                        save={(changes) => api.tasks.update(t.id, changes) as Promise<Task>} onSaved={putTask}>
                        {({ draft, set, auto }) => (
                          <div style={{ padding: '0 12px 10px', display: 'grid', gap: 6 }}>
                            <textarea
                              value={draft.resolution || ''}
                              onChange={(e) => set({ resolution: e.target.value })}
                              placeholder="Notes on this task…"
                              rows={2}
                              style={{ ...input, width: '100%', resize: 'vertical', lineHeight: 1.5 }}
                            />
                            <SaveBar auto={auto} />
                          </div>
                        )}
                      </DraftScope>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
