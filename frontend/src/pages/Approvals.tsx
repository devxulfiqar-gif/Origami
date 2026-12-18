import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useApp } from '../AppContext';
import { AkDate, AkPage, AkPill, AkRow, AkSeg, AkStats } from '../components/ActionKit';
import { SortSelect, useSort } from '../components/SortHeader';
import { Skeleton } from '../components/Skeleton';
import { KIND, loadWaiting, type Kind, type Waiting } from '../components/waitingOnMe';

/** What Approvals is for (Oct 16): contracts and change orders. The rest is one tab over. */
const MAIN: Kind[] = ['change_order', 'contract', 'client_contract'];
const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

/**
 * Special Actions -> Approvals: everything waiting on someone, in one list --
 * change orders and other finance items, submitted daily reports, timesheets and
 * workforce requests. Each row opens the place where it's approved; nothing is
 * decided here. Only what the signed-in person may see is fetched.
 */
/** `projectName`: shown inside a project (its Special Actions tab) -- that project's items only. */
export function Approvals({ projectName }: { projectName?: string } = {}) {
  const navigate = useNavigate();
  const { can, toast } = useApp();
  const [deciding, setDeciding] = useState<string | null>(null);
  const [rows, setRows] = useState<Waiting[] | null>(null);
  const [kind, setKind] = useState<'all' | Kind>('all');
  const [group, setGroup] = useState<'main' | 'other'>('main');
  const [mine, setMine] = useState(true);

  useEffect(() => {
    let live = true;
    loadWaiting(can).then((out) => { if (live) setRows(out); }).catch(() => { if (live) setRows([]); });
    return () => { live = false; };
  }, [can]);

  /** Nov 19 (Edward: "how to approve and then what?") -- approve or send back a daily report from the list. */
  const decideLog = async (r: Waiting, how: 'approve' | 'reject') => {
    if (!r.dailyLogId) return;
    let note: string | undefined;
    if (how === 'reject') { note = window.prompt('What should the superintendent fix?')?.trim(); if (!note) return; }
    setDeciding(r.key);
    try {
      if (how === 'approve') await api.dailyLogs.approve(r.dailyLogId); else await api.dailyLogs.reject(r.dailyLogId, note);
      setRows((x) => (x || []).filter((y) => y.key !== r.key));
      toast(how === 'approve' ? 'Approved — its hours now count in payroll and the project’s labour cost' : 'Sent back to the superintendent');
    } catch (e) { toast('⚠ ' + ((e as Error).message || 'Not done')); }
    finally { setDeciding(null); }
  };

  const all = (rows || []).filter((r) => !projectName || r.project === projectName);
  const inGroup = all.filter((r) => (group === 'main' ? MAIN.includes(r.kind) : !MAIN.includes(r.kind)));
  const scoped = inGroup.filter((r) => !mine || r.canAct);
  const shown = scoped.filter((r) => kind === 'all' || r.kind === kind);
  const kinds = (Object.keys(KIND) as Kind[]).filter((k) => scoped.some((r) => r.kind === k));
  const oldest = scoped[0]?.since;
  const { sorted, sort, setSort } = useSort(shown, { since: (r) => r.since, title: (r) => r.title, amount: (r) => r.amount, kind: (r) => KIND[r.kind] });

  return (
    <AkPage lead="Contracts and change orders waiting for approval — subcontracts and purchase orders to approve, client contracts waiting to be signed, and change orders in review. Open one to approve it where it lives.">
      <AkStats items={[
        { key: 'all', label: mine ? 'Waiting on you' : 'Waiting', value: rows ? scoped.length : '—', sub: rows && oldest ? `oldest since ${new Date(oldest).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : undefined, tone: scoped.length ? 'yellow' : undefined, onClick: () => setKind('all'), on: kind === 'all' },
        ...(group === 'main' ? [
          { key: 'co', label: 'Change orders', value: rows ? scoped.filter((r) => r.kind === 'change_order').length : '—', sub: 'in review or with the client', onClick: () => setKind('change_order'), on: kind === 'change_order' },
          { key: 'ct', label: 'Contracts to approve', value: rows ? scoped.filter((r) => r.kind === 'contract').length : '—', sub: 'subcontracts and purchase orders', onClick: () => setKind('contract'), on: kind === 'contract' },
          { key: 'cc', label: 'Client contracts', value: rows ? scoped.filter((r) => r.kind === 'client_contract').length : '—', sub: 'sent, not signed yet', onClick: () => setKind('client_contract'), on: kind === 'client_contract' },
        ] : [
          { key: 'fin', label: 'Finance', value: rows ? scoped.filter((r) => r.kind === 'reimbursable' || r.kind === 'finance').length : '—', sub: 'reimbursements, invoices, bills' },
          { key: 'site', label: 'Site & people', value: rows ? scoped.filter((r) => r.kind === 'daily_report' || r.kind === 'timesheet' || r.kind === 'workforce').length : '—', sub: 'daily reports, timesheets, workforce' },
        ]),
      ]} />

      <div className="ak-tools">
        <AkSeg<'main' | 'other'> value={group} onChange={(g) => { setGroup(g); setKind('all'); }} options={[['main', 'Contracts & change orders', all.filter((r) => MAIN.includes(r.kind) && (!mine || r.canAct)).length], ['other', 'Everything else', all.filter((r) => !MAIN.includes(r.kind) && (!mine || r.canAct)).length]]} />
        <AkSeg<'all' | Kind> options={[['all', 'All', scoped.length], ...kinds.map((k) => [k, KIND[k], scoped.filter((r) => r.kind === k).length] as ['all' | Kind, string, number])]} value={kind} onChange={setKind} />
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--muted)' }}>
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />Only what I can decide
        </label>
        <SortSelect className="ak-select" value={sort} onChange={setSort} options={[
          { key: 'default', dir: 'asc', label: 'Waiting longest' }, { key: 'since', dir: 'desc', label: 'Newest first' }, { key: 'amount', dir: 'desc', label: 'Largest amount' },
          { key: 'title', dir: 'asc', label: 'A–Z' }, { key: 'kind', dir: 'asc', label: 'Type' },
        ]} />
      </div>

      <section className="ak-card">
        {rows === null && <div style={{ padding: 16 }}><Skeleton rows={4} /></div>}
        {rows && !shown.length && <div className="ak-empty">Nothing is waiting{mine ? ' on you' : ''}.</div>}
        {sorted.map((r, i) => (
          <AkRow key={r.key} index={i} onClick={() => navigate(r.to)}
            lead={<AkDate iso={r.since ? String(r.since).slice(0, 10) : undefined} />}
            title={r.title}
            sub={r.sub}
            right={<>
              {r.amount != null && <b style={{ fontSize: 13 }}>{usd(r.amount)}</b>}
              <AkPill tone="soft">{KIND[r.kind]}</AkPill>
              {r.dailyLogId && r.canAct && (
                <span style={{ display: 'inline-flex', gap: 6 }} onClick={(e) => e.stopPropagation()}>
                  <button type="button" className="ak-btn is-dark" disabled={deciding === r.key} title="Approve: its hours count in payroll and the project’s labour cost"
                    onClick={() => decideLog(r, 'approve')}>{deciding === r.key ? '…' : '✓ Approve'}</button>
                  <button type="button" className="ak-btn" disabled={deciding === r.key} title="Send it back to the superintendent with a note" onClick={() => decideLog(r, 'reject')}>Send back</button>
                </span>
              )}
              <span style={{ fontSize: 12.5, fontWeight: 700, color: r.canAct ? 'var(--forest)' : 'var(--muted)' }}>{r.canAct ? 'Review →' : 'View'}</span>
            </>}
          />
        ))}
      </section>
    </AkPage>
  );
}
