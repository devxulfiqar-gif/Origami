import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api';
import { money } from '../../data/estimateCalc';
import { PROGRESS_LABEL, allocateTotal, cashFlow, type CashFlowTerms, type Progress } from '../../data/cashFlow';
import type { EstLine, EstScope } from '../../data/estimateGrid';

type Task = { id: string; title?: string; startDate?: string | null; endDate?: string | null };
const MONTH = (m: string) => new Date(m + '-01T00:00:00Z').toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const DATE = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const days = (a: string, b: string) => Math.max(1, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000));

/**
 * Cash flow model (Nov 28 deck, slides 40 and 43): the estimate's lines × the schedule × the
 * invoicing terms. A line's own start and duration place it; without them, a scheduled task named
 * like its scope does; otherwise it spans the job. "Use as the payment schedule" writes the bills
 * into the estimate's payment schedule, which the contract's payment terms use.
 */
export function CashFlowPanel({ projectId, terms, scopes, lines, linePrice, totalProject, editable, onTerms, onUseAsPayments }: {
  projectId: number; terms: CashFlowTerms | null | undefined; scopes: EstScope[]; lines: EstLine[];
  linePrice: Map<string, number>; totalProject: number; editable: boolean;
  onTerms: (t: CashFlowTerms) => void;
  onUseAsPayments: (rows: { label: string; amount: number; date: string }[]) => void;
}) {
  const [open, setOpen] = useState(() => !!terms);
  const [tasks, setTasks] = useState<Task[]>([]);
  const t: CashFlowTerms = { mobilizationPct: 10, lineStartPct: 0, progress: 'monthly', retainagePct: 0, ...(terms || {}) };
  useEffect(() => {
    if (!open || !projectId) return;
    let live = true;
    (api.projectTasks.list(projectId, { slim: true }) as Promise<Task[]>).then((r) => { if (live) setTasks(Array.isArray(r) ? r : []); }).catch(() => undefined);
    return () => { live = false; };
  }, [open, projectId]);

  const model = useMemo(() => {
    const items = lines.filter((l) => l.kind === 'item' && (linePrice.get(l.id) || 0) > 0);
    const share = allocateTotal(items.map((l) => ({ id: l.id, price: linePrice.get(l.id) || 0 })), totalProject);
    const scopeOf = new Map(scopes.map((s) => [s.id, s]));
    const fromTask = (title: string) => {
      const key = title.trim().toLowerCase().replace(/^\d+(\.\d+)?\s*[-—.]\s*/, '');
      if (key.length < 4) return null;
      const hit = tasks.find((x) => x.startDate && (x.title || '').toLowerCase().includes(key));
      return hit ? { start: hit.startDate!.slice(0, 10), days: hit.endDate ? days(hit.startDate!, hit.endDate) : null } : null;
    };
    const cf = items.map((l) => {
      const sc = scopeOf.get(l.scopeId);
      const label = (l.description || '').split('\n')[0].slice(0, 60) || sc?.title || 'Line';
      const own = l.startDate ? { start: l.startDate.slice(0, 10), days: l.durationDays ?? null } : sc?.title ? fromTask(sc.title) : null;
      return { id: l.id, label, amount: share.get(l.id) || 0, start: own?.start ?? null, days: own?.days ?? l.durationDays ?? null };
    });
    return cashFlow(cf, t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, scopes, linePrice, totalProject, tasks, t.mobilizationPct, t.lineStartPct, t.progress, t.retainagePct, t.start]);

  const peak = Math.max(1, ...model.months.map((m) => m.amount));
  const pctField = (key: 'mobilizationPct' | 'lineStartPct' | 'retainagePct', label: string, hint: string) => (
    <label className="cf-field" title={hint}>{label}
      <input aria-label={label} className="is-num" disabled={!editable} inputMode="decimal" defaultValue={t[key] ?? ''} key={key + (t[key] ?? '')}
        onBlur={(e) => { const n = e.target.value.trim() === '' ? 0 : Number(e.target.value); if (!Number.isFinite(n) || n < 0 || n > 100) { e.target.value = String(t[key] ?? ''); return; } if (n !== (t[key] ?? 0)) onTerms({ ...t, [key]: n }); }} />%
    </label>
  );

  return (
    <div className="eg-card cf">
      <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        Cash flow &amp; payment terms
        <button type="button" className="eg-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)} style={{ marginLeft: 'auto' }}>{open ? 'Hide' : 'Show'}</button>
      </h3>
      {open && <>
        <div className="cf-terms">
          {pctField('mobilizationPct', 'Mobilization', 'A share of the contract billed at the start, taken from the first line items')}
          {pctField('lineStartPct', 'Line item start', 'A share of each line billed when it starts, for materials')}
          <label className="cf-field">Then
            <select aria-label="Progress billing" disabled={!editable} value={t.progress} onChange={(e) => onTerms({ ...t, progress: e.target.value as Progress })}>
              {(Object.keys(PROGRESS_LABEL) as Progress[]).map((k) => <option key={k} value={k}>{PROGRESS_LABEL[k]}</option>)}
            </select>
          </label>
          {pctField('retainagePct', 'Retainage', 'Held back from each progress bill, released at the end')}
          <label className="cf-field">Job starts
            <input type="date" aria-label="Job start" disabled={!editable} value={t.start || ''} onChange={(e) => onTerms({ ...t, start: e.target.value || undefined })} />
          </label>
        </div>
        <div className="cf-note">Lines are placed by their own Start and Duration; without them, by a scheduled task named like their scope; otherwise across the whole job.{model.assumed.length ? ` No dates for: ${model.assumed.slice(0, 6).join(', ')}${model.assumed.length > 6 ? ` and ${model.assumed.length - 6} more` : ''}.` : ''}</div>

        {model.months.length > 0 ? <>
          <div className="cf-chart" role="img" aria-label="Billing by month">
            {model.months.map((m) => (
              <div key={m.month} className="cf-col" title={`${MONTH(m.month)}: ${money(m.amount)} (to date ${money(m.cumulative)})`}>
                <span className="cf-amt">{money(m.amount).replace(/\.\d\d$/, '')}</span>
                <span className="cf-bar" style={{ height: `${Math.max(3, (m.amount / peak) * 100)}%` }} />
                <span className="cf-m">{MONTH(m.month)}</span>
              </div>
            ))}
          </div>
          <details className="cf-bills">
            <summary>{model.invoices.length} bills from {DATE(model.start)} to {DATE(model.end)} · {money(model.total)}</summary>
            <table>
              <thead><tr><th>Date</th><th>What</th><th className="num">Amount</th></tr></thead>
              <tbody>
                {model.invoices.map((i) => (
                  <tr key={i.date}><td>{DATE(i.date)}</td><td>{i.parts.map((p) => p.label).slice(0, 4).join('; ')}{i.parts.length > 4 ? `; +${i.parts.length - 4} more` : ''}</td><td className="num">{money(i.amount)}</td></tr>
                ))}
              </tbody>
            </table>
          </details>
          {editable && <div style={{ marginTop: 10 }}>
            <button type="button" className="eg-btn is-on" onClick={() => {
              if (!window.confirm(`Replace the payment schedule with these ${model.invoices.length > 50 ? `${model.months.length} monthly` : model.invoices.length} bills? The contract’s payment terms use it.`)) return;
              let rows = model.invoices.map((i) => ({ date: i.date, amount: i.amount, label: i.parts.length === 1 ? i.parts[0].label : i.parts.some((p) => p.kind === 'mobilization') ? 'Mobilization' : i.parts.some((p) => p.kind === 'retainage') ? 'Final — retainage released' : `Progress — ${DATE(i.date)}` }));
              // A payment schedule holds up to 50 rows: more than that are billed once a month.
              if (rows.length > 50) rows = model.months.map((m) => ({ date: model.invoices.filter((i) => i.date.startsWith(m.month)).pop()!.date, amount: m.amount, label: `Progress — ${MONTH(m.month)}` }));
              onUseAsPayments(rows.slice(0, 50));
            }}>Use as the payment schedule</button>
          </div>}
        </> : <div className="cf-note">No priced lines yet.</div>}
      </>}
    </div>
  );
}
