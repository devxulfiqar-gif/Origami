import { onProject } from '../data/people';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../AppContext';
import { api } from '../api';
import { MyTasks } from '../components/MyTasks';
import type { Project } from '../data/projects';
import type { Person } from '../data/people';
import type { ProjectTask } from '../data/projectTasks';
import './Dashboard.css';
import { todayISO } from '../data/localDate';


export function ConsultantDashboard() {
  const navigate = useNavigate();
  const { currentUser, tier, can } = useApp();
  // A consultant's own project list is already narrowed by the server; staff previewing this view read the People link.
  const outside = tier !== 'internal';
  const [allProjects, setAllProjects] = useState<Project[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [boardTasks, setBoardTasks] = useState<ProjectTask[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.projects.list(), outside ? Promise.resolve([]) : api.people.list(), api.projectTasks.list(undefined, { slim: true })])
      .then(([p, pp, t]) => {
        if (Array.isArray(p)) setAllProjects(p as Project[]);
        if (Array.isArray(pp)) setPeople(pp as Person[]);
        if (Array.isArray(t)) setBoardTasks(t as ProjectTask[]);
      })
      .catch(() => { })
      .finally(() => setLoading(false));
  }, []);

  // Same directory link the client dashboard uses: the People record ties
  // this login to the scopes they're actually on, since a consultant's own
  // account carries no project list of its own.
  const me = useMemo(
    () => people.find((p) => p.tier === 'Consultant' && p.email.toLowerCase() === (currentUser?.email || '').toLowerCase()),
    [people, currentUser],
  );
  const assigned = useMemo(
    () => (outside ? allProjects : me ? allProjects.filter((p) => onProject(me, p)) : []),
    [allProjects, me, outside],
  );
  const projectsById = useMemo(() => Object.fromEntries(assigned.map((p) => [p.id, p.name])), [assigned]);

  const queue = useMemo(() => {
    const id = currentUser?.id;
    const name = currentUser?.name;
    const isMine = (assigneeId?: string, assignee?: string) =>
      assigneeId ? assigneeId === id : !!name && !!assignee && assignee.trim().toLowerCase() === name.trim().toLowerCase();
    return boardTasks
      .filter((t) => !t.completed && t.status !== 'Done' && t.projectId != null && projectsById[t.projectId] && isMine(t.assigneeId, t.assignee))
      .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
  }, [boardTasks, projectsById, currentUser]);

  // Dec 10: what needs you first, as a list you can act on. Each row opens its task
  // (they all opened the prequal page before); dates read as dates.
  const first = (currentUser?.name || '').split(' ')[0];
  const day = (d?: string | null) => (d ? new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');
  const today = todayISO();
  const prequal = can('prequal', 'view');

  return (
    <div className="dashboard-page dashboard-role-page" style={{ animation: 'fadeIn 0.3s ease' }}>
      <div style={{ margin: '4px 0 14px' }}>
        <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: 26, margin: 0, color: 'var(--ink)' }}>{first ? `Hello, ${first}` : 'Welcome'}</h2>
        <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--muted)' }}>
          {assigned.length === 1 ? '1 project' : `${assigned.length} projects`} · {queue.length === 1 ? '1 open item' : `${queue.length} open items`}
        </p>
      </div>

      <section aria-label="Awaiting you" style={{ background: 'var(--surface)', border: queue.length ? '1px solid var(--ink)' : '1px solid rgba(var(--rgb-shade), 0.06)', borderRadius: 16, padding: 16, marginBottom: 14, display: 'grid', gap: 8 }}>
        <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--ink)' }}>Awaiting you{queue.length ? ` (${queue.length})` : ''}</div>
        {queue.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--muted)' }}>Nothing open on your projects right now.</div>
        ) : queue.slice(0, 8).map((t) => {
          const late = !!t.dueDate && t.dueDate < today;
          return (
            <button type="button" key={t.id} onClick={() => navigate(`/tasks?task=${encodeURIComponent(t.id)}&project=${t.projectId}`)}
              style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', background: 'var(--panel)', borderRadius: 12, flexWrap: 'wrap', textAlign: 'left', width: '100%', minHeight: 44 }}>
              <span style={{ flex: '1 1 200px', minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 13.5, fontWeight: 600, color: 'var(--ink)' }}>{t.title}</span>
                <span style={{ display: 'block', fontSize: 12, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.projectId != null ? projectsById[t.projectId] : ''}</span>
              </span>
              {t.dueDate && <span style={{ fontSize: 12, color: late ? '#8E2E0A' : 'var(--muted)', fontWeight: late ? 700 : 400 }}>Due {day(t.dueDate)}{late ? ' · late' : ''}</span>}
              <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: 'var(--c-efede8)', color: 'var(--c-3a423e)' }}>{t.status || 'Open'}</span>
            </button>
          );
        })}
      </section>

      <MyTasks />

      {!loading && (outside ? !assigned.length : !me) && (
        <div style={{ padding: '16px 18px', borderRadius: 'var(--r-14)', background: 'var(--panel)', border: '1px solid rgba(var(--rgb-shade), 0.06)', fontSize: 12.5, color: 'var(--muted)', marginBottom: 14 }}>
          {outside ? <>No projects are linked to your account yet. Your project manager can add you; mention the email you sign in with ({currentUser?.email || 'your email'}).</> : <>No projects are linked to this account yet. Add {currentUser?.email || 'its email'} to the People directory as a consultant on the project.</>}
        </div>
      )}

      {prequal && <button className="dashboard-secondary-action" onClick={() => navigate('/consultant_prequal')}>Prequalification and scopes</button>}
    </div>
  );
}
