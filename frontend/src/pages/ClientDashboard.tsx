import { onProject } from '../data/people';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../AppContext';
import { api } from '../api';
import { MyTasks } from '../components/MyTasks';
import { PR_COLORS, stageLabel, type Project } from '../data/projects';
import type { Person } from '../data/people';
import './Dashboard.css';

const BG = 'var(--font-display)';

export function ClientDashboard() {
  const navigate = useNavigate();
  const { currentUser, tier } = useApp();
  // A client's own project list is already narrowed by the server; staff previewing this view read the People link.
  const outside = tier !== 'internal';
  const [allProjects, setAllProjects] = useState<Project[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  // Estimates to review here, not as PDFs (Nov 13).
  const [estimates, setEstimates] = useState<Awaited<ReturnType<typeof api.finance.estimatePublic.mine>>>([]);
  useEffect(() => { if (outside) api.finance.estimatePublic.mine().then((r) => setEstimates(Array.isArray(r) ? r : [])).catch(() => undefined); }, [outside]);

  useEffect(() => {
    Promise.all([api.projects.list(), outside ? Promise.resolve([]) : api.people.list()])
      .then(([p, pp]) => {
        if (Array.isArray(p)) setAllProjects(p as Project[]);
        if (Array.isArray(pp)) setPeople(pp as Person[]);
      })
      .catch(() => { })
      .finally(() => setLoading(false));
  }, []);

  // The People directory is what actually ties an account to a set of
  // projects (a client sits in it with tier "Client" and a list of project
  // names) -- a client's own login has no such link of its own.
  const me = useMemo(
    () => people.find((p) => p.tier === 'Client' && p.email.toLowerCase() === (currentUser?.email || '').toLowerCase()),
    [people, currentUser],
  );
  const projects = useMemo(
    () => (outside ? allProjects : me ? allProjects.filter((p) => onProject(me, p)) : []),
    [allProjects, me, outside],
  );

  const inDesign = projects.filter((p) => p.stage === 'Design').length;
  const inConstruction = projects.filter((p) => p.stage === 'Construction').length;
  const avg = projects.length ? Math.round(projects.reduce((s, p) => s + p.progress, 0) / projects.length) : 0;

  // Dec 10: what needs you comes first; the project tiles came before it and the
  // estimates waiting for an answer sat under a marketing-style header.
  const waiting = estimates.filter((e) => e.status !== 'accepted');
  const done = estimates.filter((e) => e.status === 'accepted');
  const first = (currentUser?.name || '').split(' ')[0];
  const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
  const estRow = (e: (typeof estimates)[number]) => (
    <a key={e.id} href={e.link} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 12, border: '1px solid rgba(var(--rgb-shade), 0.08)', textDecoration: 'none', color: 'inherit', minHeight: 44 }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <b style={{ color: 'var(--ink)' }}>{e.projectName} — {e.number} Rev {e.rev}</b>
        <span style={{ display: 'block', fontSize: 12.5, color: 'var(--muted)' }}>{e.title || 'Estimate'}{e.sentAt ? ` · sent ${day(e.sentAt)}` : ''}{e.acceptedAt ? ` · accepted ${day(e.acceptedAt)}` : ''}</span>
      </span>
      <span style={{ fontSize: 12.5, fontWeight: 700, padding: '5px 12px', borderRadius: 999, background: e.status === 'accepted' ? '#D9EBDC' : 'var(--ink)', color: e.status === 'accepted' ? '#1E6B36' : '#FDFCF9', whiteSpace: 'nowrap' }}>{e.status === 'accepted' ? 'Accepted' : 'Review and accept'}</span>
    </a>
  );

  return (
    <div className="dashboard-page dashboard-role-page" style={{ animation: 'fadeIn 0.3s ease' }}>
      <div style={{ margin: '4px 0 14px' }}>
        <h2 style={{ fontFamily: BG, fontWeight: 400, fontSize: 26, margin: 0, color: 'var(--ink)' }}>{first ? `Hello, ${first}` : 'Welcome'}</h2>
        {projects.length > 0 && (
          <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--muted)' }}>
            {projects.length === 1 ? '1 project' : `${projects.length} projects`}
            {inDesign ? ` · ${inDesign} in design` : ''}{inConstruction ? ` · ${inConstruction} in construction` : ''} · {avg}% complete on average
          </p>
        )}
      </div>

      <section aria-label="Awaiting you" style={{ background: 'var(--surface)', borderRadius: 16, padding: 16, marginBottom: 16, display: 'grid', gap: 8, border: waiting.length ? '1px solid var(--ink)' : '1px solid rgba(var(--rgb-shade), 0.06)' }}>
        <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--ink)' }}>Awaiting you{waiting.length ? ` (${waiting.length})` : ''}</div>
        {waiting.length ? waiting.map(estRow) : <div style={{ fontSize: 13, color: 'var(--muted)' }}>Nothing needs your answer right now. When we send you an estimate or something to approve, it appears here and by email.</div>}
      </section>

      <MyTasks />

      {!loading && (outside ? !projects.length : !me) && (
        <div style={{ padding: '16px 18px', borderRadius: 'var(--r-14)', background: 'var(--panel)', border: '1px solid rgba(var(--rgb-shade), 0.06)', fontSize: 12.5, color: 'var(--muted)', marginBottom: 14 }}>
          {outside ? <>No projects are linked to your account yet. Your project coordinator can add you; mention the email you sign in with ({currentUser?.email || 'your email'}).</> : <>No projects are linked to this account yet. Add {currentUser?.email || 'its email'} to the People directory as a client contact on the project.</>}
        </div>
      )}

      {!loading && !outside && me && projects.length === 0 && (
        <div style={{ padding: '16px 18px', borderRadius: 'var(--r-14)', background: 'var(--panel)', border: '1px solid rgba(var(--rgb-shade), 0.06)', fontSize: 12.5, color: 'var(--muted)', marginBottom: 14 }}>
          You're linked in the People directory, but none of the listed projects match one on the board yet.
        </div>
      )}

      {projects.length > 0 && <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--ink)', margin: '18px 0 8px' }}>Your projects</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(280px, 100%), 1fr))', gap: 12 }}>
        {projects.map((p) => {
          const c = PR_COLORS[p.stage] || { bg: '#EFEDE8', c: '#3A423E' };
          return (
            <button type="button" key={p.id} onClick={() => navigate(`/my-program?projectId=${p.id}`)} style={{ display: 'block', width: '100%', textAlign: 'left', background: 'var(--surface)', border: '1px solid rgba(var(--rgb-shade), 0.06)', borderRadius: 16, padding: 16, cursor: 'pointer' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--ink)', lineHeight: 1.3 }}>{p.name}</div>
                <span style={{ fontSize: 10, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: c.bg, color: c.c, flexShrink: 0 }}>{stageLabel(p.stage)}</span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)', marginBottom: 10 }}>{p.location} · {p.typeOfWork}</div>
              <div style={{ height: 6, borderRadius: 3, background: '#EDEAE3', overflow: 'hidden' }}>
                <div style={{ width: `${p.progress}%`, height: '100%', background: 'var(--success)' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: 'var(--muted)', marginTop: 6 }}>
                <span>{p.progress}% complete</span><span>{p.contractAmt}</span>
              </div>
            </button>
          );
        })}
      </div>
      {done.length > 0 && (
        <section aria-label="Accepted estimates" style={{ marginTop: 18, display: 'grid', gap: 8 }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--ink)' }}>Accepted estimates</div>
          {done.map(estRow)}
        </section>
      )}
    </div>
  );
}
