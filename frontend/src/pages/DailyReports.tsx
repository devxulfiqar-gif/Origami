import { Fragment, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { useApp } from '../AppContext';
import { AkDate, AkPage, AkPill, AkRow, AkSeg, AkStats, akToday } from '../components/ActionKit';
import { WeeklyReport } from '../components/dailyReport/WeeklyReport';
import { Skeleton } from '../components/Skeleton';
import { weekStartISO } from '../data/localDate';
import { reportSummary, type Sections } from '../data/dailyReport';
import { useUrlState } from '../components/useUrlState';

interface LogRow {
  id: string; projectId: number; date: string; supervisorName?: string; notes?: string; status: string;
  submittedAt?: string; approvedByName?: string; rejectionNote?: string; crewCount?: number; totalHours?: number;
  /** Daily Report: made by the system for a stop-order / holiday day, which version of the day, and Section II. */
  autoReason?: string | null; version?: number; sections?: { activity?: { worked?: string; reason?: string } } | null;
}
type Status = 'all' | 'submitted' | 'approved' | 'rejected' | 'draft';
const NO_WORK: Record<string, string> = { stop: 'Stop order', holiday: 'Holiday', ops: 'Operations delay', force: 'Force majeure' };
const STATUS: Record<string, [string, 'yellow' | 'green' | 'warn' | 'soft']> = {
  submitted: ['Waiting for approval', 'yellow'], approved: ['Approved', 'green'], rejected: ['Sent back', 'warn'], draft: ['Draft', 'soft'], superseded: ['Replaced by an update', 'soft'],
};
const TASK = { start: 'Start', continued: 'Continued', completing: 'Done' } as Record<string, string>;

/**
 * Construction -> Daily Reports: every site's daily log, newest first -- who ran
 * the site, crew, hours and notes. A row opens the day: each worker's hours,
 * cost code and what they worked on. Nov 19: a submitted report can be approved
 * or sent back right here (also from Approvals and Manpower).
 */
export function DailyReports() {
  const { can, toast } = useApp();
  const [logs, setLogs] = useState<LogRow[] | null>(null);
  const [projects, setProjects] = useState<Record<number, string>>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [project, setProject] = useState<number | ''>('');
  const [status, setStatus] = useUrlState('status', 'all') as [Status, (v: Status) => void];
  const [openId, setOpenId] = useState<string | null>(null);
  const [days, setDays] = useState<Record<string, any[]>>({});
  // Each day's reports, or one project's week rolled up.
  const [mode, setMode] = useState<'days' | 'weekly'>(() => (new URLSearchParams(window.location.search).get('view') === 'weekly' ? 'weekly' : 'days'));

  useEffect(() => {
    api.dailyLogs.list().then((r: any) => setLogs(Array.isArray(r) ? r : [])).catch(() => setLogs([]));
    api.projects.list().then((r: any) => setProjects(Object.fromEntries((Array.isArray(r) ? r : []).map((p: any) => [p.id, p.name])))).catch(() => { });
    api.employees.list().then((r: any) => setNames(Object.fromEntries((Array.isArray(r) ? r : []).map((e: any) => [e.id, e.name])))).catch(() => { });
    api.csiCodes.list().then((r: any) => setCodes(Object.fromEntries((Array.isArray(r) ? r : []).map((c: any) => [c.id, `${c.code} — ${c.division}`])))).catch(() => { });
  }, []);

  // ?project= (from a project) narrows the list; ?report= (from Approvals) opens that report (Nov 3 sync).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const pid = Number(q.get('project'));
    if (pid) setProject(pid);
    const rid = q.get('report');
    if (!rid || !logs) return;
    const l = logs.find((x) => x.id === rid);
    if (l) { setProject(l.projectId); if (openId !== l.id) toggle(l); setTimeout(() => document.getElementById('dr-' + l.id)?.scrollIntoView({ block: 'center' }), 50); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logs]);

  const decide = async (l: LogRow, how: 'approve' | 'reject') => {
    let note: string | undefined;
    if (how === 'reject') { note = window.prompt('What should the superintendent fix?')?.trim(); if (!note) return; }
    try {
      if (how === 'approve') await api.dailyLogs.approve(l.id); else await api.dailyLogs.reject(l.id, note);
      toast(how === 'approve' ? 'Approved — its hours now count in payroll and labour cost' : 'Sent back to the superintendent');
      api.dailyLogs.list().then((r: any) => setLogs(Array.isArray(r) ? r : [])).catch(() => undefined);
    } catch (e) { toast('⚠ ' + ((e as Error).message || 'Not done')); }
  };
  const toggle = (l: LogRow) => {
    if (openId === l.id) { setOpenId(null); return; }
    setOpenId(l.id);
    if (!days[l.id]) api.dailyLogs.day(l.projectId, l.date).then((r: any) => setDays((d) => ({ ...d, [l.id]: r?.entries || [] }))).catch(() => setDays((d) => ({ ...d, [l.id]: [] })));
  };

  const all = (logs || []).filter((l) => l.status !== 'draft' || (l.crewCount || 0) > 0);
  const inProject = project ? all.filter((l) => l.projectId === project) : all;
  const shown = inProject.filter((l) => status === 'all' || l.status === status);
  const weekStart = weekStartISO();
  const thisWeek = inProject.filter((l) => l.date >= weekStart && l.date <= akToday() && l.status !== 'draft');
  const waiting = inProject.filter((l) => l.status === 'submitted' && !l.autoReason);
  const sentBack = inProject.filter((l) => l.status === 'rejected');
  const projectIds = useMemo(() => [...new Set(all.map((l) => l.projectId))], [all]);
  const nameOf = (id: number) => projects[id] || `Project ${id}`;
  const canApprove = can('manpower_con', 'manage');

  return (
    <AkPage
      lead="Each site’s day — crew, hours, cost codes, what got done and the superintendent’s notes. Superintendents fill these in on Daily Report (field)."
      action={canApprove && waiting.length ? <button type="button" className="ak-btn is-dark" onClick={() => setStatus('submitted' as Status)}>{waiting.length} waiting for approval</button> : undefined}
    >
      <div className="ak-tools">
        <AkSeg<'days' | 'weekly'> value={mode} onChange={setMode} options={[['days', 'Daily reports'], ['weekly', 'Weekly report']]} />
      </div>
      {mode === 'weekly' ? <WeeklyReport projects={projectIds.map((id) => ({ id, name: nameOf(id) })).sort((a, b) => a.name.localeCompare(b.name))} initialProject={project} /> : <>
      <AkStats items={[
        { key: 'wk', label: 'Reports this week', value: logs ? thisWeek.length : '—', sub: `${Math.round(thisWeek.reduce((a, l) => a + (l.totalHours || 0), 0))} h on site` },
        { key: 'crew', label: 'People on site this week', value: logs ? thisWeek.reduce((a, l) => a + (l.crewCount || 0), 0) : '—', sub: 'worker-days' },
        { key: 'wait', label: 'Waiting for approval', value: logs ? waiting.length : '—', sub: 'submitted, not approved', tone: waiting.length ? 'yellow' : undefined, onClick: () => setStatus('submitted'), on: status === 'submitted' },
        { key: 'back', label: 'Sent back', value: logs ? sentBack.length : '—', sub: 'to fix and resubmit', onClick: () => setStatus('rejected'), on: status === 'rejected' },
      ]} />

      <div className="ak-tools">
        <AkSeg<Status> value={status} onChange={setStatus} options={[['all', 'All'], ['submitted', 'Waiting', waiting.length], ['approved', 'Approved'], ['rejected', 'Sent back'], ['draft', 'Drafts']]} />
        <select className="ak-select" value={project} onChange={(e) => setProject(e.target.value ? Number(e.target.value) : '')}>
          <option value="">All projects</option>
          {projectIds.map((id) => <option key={id} value={id}>{nameOf(id)}</option>)}
        </select>
      </div>

      <section className="ak-card">
        {logs === null && <div style={{ padding: 16 }}><Skeleton rows={4} /></div>}
        {logs && !shown.length && <div className="ak-empty">{all.length ? 'No reports match these filters.' : 'No daily reports yet. They appear here once a superintendent fills in Daily Report (field).'}</div>}
        {shown.map((l, i) => {
          const st = STATUS[l.status] || STATUS.draft;
          const open = openId === l.id;
          const entries = days[l.id];
          return (
            <Fragment key={l.id}><span id={'dr-' + l.id} />
              <AkRow index={i} onClick={() => toggle(l)}
                lead={<AkDate iso={l.date} />}
                title={nameOf(l.projectId)}
                sub={[(l.version || 1) > 1 && `Update ${(l.version || 1) - 1}`, l.sections?.activity?.worked === 'no' ? `No work — ${NO_WORK[l.sections.activity.reason || ''] || 'reason not given'}` : null,
                  !l.autoReason && l.supervisorName && 'by ' + l.supervisorName, l.sections?.activity?.worked !== 'no' && `${l.crewCount || 0} ${(l.crewCount || 0) === 1 ? 'worker' : 'workers'}`, l.sections?.activity?.worked !== 'no' && `${l.totalHours || 0} h`, (l.notes || '').split('\n')[0]].filter(Boolean).join(' · ')}
                right={<>{l.autoReason ? <AkPill tone="soft">Auto</AkPill> : null}<AkPill tone={st[1]}>{l.autoReason ? 'Made automatically' : st[0]}</AkPill><span aria-hidden style={{ transform: open ? 'rotate(180deg)' : undefined, transition: 'transform .2s', color: 'var(--muted)' }}>⌄</span></>}
              />
              {open && (
                <div className="ak-detail">
                  {!entries ? 'Loading…' : !entries.length ? 'No one was logged on this day.' : (
                    <table>
                      <thead><tr><th>Worker</th><th>Hours</th><th>Cost code</th><th>Task</th><th>Team</th><th>Work done</th></tr></thead>
                      <tbody>
                        {entries.map((e: any) => (
                          <tr key={e.id || e.employeeId}>
                            <td>{names[e.employeeId] || e.employeeId}</td><td>{e.hours ?? '—'}</td><td>{codes[e.csiCodeId] || '—'}</td>
                            <td>{TASK[e.taskStatus] || '—'}</td><td>{e.team || '—'}</td><td>{e.taskDetail || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {l.notes && <div className="ak-notes"><b>Site notes</b><br />{l.notes}</div>}
                  {/* Nov 27 (Weekly Sync): the whole report with the hours, not hours only. */}
                  {reportSummary(l.sections as Partial<Sections> | null).map((g) => (
                    <div key={g.heading} className="ak-notes"><b>{g.heading}</b>{g.lines.map((x, k) => <div key={k}>{x}</div>)}</div>
                  ))}
                  <div className="ak-notes"><a href={`/daily-log?project=${l.projectId}&date=${l.date}&report=${encodeURIComponent(l.id)}`} style={{ fontWeight: 700, color: 'var(--forest)' }}>Open the full report (photos, signature) →</a></div>
                  {l.status === 'rejected' && l.rejectionNote && <div className="ak-notes" style={{ color: '#9A4318' }}><b>Sent back:</b> {l.rejectionNote}</div>}
                  {l.status === 'approved' && l.approvedByName && <div className="ak-notes">Approved by {l.approvedByName} — its hours count in payroll and the project’s labour cost.</div>}
                  {canApprove && l.status === 'submitted' && (
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 10 }}>
                      <button type="button" className="ak-btn is-dark" onClick={() => decide(l, 'approve')}>✓ Approve</button>
                      <button type="button" className="ak-btn" onClick={() => decide(l, 'reject')}>Send back…</button>
                      <span style={{ fontSize: 12, color: 'var(--muted)' }}>Approving makes its hours count in payroll and the project’s labour cost. Sending back asks the superintendent to fix it.</span>
                    </div>
                  )}
                </div>
              )}
            </Fragment>
          );
        })}
      </section>
      </>}
    </AkPage>
  );
}
