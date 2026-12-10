import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useApp } from '../AppContext';
import { todayISO } from '../data/localDate';
import { loadWaiting, KIND, type Waiting } from '../components/waitingOnMe';
import type { TodayData } from '../components/TodayPanel';
import { Skeleton } from '../components/Skeleton';

interface Row { key: string; title: string; sub: string; to: string; flag?: string; late?: boolean }
const SHOW = 6;
const day = (iso?: string | null) => (iso ? new Date(String(iso).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');
const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

/**
 * My Work (Dec 10 UI review, Phase 2): one list of what is waiting on me,
 * sorted by what I have to do about it -- Approve, Answer, Do, Review -- and
 * what I'm waiting on others for. Each row opens the place where it's done;
 * nothing is decided here. Built from the same sources as Approvals and the
 * dashboard's Today panel.
 */
export function MyWork() {
  const navigate = useNavigate();
  const { can, currentUser } = useApp();
  const [waiting, setWaiting] = useState<Waiting[] | null>(null);
  const [today, setToday] = useState<TodayData | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const t = todayISO();

  useEffect(() => {
    let live = true;
    loadWaiting(can).then((w) => { if (live) setWaiting(w); }).catch(() => { if (live) setWaiting([]); });
    api.dashboard.today(t).then((d) => { if (live) setToday(d); }).catch(() => { if (live) setToday({ tasks: [], taskCount: 0, rfis: { mine: [], dueSoon: [], overdue: [] } }); });
    return () => { live = false; };
  }, [can, t]);

  if (!waiting || !today) return <Skeleton label="Gathering what’s waiting on you…" />;

  const rfiRow = (r: TodayData['rfis']['mine'][number], sub: string): Row => ({
    key: 'r' + r.id, title: `${r.number}${r.subject ? ' — ' + r.subject : ''}`, sub, to: r.to,
    flag: r.due ? `Due ${day(r.due)}` : undefined, late: !!r.due && r.due.slice(0, 10) < t,
  });
  const approve: Row[] = waiting.filter((w) => w.canAct && w.kind !== 'client_contract').map((w) => ({
    key: w.key, title: w.title, sub: [KIND[w.kind], w.sub].filter(Boolean).join(' · '), to: w.to,
    flag: w.amount != null && w.amount !== 0 ? usd(w.amount) : w.since ? `Since ${day(w.since)}` : undefined,
  }));
  const answer: Row[] = today.rfis.mine.filter((r) => r.status === 'open' || r.status === 'draft')
    .map((r) => rfiRow(r, r.status === 'draft' ? 'Your draft — finish and send it' : 'Your turn to answer'));
  const doIt: Row[] = today.tasks.map((x) => ({
    key: x.key, title: x.title, sub: x.context, to: x.to,
    flag: x.tag === 'emergency' ? 'Emergency' : x.tag === 'urgent' ? 'Urgent' : x.due ? (x.tag === 'overdue' ? `Was due ${day(x.due)}` : 'Due today') : undefined,
    late: x.tag !== 'today',
  }));
  const review: Row[] = today.rfis.mine.filter((r) => r.status === 'answered').map((r) => rfiRow(r, 'Answered — review it and close it'));
  const others: Row[] = waiting.filter((w) => w.kind === 'client_contract' || !w.canAct).map((w) => ({
    key: w.key, title: w.title, sub: [KIND[w.kind], w.sub].filter(Boolean).join(' · '), to: w.to, flag: w.since ? `Since ${day(w.since)}` : undefined,
  }));

  const sections: { key: string; title: string; hint: string; rows: Row[]; all?: string; allLabel?: string; extra?: number }[] = [
    { key: 'approve', title: 'Approve', hint: 'Waiting for your decision', rows: approve, all: '/approvals', allLabel: 'Approvals' },
    { key: 'answer', title: 'Answer', hint: 'Questions waiting on you', rows: answer, all: '/rfis', allLabel: 'RFIs' },
    { key: 'do', title: 'Do', hint: 'Your urgent, overdue and due-today tasks', rows: doIt, all: '/tasks', allLabel: 'tasks', extra: Math.max(0, today.taskCount - today.tasks.length) },
    { key: 'review', title: 'Review', hint: 'Answers to check and close', rows: review, all: '/rfis', allLabel: 'RFIs' },
  ];
  const total = approve.length + answer.length + doIt.length + today.taskCount - today.tasks.length + review.length;
  const first = (currentUser?.name || '').split(/\s+/)[0];

  const list = (key: string, rows: Row[]) => {
    const shown = open[key] ? rows : rows.slice(0, SHOW);
    return (
      <div style={{ display: 'grid', gap: 6 }}>
        {shown.map((r) => (
          <button type="button" key={r.key} onClick={() => navigate(r.to)}
            style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', background: 'var(--panel)', borderRadius: 12, flexWrap: 'wrap', textAlign: 'left', width: '100%', minHeight: 44, cursor: 'pointer' }}>
            <span style={{ flex: '1 1 220px', minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 14, fontWeight: 600, color: 'var(--ink)', overflowWrap: 'anywhere' }}>{r.title}</span>
              <span style={{ display: 'block', fontSize: 12.5, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.sub}</span>
            </span>
            {r.flag && <span style={{ fontSize: 12.5, color: r.late ? '#8E2E0A' : 'var(--muted)', fontWeight: r.late ? 700 : 500, whiteSpace: 'nowrap' }}>{r.flag}</span>}
          </button>
        ))}
        {rows.length > SHOW && (
          <button type="button" onClick={() => setOpen((o) => ({ ...o, [key]: !o[key] }))} aria-expanded={!!open[key]}
            style={{ justifySelf: 'start', padding: '8px 4px', fontSize: 13, fontWeight: 600, color: 'var(--ink)', cursor: 'pointer' }}>
            {open[key] ? 'Show fewer' : `Show all ${rows.length}`}
          </button>
        )}
      </div>
    );
  };

  return (
    <div style={{ maxWidth: 900, display: 'grid', gap: 14 }}>
      <div>
        <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: 'clamp(24px, 4vw, 32px)', margin: '0 0 4px', color: 'var(--ink)' }}>{first ? `${first}, ` : ''}{total === 0 ? 'nothing is waiting on you' : `${total} thing${total === 1 ? '' : 's'} waiting on you`}</h2>
        <p style={{ margin: 0, fontSize: 14, color: 'var(--muted)' }}>Each item opens where it’s done. Approve and answer first — other people are waiting.</p>
      </div>

      {sections.map((s) => {
        const n = s.rows.length + (s.extra || 0);
        return (
          <section key={s.key} aria-label={s.title} style={{ background: 'var(--surface)', border: n ? '1px solid rgba(var(--rgb-shade), 0.14)' : '1px solid rgba(var(--rgb-shade), 0.06)', borderRadius: 16, padding: 16, display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--ink)' }}>{s.title}{n ? ` (${n})` : ''}</h3>
              <span style={{ fontSize: 13, color: 'var(--muted)', flex: 1 }}>{s.hint}</span>
              {s.all && n > 0 && <button type="button" onClick={() => navigate(s.all!)} style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)', cursor: 'pointer' }}>All {s.allLabel} →</button>}
            </div>
            {s.rows.length === 0 ? <div style={{ fontSize: 13.5, color: 'var(--muted)' }}>Nothing here.</div> : list(s.key, s.rows)}
            {!!s.extra && !open[s.key] && <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>…and {s.extra} more in your tasks.</div>}
          </section>
        );
      })}

      {others.length > 0 && (
        <details style={{ background: 'var(--surface)', borderRadius: 16, padding: '14px 16px', border: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
          <summary style={{ cursor: 'pointer', fontSize: 15, fontWeight: 700, color: 'var(--ink)', minHeight: 28 }}>Waiting on others ({others.length})</summary>
          <p style={{ fontSize: 13, color: 'var(--muted)', margin: '6px 0 10px' }}>Contracts out with clients for signature, and items someone else decides.</p>
          {list('others', others)}
        </details>
      )}
    </div>
  );
}
