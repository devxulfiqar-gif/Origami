import { ProjectTeam } from '../components/ProjectTeam';
import { unfilledLabel } from '../components/UnfilledRole';
import { useEffect, useMemo, useState } from 'react';
import { ProjectSubcontractors } from '../components/ProjectSubcontractors';
import { RfiLog } from '../components/rfis/Rfis';
import { ProjectPeople } from '../components/ProjectPeople';
import { TaskBoard } from '../components/TaskBoard';
import { HoldBadge } from '../components/ProjectHold';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ProjectFinancials } from '../components/finance/ProjectFinancials';
import { api } from '../api';
import { useApp } from '../AppContext';
import { PRIORITY_ORDER, PRIORITY_STYLE, isTaskDone, statusLabel, subtasksOf, type ProjectTask } from '../data/projectTasks';
import { TaskLinkBadge } from '../components/TaskLinkBadge';
import { PhaseTaskPanel } from '../components/PhaseTaskPanel';
import { TEAM_COLORS } from '../data/projects';
import { Skeleton } from '../components/Skeleton';
import { localISO, todayISO } from '../data/localDate';

const HEADING = 'var(--font-display)';

/** Tokens from the design handoff. */
const INK = '#14081F';
const INK3 = '#756E80';
const MUTED = '#9c96a4';
const PAPER = 'var(--panel)';
const ACCENT = '#5B2BC9';
const SAND = '#EDE3CF';

/** Per-stage dot/bar and checked-text colours, per the handoff. */
const STAGE_COLORS: Record<string, { dot: string; text: string }> = {
  programming: { dot: '#2f6fb0', text: '#2f5f9e' },
  schematic: { dot: '#1f8a72', text: '#2f7a52' },
  dd: { dot: '#6b3fa0', text: '#6b46c1' },
  closeout: { dot: '#1f8a72', text: '#2f7a52' },
};

const STATUS = {
  complete: { label: 'Complete', bg: '#d9efe4', c: '#1f7a52' },
  progress: { label: 'In Progress', bg: '#f4e6cf', c: '#8a5a1e' },
  none: { label: 'Not Started', bg: SAND, c: INK3 },
};

interface Phase { id: string; key: string; name: string; color: string; order: number; hiddenAt?: string | null; category?: 'design' | 'construction' | 'other' }
interface Project {
  id: number; name: string; location: string; contractAmt: string; contractType: string;
  priority: string; typeOfWork: string; estStart: string; duration: string; scope: string;
  referral: string; designPhase?: string;
  holdSince?: string; holdUntil?: string; holdReason?: string;
  highViz?: boolean | null;
}

/**
 * One project's design checklist, opened from a card on the Design board.
 *
 * The checklist is the project's real phase tasks rather than a fixed list, so
 * ticking a box here is the same completion the Phase Board and reports read —
 * there is no separate copy of the truth.
 */
export function DesignProject() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // Opened from Design or from Construction; go back to whichever it was.
  const board = pathname.startsWith('/pm') ? '/pm' : '/design';
  const { toast, can } = useApp();
  const canManage = can('projects', 'manage');

  const [project, setProject] = useState<Project | null>(null);
  const [phases, setPhases] = useState<Phase[]>([]);
  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Filters over the checklist, and the rows picked for a bulk change.
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('All roles');
  const [phaseFilter, setPhaseFilter] = useState<string>('all');
  const [selected, setSelected] = useState<string[]>([]);
  const [view, setView] = useState<'board' | 'list' | 'timeline' | 'dashboard' | 'financials' | 'rfis' | 'subs'>('board');
  const [rfiView, setRfiView] = useState(false);
  const [actionKind, setActionKind] = useState<'tasks' | 'rfis'>('tasks');
  useEffect(() => { api.rfis.access().then((r) => setRfiView(!!r?.view)).catch(() => setRfiView(false)); }, []);
  const [finView, setFinView] = useState(false);
  useEffect(() => { api.finance.access().then((r: any) => setFinView(!!r?.view)).catch(() => setFinView(false)); }, []);
  // List-view-only controls, mirroring a "Main table" toolbar.
  const [personFilter, setPersonFilter] = useState('All people');
  const [sortBy, setSortBy] = useState<'due' | 'priority' | 'title' | 'status'>('due');
  const [groupBy, setGroupBy] = useState<'status' | 'priority' | 'phase' | 'owner'>('status');
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(new Set());
  const [showColumnsMenu, setShowColumnsMenu] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // Which phase keys belong to a Construction-category template -- so the
  // Construction board's own project page shows only its own phases, not the
  // rest of whatever lifecycle template the project happens to be on.
  const [constructionKeys, setConstructionKeys] = useState<Set<string> | null>(null);

  const id = Number(projectId);

  useEffect(() => {
    if (!Number.isFinite(id)) { setError('Unknown project.'); setLoading(false); return; }
    Promise.all([api.projects.get(String(id)), api.projectPhases.board(id)])
      .then(([p, board]: any[]) => {
        setProject(p as Project);
        setPhases((board?.phases ?? []) as Phase[]);
        setTasks((board?.tasks ?? []) as ProjectTask[]);
        // Open on the phase the project is sitting in, falling back to the first.
        const wanted = (p as Project)?.designPhase;
        const list = (board?.phases ?? []) as Phase[];
        setPhaseFilter(list.some((ph) => ph.key === wanted) ? wanted! : list[0]?.key ?? 'all');
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (board !== '/pm') return;
    api.programmeTemplate.list()
      .then((res: any) => {
        const keys = new Set<string>();
        (Array.isArray(res) ? res : [])
          .filter((t: any) => (t.category || 'design') === 'construction')
          .forEach((t: any) => (t.phases || []).forEach((ph: any) => keys.add(ph.key)));
        setConstructionKeys(keys);
      })
      .catch(() => setConstructionKeys(new Set()));
  }, [board]);

  /** Tasks per phase, with the counts the header and tabs need. */
  // Phases hidden on this project (ones it doesn't use) stay off the board unless asked for.
  const [showHidden, setShowHidden] = useState(false);
  const hiddenCount = phases.filter((ph) => ph.hiddenAt).length;
  // Each board shows its own side of the project: Construction the
  // construction phases (GC selection, CA, closeout and any Construction
  // template's), Design everything else. The server tags each phase once.
  const isConstructionPhase = (ph: Phase) => (ph.category ? ph.category === 'construction' : !!constructionKeys?.has(ph.key));
  const scopedPhases = useMemo(
    () => phases.filter((ph) => (board === '/pm' ? isConstructionPhase(ph) : !isConstructionPhase(ph))).filter((ph) => showHidden || !ph.hiddenAt),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [phases, board, constructionKeys, showHidden],
  );
  // Make sure the open phase is one of this board's own -- the initial pick
  // (the project's pinned phase) may sit on the other board.
  useEffect(() => {
    if (phaseFilter === 'all' || !phases.length) return;
    if (scopedPhases.some((ph) => ph.key === phaseFilter)) return;
    setPhaseFilter(scopedPhases[0]?.key ?? 'all');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, scopedPhases]);

  const stages = useMemo(() => scopedPhases.map((ph) => {
    const items = tasks.filter((t) => t.phaseId === ph.id && !t.parentId);
    const done = items.filter((t) => isTaskDone(t)).length;
    const percent = items.length ? Math.round((done / items.length) * 100) : 0;
    const colors = STAGE_COLORS[ph.key] || { dot: ph.color, text: ph.color };
    return {
      ...ph, items, done, percent, colors,
      complete: items.length > 0 && done === items.length,
      status: percent === 100 ? STATUS.complete : percent > 0 ? STATUS.progress : STATUS.none,
    };
  }), [scopedPhases, tasks]);

  const reload = () => api.projectPhases.board(id)
    .then((b: any) => { setPhases((b?.phases ?? []) as Phase[]); setTasks((b?.tasks ?? []) as ProjectTask[]); })
    .catch(() => { });

  // A Construction phase's checklist is only ever seeded from the template at
  // the moment it's adopted onto the project -- a task added to the template
  // afterward otherwise never shows up. Re-adopting (idempotent, skips tasks
  // already there) each time the phase is actually viewed keeps it current.
  useEffect(() => {
    if (board !== '/pm' || phaseFilter === 'all' || !constructionKeys?.has(phaseFilter)) return;
    api.projectPhases.adopt(id, phaseFilter).then(reload).catch(() => { });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, phaseFilter, constructionKeys, id]);

  /** Ticking writes through — the board and reports read the same completion. */
  const toggle = (task: ProjectTask) => {
    if (!canManage) return;
    const next = !isTaskDone(task);
    setTasks((prev) => prev.map((t) => (t.id === task.id
      ? { ...t, completed: next, status: next ? 'Done' : 'In progress' }
      : t)));
    // Only "done or not" is sent: the server picks the status (and keeps a Confirmed task Confirmed).
    api.projectTasks.update(task.id, { completed: next })
      .then((res: any) => { if (res?.id) setTasks((prev) => prev.map((t) => (t.id === res.id ? { ...t, status: res.status, completed: res.completed, sectionId: res.sectionId } : t))); })
      .catch((e: Error) => {
        setTasks((prev) => prev.map((t) => (t.id === task.id ? task : t)));
        toast('⚠ ' + e.message);
      });
  };

  if (loading) return <Skeleton label="Loading project…" />;
  if (error || !project) {
    return (
      <div style={{ padding: '32px 36px', background: PAPER, minHeight: '100%' }}>
        <BackLink onClick={() => navigate(board)} label="Back" />
        <div style={{ marginTop: 20, fontSize: 13, color: '#8E2E0A' }}>{error || 'Project not found.'}</div>
      </div>
    );
  }

  const shownPhases = phaseFilter === 'all' ? stages : stages.filter((s) => s.key === phaseFilter);
  const pool = shownPhases.flatMap((s) => s.items.map((t) => ({ task: t, stage: s })));

  const roleOptions = ['All roles', ...Array.from(new Set(pool.map((r) => r.task.team).filter(Boolean))).sort()];
  const q = query.trim().toLowerCase();
  const filtered = pool.filter(({ task }) =>
    (roleFilter === 'All roles' || task.team === roleFilter)
    && (!q || task.title.toLowerCase().includes(q) || (task.assignee || '').toLowerCase().includes(q)));

  const isDone = (t: ProjectTask) => isTaskDone(t);
  const isProgress = (t: ProjectTask) => !isDone(t) && t.status === 'In progress';
  const today = todayISO();
  const isLate = (t: any) => !isDone(t) && !!t.dueDate && t.dueDate < today;

  const personOptions = ['All people', ...Array.from(new Set(filtered.map((r) => r.task.assignee).filter(Boolean))).sort() as string[]];
  const listRows = filtered.filter((r) => personFilter === 'All people' || r.task.assignee === personFilter);
  const SORT_ORDER: Record<string, number> = Object.fromEntries(PRIORITY_ORDER.map((p, i) => [p, i]));
  const sortRows = (rows: typeof listRows) => [...rows].sort((a, b) => {
    if (sortBy === 'due') return (a.task.dueDate || '9999-99-99').localeCompare(b.task.dueDate || '9999-99-99');
    if (sortBy === 'priority') return (SORT_ORDER[a.task.priority || ''] ?? 4) - (SORT_ORDER[b.task.priority || ''] ?? 4);
    if (sortBy === 'status') return (a.task.status || '').localeCompare(b.task.status || '');
    return a.task.title.localeCompare(b.task.title);
  });
  const listGroups: { key: string; label: string; dot: string; rows: typeof listRows }[] = (() => {
    if (groupBy === 'priority') {
      return [...PRIORITY_ORDER, 'No priority'].map((p) => ({
        key: p, label: p, dot: p === 'No priority' ? '#C9BFA8' : PRIORITY_DOT[p]?.c || '#9c96a4',
        rows: sortRows(listRows.filter((r) => (r.task.priority || 'No priority') === p)),
      })).filter((g) => g.rows.length);
    }
    if (groupBy === 'phase') {
      return shownPhases.map((s) => ({
        key: s.key, label: s.name, dot: s.colors?.dot || ACCENT,
        rows: sortRows(listRows.filter((r) => r.stage.key === s.key)),
      })).filter((g) => g.rows.length);
    }
    if (groupBy === 'owner') {
      const owners = Array.from(new Set(listRows.map((r) => r.task.assignee || 'Unassigned'))).sort();
      return owners.map((o) => ({
        key: o, label: o, dot: '#9c96a4',
        rows: sortRows(listRows.filter((r) => (r.task.assignee || 'Unassigned') === o)),
      }));
    }
    return LIST_GROUPS.map((g) => ({
      key: g.key, label: g.label, dot: g.dot,
      rows: sortRows(listRows.filter((r) => g.match(r.task))),
    })).filter((g) => g.rows.length);
  })();
  const lateCount = filtered.filter((r) => isLate(r.task)).length;
  /** Working days a task should take, from the programme template. */
  const targetOf = (t: any) => Number(t.targetDays) || 0;
  const plannedDays = filtered.reduce((a, r) => a + targetOf(r.task), 0);
  const doneDays = filtered.filter((r) => isDone(r.task)).reduce((a, r) => a + targetOf(r.task), 0);
  const doneCount = filtered.filter((r) => isDone(r.task)).length;
  const progCount = filtered.filter((r) => isProgress(r.task)).length;
  const openCount = filtered.length - doneCount - progCount;
  const total = filtered.length;
  const donePct = total ? Math.round((doneCount / total) * 100) : 0;
  const progPct = total ? Math.round((progCount / total) * 100) : 0;

  const heading = phaseFilter === 'all'
    ? 'All phases'
    : stages.find((s) => s.key === phaseFilter)?.name || 'Phase';

  const COLUMNS = [
    { key: 'open', label: 'Not started', dot: '#C9BFA8', match: (t: ProjectTask) => !isDone(t) && !isProgress(t), emptyText: 'Nothing waiting to start.' },
    { key: 'progress', label: 'In progress', dot: ACCENT, match: isProgress, emptyText: 'Nothing under way.' },
    { key: 'done', label: 'Done', dot: 'var(--c-16a34a)', match: isDone, emptyText: 'Nothing finished yet.' },
  ];

  const selCount = selected.length;
  const toggleSelect = (taskId: string) =>
    setSelected((prev) => (prev.includes(taskId) ? prev.filter((x) => x !== taskId) : [...prev, taskId]));

  /** Bulk status change. Applied one row at a time; the board reads the result. */
  const bulk = async (patch: any) => {
    if (!canManage || !selCount) return;
    const ids = [...selected];
    setSelected([]);
    setTasks((prev) => prev.map((t) => (ids.includes(t.id) ? { ...t, ...patch } : t)));
    try {
      for (const taskId of ids) await api.projectTasks.update(taskId, patch);
      toast(`${ids.length} task${ids.length === 1 ? '' : 's'} updated`);
    } catch (e: any) {
      toast('⚠ ' + (e.message || 'Some tasks did not update'));
      reload();
    }
  };

  const pill: React.CSSProperties = {
    height: 40, padding: '0 12px', border: '1px solid rgba(var(--rgb-shade), .14)', borderRadius: 999,
    background: 'var(--surface)', fontSize: 14, color: '#4A4357', cursor: 'pointer', fontFamily: 'inherit', outline: 'none',
  };
  const bulkBtn = (text: string, onClick: () => void, primary = false): React.ReactNode => (
    <div
      onClick={onClick}
      style={{
        height: 34, display: 'flex', alignItems: 'center', padding: '0 14px', borderRadius: 999,
        border: primary ? 'none' : '1px solid rgba(var(--rgb-shade), .14)',
        background: primary ? ACCENT : 'var(--surface)', color: primary ? '#fff' : '#4A4357',
        fontSize: 13, fontWeight: 600, cursor: 'pointer',
      }}
    >{text}</div>
  );

  return (
    <div style={{ background: PAPER, minHeight: '100%', padding: '24px 24px 60px' }}>
      <div>
        <BackLink onClick={() => navigate(board)} label={board === '/pm' ? 'Construction' : 'Design & Preconstruction'} />

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <h1 style={{ fontFamily: HEADING, fontWeight: 700, fontSize: 26, color: INK, margin: 0 }}>{project.name}</h1>
          {/* High Viz: the team decides which projects everyone following High Viz hears about. */}
          {(canManage || project.highViz) && (
            <button type="button" disabled={!canManage} aria-pressed={!!project.highViz}
              title={project.highViz ? 'High Viz — its status changes and task moves go to everyone following High Viz. Click to turn off.' : 'Mark High Viz — its status changes and task moves go to everyone following High Viz'}
              onClick={() => {
                const next = !project.highViz;
                setProject({ ...project, highViz: next });
                api.projects.update(project.id, { highViz: next })
                  .then(() => toast(next ? 'Marked High Viz' : 'No longer High Viz'))
                  .catch((e: Error) => { setProject({ ...project, highViz: !next }); toast('⚠ ' + (e.message || 'Not saved')); });
              }}
              style={{ padding: '5px 12px', borderRadius: 999, fontFamily: 'inherit', fontSize: 11.5, fontWeight: 800, letterSpacing: '0.04em', cursor: canManage ? 'pointer' : 'default',
                border: '1px solid ' + (project.highViz ? '#C2410C' : 'rgba(var(--rgb-shade), .18)'), background: project.highViz ? '#C2410C' : 'var(--surface)', color: project.highViz ? '#fff' : INK3 }}>
              {project.highViz ? '★ HIGH VIZ' : '☆ High Viz'}
            </button>
          )}
          <span onClick={() => navigate(`/planroom?project=${id}`)} title="This project's folder in the Plan & File Room"
            style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 999, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', border: '1px solid rgba(var(--rgb-shade), .14)', background: 'var(--surface)', color: INK }}>
            <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" /></svg>
            Files
          </span>
        </div>
        {project.holdSince && <div style={{ marginTop: 6 }}><HoldBadge project={project} size="md" /></div>}
        {(project.location || project.contractAmt) ? (
          <p style={{ margin: '6px 0 18px', fontSize: 14, color: INK3 }}>
            {[project.location, project.contractAmt].filter(Boolean).join(' · ')}
          </p>
        ) : <div style={{ marginBottom: 18 }} />}

        {/* Phase stepper — the same selection as the Phase filter below it. */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
          {stages.map((s, i) => (
            <div key={s.key} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span
                onClick={() => setPhaseFilter(s.key)}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 13.5, cursor: 'pointer',
                  color: s.key === phaseFilter ? INK : s.complete ? 'var(--c-16a34a)' : MUTED,
                }}
              >
                <span style={{
                  width: 15, height: 15, borderRadius: 999, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 9, background: s.complete ? 'var(--c-16a34a)' : SAND, color: '#fff',
                }}>{s.complete ? '✓' : ''}</span>
                {s.name}
              </span>
              {i < stages.length - 1 && <span style={{ color: '#c9c2d1' }}>›</span>}
            </div>
          ))}
        </div>

        <div style={{ background: 'var(--surface)', border: '1px solid rgba(var(--rgb-shade), .10)', borderRadius: 24, boxShadow: '0 8px 24px rgba(var(--rgb-shade), .06)', overflow: 'hidden' }}>
          <div style={{ padding: '24px 26px 20px', borderBottom: '1px solid rgba(var(--rgb-shade), .08)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 20, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '.12em', textTransform: 'uppercase', color: ACCENT }}>Phase checklist</div>
                <h2 style={{ fontFamily: HEADING, fontWeight: 700, letterSpacing: '-.02em', fontSize: 26, margin: '8px 0 0' }}>{heading}</h2>
                {board === '/pm' && canManage && phaseFilter !== 'all' && (
                  <span
                    onClick={() => api.projectPhases.adopt(id, phaseFilter).then(reload).then(() => toast('Synced with the template')).catch((e: Error) => toast('⚠ ' + e.message))}
                    style={{ display: 'inline-block', marginTop: 8, fontSize: 11.5, fontWeight: 700, color: ACCENT, cursor: 'pointer' }}
                  >↻ Sync from template</span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                <div style={{ fontFamily: HEADING, fontWeight: 700, fontSize: 34, letterSpacing: '-.03em', lineHeight: 1 }}>{donePct}%</div>
                <div style={{ fontSize: 13, color: INK3, paddingBottom: 3 }}>{doneCount} of {total} complete</div>
              </div>
            </div>

            <div style={{ display: 'flex', height: 10, borderRadius: 999, overflow: 'hidden', background: SAND, marginTop: 18 }}>
              <div style={{ background: 'var(--c-16a34a)', transition: 'width .3s ease', width: `${donePct}%` }} />
              <div style={{ background: ACCENT, transition: 'width .3s ease', width: `${progPct}%` }} />
            </div>
            <div style={{ display: 'flex', gap: 18, marginTop: 10, fontSize: 12, color: INK3, flexWrap: 'wrap' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: 999, background: 'var(--c-16a34a)' }} />{doneCount} done</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: 999, background: ACCENT }} />{progCount} in progress</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: 999, background: '#C9BFA8' }} />{openCount} not started</span>
            </div>

            <div style={{ display: 'flex', gap: 18, marginTop: 10, fontSize: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ color: INK3 }}>
                {plannedDays ? <>{doneDays} of {plannedDays} planned days delivered</> : 'No day targets set yet'}
              </span>
              {lateCount > 0 ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 10px', borderRadius: 999, background: '#FBE4E4', color: '#B4232A', fontWeight: 700 }}>
                  {lateCount} past due
                </span>
              ) : (
                <span style={{ color: '#8A8194' }}>Nothing past its due date</span>
              )}
              {!plannedDays && (
                <span style={{ color: '#8A8194' }}>Set them per task in the Programme Template.</span>
              )}
            </div>

            <div style={{ display: 'flex', gap: 6, marginTop: 20, flexWrap: 'wrap' }}>
              {/* Dashboard first; the work views; then a divider before the project's other records (Oct 20). */}
              {([['dashboard', 'Dashboard'], ['board', 'Board'], ['list', 'List'], ['timeline', 'Timeline'], ['|', ''], ['rfis', 'Special Actions'], ['subs', 'People'], ...(finView ? [['financials', 'Financials']] : [])] as [typeof view | '|', string][]).map(([key, label], i) => key === '|'
                ? <span key={'sep' + i} aria-hidden style={{ width: 1, alignSelf: 'stretch', margin: '2px 4px', background: 'rgba(var(--rgb-shade), .18)' }} />
                : (
                <div
                  key={key}
                  onClick={() => setView(key)}
                  style={{
                    padding: '7px 14px', borderRadius: 999, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                    background: view === key ? ACCENT : 'var(--surface)', color: view === key ? '#fff' : '#4A4357',
                    border: '1px solid ' + (view === key ? ACCENT : 'rgba(var(--rgb-shade), .14)'),
                  }}
                >{label}</div>
              ))}
            </div>

            <div style={{ display: view === 'financials' || view === 'rfis' || view === 'subs' ? 'none' : 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, height: 40, padding: '0 14px', border: '1px solid rgba(var(--rgb-shade), .14)', borderRadius: 999, background: PAPER, flex: '1 1 220px', maxWidth: 340 }}>
                <svg width={15} height={15} viewBox="0 0 24 24" fill="none" style={{ stroke: INK3 }} strokeWidth={2} strokeLinecap="round"><circle cx={11} cy={11} r={7} /><path d="m20 20-3.5-3.5" /></svg>
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search tasks"
                  style={{ border: 0, outline: 0, background: 'transparent', fontSize: 14, width: '100%', color: INK, fontFamily: 'inherit' }}
                />
              </div>
              <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} style={pill}>
                {roleOptions.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              <select value={phaseFilter} onChange={(e) => setPhaseFilter(e.target.value)} style={pill}>
                <option value="all">All phases</option>
                {stages.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
              </select>
              {hiddenCount > 0 && (
                <span onClick={() => setShowHidden(!showHidden)} title="Phases this project doesn't use -- hidden from its Phase Board" style={{ fontSize: 13, fontWeight: 600, color: ACCENT, cursor: 'pointer' }}>
                  {showHidden ? `Hide ${hiddenCount} hidden phase${hiddenCount > 1 ? 's' : ''}` : `Show ${hiddenCount} hidden phase${hiddenCount > 1 ? 's' : ''}`}
                </span>
              )}
              <div
                onClick={() => { setQuery(''); setRoleFilter('All roles'); setPhaseFilter('all'); }}
                style={{ height: 40, display: 'flex', alignItems: 'center', padding: '0 16px', border: '1px solid rgba(var(--rgb-shade), .14)', borderRadius: 999, fontSize: 14, fontWeight: 600, color: '#4A4357', cursor: 'pointer' }}
              >Reset</div>
            </div>

            {view === 'list' && (
              <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <select value={personFilter} onChange={(e) => setPersonFilter(e.target.value)} style={pill} title="Person">
                  {personOptions.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value as any)} style={pill} title="Sort">
                  <option value="due">Sort: Due date</option>
                  <option value="priority">Sort: Priority</option>
                  <option value="status">Sort: Status</option>
                  <option value="title">Sort: Task name</option>
                </select>
                <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as any)} style={pill} title="Group by">
                  <option value="status">Group: Status</option>
                  <option value="priority">Group: Priority</option>
                  <option value="phase">Group: Phase</option>
                  <option value="owner">Group: Owner</option>
                </select>
                <div style={{ position: 'relative' }}>
                  <div onClick={() => setShowColumnsMenu((v) => !v)} style={{ ...pill, display: 'flex', alignItems: 'center', position: 'relative', zIndex: 21 }}>Hide columns{hiddenCols.size ? ` (${hiddenCols.size})` : ''}</div>
                  {showColumnsMenu && (<>
                    <div onClick={() => setShowColumnsMenu(false)} style={{ position: 'fixed', inset: 0, zIndex: 19 }} />
                    <div onClick={(e) => e.stopPropagation()} style={{ position: 'absolute', top: 44, left: 0, zIndex: 20, background: 'var(--surface)', border: '1px solid rgba(var(--rgb-shade), .12)', borderRadius: 'var(--r-12)', boxShadow: '0 10px 30px rgba(var(--rgb-shade), .12)', padding: 8, minWidth: 160 }}>
                      {COLUMN_DEFS.map((c) => (
                        <label key={c.key} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', fontSize: 12.5, color: INK, cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={!hiddenCols.has(c.key)}
                            onChange={() => setHiddenCols((prev) => {
                              const next = new Set(prev);
                              next.has(c.key) ? next.delete(c.key) : next.add(c.key);
                              return next;
                            })}
                          />
                          {c.label}
                        </label>
                      ))}
                    </div>
                  </>)}
                </div>
              </div>
            )}
          </div>

          {selCount > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '14px 26px', background: '#F7F3FF', borderBottom: '1px solid #DDD0FF' }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: '#4A1FA0' }}>{selCount} selected</span>
              <div style={{ flex: 1 }} />
              {bulkBtn('Mark complete', () => bulk({ completed: true }), true)}
              {bulkBtn('Move to in progress', () => bulk({ completed: false, status: 'In progress' }))}
              {bulkBtn('Reopen', () => bulk({ completed: false, status: 'Not started' }))}
              <div onClick={() => setSelected([])} style={{ height: 34, display: 'flex', alignItems: 'center', padding: '0 12px', fontSize: 13, fontWeight: 600, color: INK3, cursor: 'pointer' }}>Clear</div>
            </div>
          )}

          {view === 'board' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))', gap: 16, padding: '22px 26px 28px', background: '#F6F0E4' }}>
            {COLUMNS.map((col) => {
              const rows = filtered.filter((r) => col.match(r.task));
              return (
                <div key={col.key} style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 2px 2px' }}>
                    <span style={{ width: 9, height: 9, borderRadius: 999, background: col.dot }} />
                    <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.09em', textTransform: 'uppercase', color: '#4A4357' }}>{col.label}</span>
                    <span style={{ fontSize: 12, fontWeight: 600, color: '#8A8194' }}>{rows.length}</span>
                  </div>

                  {rows.map(({ task, stage }, idx) => {
                    const done = isDone(task);
                    const picked = selected.includes(task.id);
                    const checklist = task.checklist ?? [];
                    const ticked = checklist.filter((c: any) => c.done).length;
                    const overdue = !done && !!task.dueDate && task.dueDate < todayISO();
                    return (
                      <div
                        key={task.id}
                        onClick={() => setSelectedId(task.id)}
                        title="Open the task"
                        style={{
                          position: 'relative', background: 'var(--surface)',
                          border: '1px solid ' + (picked ? ACCENT : 'rgba(var(--rgb-shade), .08)'),
                          boxShadow: picked ? '0 0 0 3px rgba(91,43,201,.12)' : '0 1px 2px rgba(var(--rgb-shade), .05)',
                          borderRadius: 'var(--r-14)', padding: '12px 14px', cursor: 'pointer', transition: 'box-shadow .18s ease, border-color .18s ease',
                        }}
                      >
                        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                          <div
                            onClick={(e) => { e.stopPropagation(); toggle(task); }}
                            role="checkbox"
                            aria-checked={done}
                            title={done ? 'Mark not done' : 'Mark done'}
                            style={{
                              flex: '0 0 auto', width: 20, height: 20, marginTop: 1, borderRadius: 6,
                              border: '1.5px solid ' + (done ? 'var(--c-16a34a)' : 'rgba(var(--rgb-shade), .22)'),
                              background: done ? 'var(--c-16a34a)' : 'transparent',
                              display: 'grid', placeItems: 'center', transition: 'all .15s ease',
                              cursor: canManage ? 'pointer' : 'default',
                            }}
                          >
                            <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" style={{ opacity: done ? 1 : 0 }}><path d="M20 6 9 17l-5-5" /></svg>
                          </div>

                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
                              <span style={{ fontSize: 11, fontWeight: 700, color: '#A79EB4', fontVariantNumeric: 'tabular-nums' }}>{idx + 1}</span>
                              <span style={{ fontFamily: HEADING, fontWeight: 600, fontSize: 15, letterSpacing: '-.01em', lineHeight: 1.25, color: done ? '#8A8194' : INK, textDecoration: done ? 'line-through' : 'none' }}>{task.title}</span>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                              {task.team && (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 22, padding: '0 9px', borderRadius: 999, background: '#F3EFE6', fontSize: 11, fontWeight: 600, color: '#4A4357' }}>
                                  <span style={{ width: 6, height: 6, borderRadius: 999, background: TEAM_COLORS[task.team] || ACCENT }} />{task.team}
                                </span>
                              )}
                              <span style={{ fontSize: 11, fontWeight: 600, color: '#8A8194' }}>{stage.name}</span>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 12, paddingTop: 10, borderTop: '1px solid rgba(var(--rgb-shade), .07)' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                                <span style={{ width: 22, height: 22, borderRadius: 999, background: task.assignee ? '#EDE5FF' : 'var(--c-f0eee9)', color: '#4A1FA0', fontSize: 9.5, fontWeight: 700, display: 'grid', placeItems: 'center', flex: '0 0 auto' }}>
                                  {task.assignee ? initials(task.assignee) : '—'}
                                </span>
                                <span style={{ fontSize: 12, color: task.assignee ? '#4A4357' : unfilledLabel(task.team) ? '#9A5B00' : '#A79EB4', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {task.assignee || unfilledLabel(task.team) || 'Unassigned'}
                                </span>
                              </div>
                              <span style={{ display: 'flex', alignItems: 'center', gap: 8, flex: '0 0 auto' }}>
                                {targetOf(task) > 0 && (
                                  <span
                                    title={(task as any).targetDerived
                                      ? "Derived by splitting the phase's week estimate across its tasks — set a real one in the Programme Template."
                                      : 'Target from the Programme Template'}
                                    style={{ fontSize: 11, fontWeight: 600, color: (task as any).targetDerived ? '#B7AFC4' : '#4A4357', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}
                                  >
                                    {(task as any).targetDerived ? '~' : ''}{targetOf(task)}d
                                  </span>
                                )}
                                <span style={{ fontSize: 11.5, fontWeight: 600, color: overdue ? '#B4232A' : '#8A8194', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                                  {task.dueDate || 'No date'}
                                </span>
                              </span>
                            </div>

                            {checklist.length > 0 && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, fontSize: 11, color: '#8A8194' }}>
                                <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"><path d="M4 5v8a3 3 0 0 0 3 3h11" /><path d="m15 12 4 4-4 4" /></svg>
                                <span>{ticked} of {checklist.length} checklist items</span>
                              </div>
                            )}
                          </div>

                          <div
                            onClick={(e) => { e.stopPropagation(); toggleSelect(task.id); }}
                            title={picked ? 'Remove from selection' : 'Select for a bulk change'}
                            style={{
                              flex: '0 0 auto', width: 16, height: 16, borderRadius: 999, marginTop: 3,
                              border: '1.5px solid ' + (picked ? ACCENT : 'rgba(var(--rgb-shade), .16)'),
                              background: picked ? ACCENT : 'transparent', cursor: 'pointer',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}

                  {rows.length === 0 && (
                    <div style={{ border: '1.5px dashed rgba(var(--rgb-shade), .14)', borderRadius: 'var(--r-14)', padding: '22px 16px', textAlign: 'center', fontSize: 12.5, color: '#8A8194' }}>{col.emptyText}</div>
                  )}
                </div>
              );
            })}
          </div>
          )}

          {view === 'list' && (
            <ListView groups={listGroups} allTasks={tasks} hiddenCols={hiddenCols} onOpen={setSelectedId} isDone={isDone} isLate={isLate} />
          )}

          {view === 'timeline' && (
            <TimelineView stages={shownPhases} filtered={filtered} onOpen={setSelectedId} isDone={isDone} />
          )}

          {view === 'rfis' && project && (
            <div style={{ padding: '18px 26px 28px', display: 'grid', gap: 14 }}>
              {/* Special Actions on this project: its tasks, and its RFIs for those who can see them. */}
              <div style={{ display: 'flex', gap: 6 }}>
                {([['tasks', 'Tasks'], ...(rfiView ? [['rfis', 'RFIs']] : [])] as ['tasks' | 'rfis', string][]).map(([k, label]) => (
                  <button key={k} type="button" onClick={() => setActionKind(k)} style={{ padding: '6px 13px', borderRadius: 999, fontFamily: 'inherit', fontSize: 12, fontWeight: 700, cursor: 'pointer', border: '1px solid ' + (actionKind === k ? INK : 'rgba(var(--rgb-shade), .14)'), background: actionKind === k ? INK : 'var(--surface)', color: actionKind === k ? '#fff' : '#4A4357' }}>{label}</button>
                ))}
              </div>
              {actionKind === 'rfis' && rfiView ? <RfiLog projectId={id} projectName={project.name} compact /> : <TaskBoard projectId={id} />}
            </div>
          )}

          {view === 'subs' && (
            <div style={{ padding: '18px 26px 28px', display: 'grid', gap: 22 }}>
              {project && <ProjectTeam projectId={project.id} />}
              {project && <ProjectPeople projectName={project.name} />}
              <div>
                <h4 style={{ margin: '0 0 10px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)' }}>Subcontracts</h4>
                <ProjectSubcontractors projectId={id} onAddSubcontract={finView ? () => setView('financials') : undefined} />
              </div>
            </div>
          )}

          {view === 'financials' && (
            <div style={{ padding: '18px 26px 28px' }}>
              <ProjectFinancials projectId={id} category={board === '/pm' ? 'construction' : 'design'} />
            </div>
          )}

          {view === 'dashboard' && (
            <DashboardView filtered={filtered} shownPhases={shownPhases} isDone={isDone} isProgress={isProgress} isLate={isLate} />
          )}
        </div>
      </div>

      {selectedId && (() => {
        const t = tasks.find((x) => x.id === selectedId);
        if (!t) return null;
        const ph = phases.find((x) => x.id === t.phaseId);
        return (
          <PhaseTaskPanel
            task={t}
            tasks={tasks}
            phaseName={ph?.name || ''}
            phaseColor={ph?.color || ACCENT}
            onClose={() => setSelectedId(null)}
            onSaved={(next: any) => setTasks((prev) => prev.map((x) => (x.id === next.id ? next : x)))}
            onReload={reload}
          />
        );
      })()}
    </div>
  );
}

const initials = (n: string) => n.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();

const PRIORITY_DOT: Record<string, { bg: string; c: string }> = PRIORITY_STYLE;

const LIST_GROUPS = [
  { key: 'open', label: 'Not started', dot: '#C9BFA8', match: (t: ProjectTask) => !isTaskDone(t) && t.status !== 'In progress' },
  { key: 'progress', label: 'In progress', dot: ACCENT, match: (t: ProjectTask) => !isTaskDone(t) && t.status === 'In progress' },
  { key: 'done', label: 'Done', dot: 'var(--c-16a34a)', match: (t: ProjectTask) => isTaskDone(t) },
];

const COLUMN_DEFS = [
  { key: 'owner', label: 'Owner', width: '140px' },
  { key: 'status', label: 'Status', width: '110px' },
  { key: 'priority', label: 'Priority', width: '100px' },
  { key: 'due', label: 'Due Date', width: '110px' },
  { key: 'phase', label: 'Phase', width: '140px' },
];

/** A "Main table"-style list: rows grouped by the chosen field, one row per task, with its subtasks indented underneath. */
function ListView({ groups, allTasks, hiddenCols, onOpen, isDone, isLate }: {
  groups: { key: string; label: string; dot: string; rows: { task: ProjectTask; stage: any }[] }[];
  allTasks: ProjectTask[];
  hiddenCols: Set<string>;
  onOpen: (id: string) => void;
  isDone: (t: ProjectTask) => boolean;
  isLate: (t: ProjectTask) => boolean;
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setCollapsed((prev) => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });
  const visibleCols = COLUMN_DEFS.filter((c) => !hiddenCols.has(c.key));
  const cols = ['28px', 'minmax(220px,2fr)', ...visibleCols.map((c) => c.width)].join(' ');
  return (
    <div style={{ padding: '18px 26px 28px', background: 'var(--surface)' }}>
      <div style={{ border: '1px solid rgba(var(--rgb-shade), .09)', borderRadius: 'var(--r-14)', overflow: 'hidden' }}>
        <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 8, padding: '9px 14px', background: 'var(--c-f7f3ea)', fontSize: 10.5, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: '#9c96a4' }}>
          <span />
          <span>Task</span>
          {visibleCols.map((c) => <span key={c.key}>{c.label}</span>)}
        </div>
        {groups.map((g) => {
          const rows = g.rows;
          if (!rows.length) return null;
          return (
            <div key={g.key}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 14px', background: 'var(--panel)', borderTop: '1px solid rgba(var(--rgb-shade), .06)' }}>
                <span style={{ width: 8, height: 8, borderRadius: 999, background: g.dot }} />
                <span style={{ fontSize: 11.5, fontWeight: 700, color: INK }}>{g.label}</span>
                <span style={{ fontSize: 11, color: '#9c96a4' }}>{rows.length}</span>
              </div>
              {rows.map(({ task, stage }) => {
                const subs = subtasksOf(allTasks, task.id);
                const open = !collapsed.has(task.id);
                const row = (t: ProjectTask, indent: boolean) => {
                  const pr = t.priority ? PRIORITY_DOT[t.priority] : null;
                  const late = isLate(t);
                  return (
                    <div
                      key={t.id}
                      onClick={() => onOpen(t.id)}
                      style={{ display: 'grid', gridTemplateColumns: cols, gap: 8, alignItems: 'center', padding: '9px 14px', borderTop: '1px solid rgba(var(--rgb-shade), .05)', cursor: 'pointer', background: indent ? '#FBFAF6' : 'transparent' }}
                    >
                      <span style={{ width: 16, height: 16, borderRadius: 5, border: '1.5px solid ' + (isDone(t) ? 'var(--c-16a34a)' : 'rgba(var(--rgb-shade), .2)'), background: isDone(t) ? 'var(--c-16a34a)' : 'transparent' }} />
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, paddingLeft: indent ? 20 : 0 }}>
                        {!indent && subs.length > 0 && (
                          <span
                            onClick={(e) => { e.stopPropagation(); toggle(t.id); }}
                            style={{ fontSize: 10, color: '#9c96a4', cursor: 'pointer', flex: '0 0 auto', transform: open ? 'rotate(90deg)' : 'none', transition: 'transform .12s ease' }}
                          >▶</span>
                        )}
                        <span style={{ fontSize: indent ? 12 : 13, fontWeight: indent ? 500 : 600, color: indent ? '#4A4357' : INK, textDecoration: isDone(t) ? 'line-through' : 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</span>
                        {!indent && subs.length > 0 && <TaskLinkBadge kind="P" text={`${subs.filter((s) => isDone(s)).length}/${subs.length}`} title="Parent task: subtasks done" />}
                      </span>
                      {visibleCols.map((c) => {
                        if (c.key === 'owner') return (
                          <span key={c.key} style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                            <span style={{ width: 18, height: 18, borderRadius: 999, background: t.assignee ? '#EDE5FF' : 'var(--c-f0eee9)', color: '#4A1FA0', fontSize: 8.5, fontWeight: 700, display: 'grid', placeItems: 'center', flex: '0 0 auto' }}>
                              {t.assignee ? initials(t.assignee) : '—'}
                            </span>
                            <span style={{ fontSize: 11.5, color: t.assignee ? '#4A4357' : unfilledLabel(t.team) ? '#9A5B00' : '#4A4357', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.assignee || unfilledLabel(t.team) || 'Unassigned'}</span>
                          </span>
                        );
                        if (c.key === 'status') return (
                          <span key={c.key} style={{ display: 'inline-flex', width: 'fit-content', alignItems: 'center', height: 20, padding: '0 9px', borderRadius: 999, background: (STATUS as any)[isTaskDone(t) ? 'complete' : t.status === 'In progress' ? 'progress' : 'none'].bg, color: (STATUS as any)[isTaskDone(t) ? 'complete' : t.status === 'In progress' ? 'progress' : 'none'].c, fontSize: 10.5, fontWeight: 700 }}>
                            {statusLabel(t.status || 'Not started')}
                          </span>
                        );
                        if (c.key === 'priority') return pr ? (
                          <span key={c.key} style={{ display: 'inline-flex', width: 'fit-content', alignItems: 'center', height: 20, padding: '0 9px', borderRadius: 999, background: pr.bg, color: pr.c, fontSize: 10.5, fontWeight: 700 }}>{t.priority}</span>
                        ) : <span key={c.key} style={{ fontSize: 11, color: '#C9C2D1' }}>—</span>;
                        if (c.key === 'due') return (
                          <span key={c.key} style={{ fontSize: 11.5, fontWeight: 600, color: late ? '#B4232A' : '#8A8194' }}>{t.dueDate || '—'}</span>
                        );
                        return (
                          <span key={c.key} style={{ fontSize: 11, fontWeight: 600, color: '#8A8194', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {indent ? <>Subtask of <span style={{ color: '#4A4357' }}>{task.title}</span></> : stage.name}
                          </span>
                        );
                      })}
                    </div>
                  );
                };
                return (
                  <div key={task.id}>
                    {row(task, false)}
                    {open && subs.map((s) => row(s, true))}
                  </div>
                );
              })}
            </div>
          );
        })}
        {!groups.some((g) => g.rows.length) && <div style={{ padding: '22px 14px', textAlign: 'center', fontSize: 12.5, color: '#8A8194' }}>No tasks match the current filters.</div>}
      </div>
    </div>
  );
}

const parseDate = (s?: string | null) => (s ? new Date(s + 'T00:00:00') : null);
const fmtDay = (d: Date) => localISO(d);

/** A read-only Gantt: rows grouped by phase, bars from Start Date to Due Date. */
function TimelineView({ stages, filtered, onOpen, isDone }: {
  stages: any[];
  filtered: { task: ProjectTask; stage: any }[];
  onOpen: (id: string) => void;
  isDone: (t: ProjectTask) => boolean;
}) {
  const dayWidth = 28;
  const rowHeight = 32;

  const ranges = filtered.map(({ task, stage }) => {
    const due = parseDate(task.dueDate);
    const start = parseDate(task.startDate);
    if (!due && !start) return { task, stage, start: null as Date | null, end: null as Date | null };
    const s = start || due!;
    const e = due || start!;
    return { task, stage, start: s <= e ? s : e, end: e >= s ? e : s };
  });
  const dated = ranges.filter((r): r is { task: ProjectTask; stage: any; start: Date; end: Date } => !!r.start && !!r.end);
  const undatedCount = ranges.length - dated.length;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let rangeStart = new Date(today); rangeStart.setDate(rangeStart.getDate() - 14);
  let rangeEnd = new Date(today); rangeEnd.setDate(rangeEnd.getDate() + 28);
  dated.forEach((r) => {
    if (r.start < rangeStart) rangeStart = new Date(r.start);
    if (r.end > rangeEnd) rangeEnd = new Date(r.end);
  });
  const days: Date[] = [];
  for (let d = new Date(rangeStart); d <= rangeEnd; d.setDate(d.getDate() + 1)) days.push(new Date(d));
  const dayIndex = (d: Date) => Math.round((d.getTime() - rangeStart.getTime()) / 86400000);
  const todayX = dayIndex(today) * dayWidth;

  const byStage = stages.map((s) => ({ stage: s, rows: dated.filter((r) => r.stage.key === s.key) }));

  return (
    <div style={{ padding: '18px 26px 28px', background: 'var(--surface)' }}>
      {undatedCount > 0 && (
        <div style={{ fontSize: 11.5, color: '#9c96a4', marginBottom: 10 }}>{undatedCount} task{undatedCount === 1 ? '' : 's'} with no dates aren't shown on the chart.</div>
      )}
      <div style={{ display: 'flex', border: '1px solid rgba(var(--rgb-shade), .09)', borderRadius: 'var(--r-14)', overflow: 'hidden' }}>
        <div style={{ width: 200, flexShrink: 0, borderRight: '1px solid rgba(var(--rgb-shade), .08)' }}>
          <div style={{ height: 36, borderBottom: '1px solid rgba(var(--rgb-shade), .08)', background: 'var(--c-f7f3ea)' }} />
          {byStage.map(({ stage, rows }) => (
            <div key={stage.key}>
              <div style={{ height: 28, display: 'flex', alignItems: 'center', gap: 6, padding: '0 10px', background: 'var(--panel)', fontSize: 11, fontWeight: 700, color: INK }}>
                <span style={{ width: 7, height: 7, borderRadius: 999, background: stage.colors?.dot || ACCENT }} />
                {stage.name}
              </div>
              {rows.map((r) => (
                <div key={r.task.id} onClick={() => onOpen(r.task.id)} style={{ height: rowHeight, display: 'flex', alignItems: 'center', padding: '0 10px', fontSize: 12, color: INK, cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', borderTop: '1px solid rgba(var(--rgb-shade), .04)' }}>
                  {r.task.title}
                </div>
              ))}
            </div>
          ))}
        </div>
        <div style={{ overflowX: 'auto', flex: 1 }}>
          <div style={{ position: 'relative', width: days.length * dayWidth }}>
            <div style={{ display: 'flex', height: 36, borderBottom: '1px solid rgba(var(--rgb-shade), .08)', background: 'var(--c-f7f3ea)' }}>
              {days.map((d) => (
                <div key={fmtDay(d)} style={{ width: dayWidth, flexShrink: 0, textAlign: 'center', fontSize: 9, color: '#9c96a4', paddingTop: 4, borderRight: '1px solid rgba(var(--rgb-shade), .04)' }}>
                  {d.getDate() === 1 || d.getDay() === 0 ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : d.getDate()}
                </div>
              ))}
            </div>
            {byStage.map(({ stage, rows }) => (
              <div key={stage.key}>
                <div style={{ height: 28, background: 'var(--panel)', borderBottom: '1px solid rgba(var(--rgb-shade), .03)' }} />
                {rows.map((r) => {
                  const x = dayIndex(r.start) * dayWidth;
                  const w = Math.max(dayWidth, (dayIndex(r.end) - dayIndex(r.start) + 1) * dayWidth);
                  return (
                    <div key={r.task.id} style={{ position: 'relative', height: rowHeight, borderTop: '1px solid rgba(var(--rgb-shade), .04)' }}>
                      <div
                        onClick={() => onOpen(r.task.id)}
                        title={r.task.title}
                        style={{
                          position: 'absolute', left: x, width: w, top: 6, height: rowHeight - 12, borderRadius: 6, cursor: 'pointer',
                          background: isDone(r.task) ? 'var(--c-16a34a)' : stage.colors?.dot || ACCENT, opacity: isDone(r.task) ? 0.85 : 1,
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            ))}
            <div style={{ position: 'absolute', top: 0, bottom: 0, left: todayX + dayWidth / 2, width: 1, background: '#B4232A' }} />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Stat tiles + section/status bar charts, same div-bar technique used across the app. */
function DashboardView({ filtered, shownPhases, isDone, isProgress, isLate }: {
  filtered: { task: ProjectTask; stage: any }[];
  shownPhases: any[];
  isDone: (t: ProjectTask) => boolean;
  isProgress: (t: ProjectTask) => boolean;
  isLate: (t: ProjectTask) => boolean;
}) {
  const total = filtered.length;
  const done = filtered.filter((r) => isDone(r.task)).length;
  const overdue = filtered.filter((r) => isLate(r.task)).length;
  const incomplete = total - done;

  // What each number means (Nov 13 sync).
  const inProgress = filtered.filter((r) => isProgress(r.task)).length;
  const tiles = [
    { label: 'Total tasks', value: total, c: INK, hint: 'Every task shown here' },
    { label: 'Completed', value: done, c: 'var(--c-16a34a)', hint: 'Marked done' },
    { label: 'Incomplete', value: incomplete, c: ACCENT, hint: `${inProgress} in progress · ${incomplete - inProgress} not started` },
    { label: 'Overdue', value: overdue, c: '#B4232A', hint: 'Incomplete and past its due date (also counted in Incomplete)' },
  ];

  const byPhase = shownPhases.map((s) => ({ name: s.name, dot: s.colors?.dot || ACCENT, count: filtered.filter((r) => r.stage.key === s.key).length }));
  const maxPhase = Math.max(1, ...byPhase.map((b) => b.count));

  const statusGroups = [
    { label: 'Not started', dot: '#C9BFA8', count: filtered.filter((r) => !isDone(r.task) && !isProgress(r.task)).length },
    { label: 'In progress', dot: ACCENT, count: filtered.filter((r) => isProgress(r.task)).length },
    { label: 'Done', dot: 'var(--c-16a34a)', count: done },
  ];
  const maxStatus = Math.max(1, ...statusGroups.map((s) => s.count));

  return (
    <div style={{ padding: '18px 26px 28px', background: 'var(--surface)' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 14, marginBottom: 22 }}>
        {tiles.map((t) => (
          <div key={t.label} style={{ border: '1px solid rgba(var(--rgb-shade), .08)', borderRadius: 'var(--r-14)', padding: '16px 18px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: '#9c96a4' }}>{t.label}</div>
            <div style={{ fontFamily: HEADING, fontWeight: 700, fontSize: 30, color: t.c, marginTop: 6 }}>{t.value}</div>
            <div style={{ fontSize: 11, color: '#9c96a4', marginTop: 4, lineHeight: 1.4 }}>{t.hint}</div>
          </div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 18 }}>
        <div style={{ border: '1px solid rgba(var(--rgb-shade), .08)', borderRadius: 'var(--r-14)', padding: '16px 18px' }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: INK, marginBottom: 12 }}>Tasks by phase</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {byPhase.map((b) => (
              <div key={b.name} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 88, fontSize: 11, color: '#4A4357', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flexShrink: 0 }}>{b.name}</span>
                <div style={{ flex: 1, height: 10, background: 'var(--c-f0eee9)', borderRadius: 999, overflow: 'hidden' }}>
                  <div style={{ width: `${(b.count / maxPhase) * 100}%`, height: '100%', background: b.dot, borderRadius: 999 }} />
                </div>
                <span style={{ width: 20, fontSize: 11, fontWeight: 700, color: INK, textAlign: 'right' }}>{b.count}</span>
              </div>
            ))}
            {!byPhase.length && <div style={{ fontSize: 11.5, color: '#9c96a4' }}>No phases to show.</div>}
          </div>
        </div>
        <div style={{ border: '1px solid rgba(var(--rgb-shade), .08)', borderRadius: 'var(--r-14)', padding: '16px 18px' }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: INK, marginBottom: 12 }}>Tasks by status</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {statusGroups.map((b) => (
              <div key={b.label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 88, fontSize: 11, color: '#4A4357', flexShrink: 0 }}>{b.label}</span>
                <div style={{ flex: 1, height: 10, background: 'var(--c-f0eee9)', borderRadius: 999, overflow: 'hidden' }}>
                  <div style={{ width: `${(b.count / maxStatus) * 100}%`, height: '100%', background: b.dot, borderRadius: 999 }} />
                </div>
                <span style={{ width: 20, fontSize: 11, fontWeight: 700, color: INK, textAlign: 'right' }}>{b.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function BackLink({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <div onClick={onClick} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', color: ACCENT, fontWeight: 700, fontSize: 13, marginBottom: 18 }}>
      <span style={{ fontSize: 16 }}>←</span>
      <span>{label}</span>
    </div>
  );
}
