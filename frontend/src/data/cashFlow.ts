/**
 * Cash flow model (Nov 28 deck, slides 40 and 43): each line item's price, placed on
 * the schedule by its start and duration, billed by the contract's invoicing terms.
 *
 *  - Mobilization: a % of the contract, billed at the start, taken from the first line items.
 *  - Line item start: a % of each line, billed when that line starts (materials).
 *  - What's left of each line is billed by progress: weekly, bi-weekly, monthly (month ends),
 *    four equal payments, or all at completion ("At start & at complete").
 *  - Retainage (optional): held back from each progress bill and released at the end.
 *
 * Money is integer cents; dates are YYYY-MM-DD.
 */

export type Progress = 'weekly' | 'biweekly' | 'monthly' | 'four' | 'startEnd';
export const PROGRESS_LABEL: Record<Progress, string> = {
  weekly: 'Progress — weekly', biweekly: 'Progress — bi-weekly', monthly: 'Progress — monthly', four: 'Progress — four equal payments', startEnd: 'At start & at completion',
};
export interface CashFlowTerms { mobilizationPct?: number; lineStartPct?: number; progress?: Progress; start?: string; retainagePct?: number }
export interface CfLine { id: string; label: string; amount: number; start?: string | null; days?: number | null }
export interface CfPart { lineId: string | null; label: string; kind: 'mobilization' | 'start' | 'progress' | 'completion' | 'retainage'; amount: number }
export interface CfInvoice { date: string; amount: number; parts: CfPart[] }
export interface CfResult {
  total: number;
  invoices: CfInvoice[];
  months: { month: string; amount: number; cumulative: number }[];
  /** Lines with no dates of their own, placed across the whole job. */
  assumed: string[];
  start: string; end: string;
}

export const DEFAULT_DAYS = 30;
const DAY = 86400000;
const toDate = (s: string) => new Date(s + 'T00:00:00Z');
const iso = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (s: string, n: number) => iso(new Date(toDate(s).getTime() + n * DAY));
const isIso = (s?: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Split cents into n parts that add back up exactly (the last part takes the rounding). */
export function splitEven(amount: number, n: number): number[] {
  if (n <= 0) return [];
  const each = Math.floor(amount / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? amount - each * (n - 1) : each));
}

/** The billing dates for a line's progress, from its start over its days. */
export function progressDates(start: string, days: number, kind: Progress): string[] {
  const end = addDays(start, Math.max(1, days));
  if (kind === 'startEnd') return [end];
  if (kind === 'four') return [1, 2, 3, 4].map((q) => addDays(start, Math.max(1, Math.round((days * q) / 4))));
  if (kind === 'weekly' || kind === 'biweekly') {
    const step = kind === 'weekly' ? 7 : 14;
    const out: string[] = [];
    for (let d = step; d < days; d += step) out.push(addDays(start, d));
    out.push(end);
    return out;
  }
  // Monthly: the end of each month it runs through, and its completion.
  const out: string[] = [];
  let cur = toDate(start);
  for (;;) {
    const monthEnd = new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth() + 1, 0));
    if (iso(monthEnd) >= end) break;
    out.push(iso(monthEnd));
    cur = new Date(monthEnd.getTime() + DAY);
  }
  out.push(end);
  return out;
}

export function cashFlow(linesIn: CfLine[], terms: CashFlowTerms, today = iso(new Date())): CfResult {
  const lines = linesIn.filter((l) => l.amount > 0);
  const dated = lines.filter((l) => isIso(l.start));
  const jobStart = isIso(terms.start) ? terms.start : dated.length ? dated.map((l) => l.start!).sort()[0] : today;
  const lineEnd = (l: CfLine) => addDays(l.start!, Math.max(1, l.days || DEFAULT_DAYS));
  const jobEnd = dated.length ? dated.map(lineEnd).sort().pop()! : addDays(jobStart, DEFAULT_DAYS * 3);
  const span = Math.max(1, Math.round((toDate(jobEnd).getTime() - toDate(jobStart).getTime()) / DAY));
  const assumed: string[] = [];
  const placed = lines.map((l) => {
    if (isIso(l.start)) return { ...l, start: l.start, days: Math.max(1, l.days || DEFAULT_DAYS) };
    assumed.push(l.label);
    return { ...l, start: jobStart, days: span };
  }).sort((a, b) => a.start!.localeCompare(b.start!));

  const total = placed.reduce((a, l) => a + l.amount, 0);
  const parts: (CfPart & { date: string })[] = [];
  const balance = new Map(placed.map((l) => [l.id, l.amount]));

  // Mobilization: a share of the contract, billed at the start, taken from the first line items.
  const mob = Math.round((total * (terms.mobilizationPct || 0)) / 100);
  if (mob > 0) {
    let left = mob;
    for (const l of placed) {
      if (left <= 0) break;
      const take = Math.min(left, balance.get(l.id)!);
      balance.set(l.id, balance.get(l.id)! - take);
      left -= take;
    }
    parts.push({ date: jobStart, lineId: null, label: 'Mobilization', kind: 'mobilization', amount: mob - Math.max(0, left) });
  }
  const retPct = terms.retainagePct || 0;
  let held = 0;
  const progress = terms.progress || 'monthly';
  for (const l of placed) {
    // Line item start: a share of the line for materials, when it starts.
    const st = Math.min(balance.get(l.id)!, Math.round((l.amount * (terms.lineStartPct || 0)) / 100));
    if (st > 0) { parts.push({ date: l.start!, lineId: l.id, label: `${l.label} — start`, kind: 'start', amount: st }); balance.set(l.id, balance.get(l.id)! - st); }
    const rest = balance.get(l.id)!;
    if (rest <= 0) continue;
    const dates = progressDates(l.start!, l.days!, progress);
    splitEven(rest, dates.length).forEach((amt, i) => {
      const keep = Math.round((amt * retPct) / 100);
      held += keep;
      const last = i === dates.length - 1;
      parts.push({ date: dates[i], lineId: l.id, label: `${l.label} — ${progress === 'startEnd' ? 'completion' : last && dates.length > 1 ? 'final progress' : `progress ${i + 1}/${dates.length}`}`, kind: progress === 'startEnd' ? 'completion' : 'progress', amount: amt - keep });
    });
  }
  if (held > 0) parts.push({ date: jobEnd, lineId: null, label: 'Retainage released', kind: 'retainage', amount: held });

  const byDate = new Map<string, CfInvoice>();
  for (const p of parts) {
    const inv = byDate.get(p.date) || { date: p.date, amount: 0, parts: [] };
    inv.amount += p.amount;
    inv.parts.push({ lineId: p.lineId, label: p.label, kind: p.kind, amount: p.amount });
    byDate.set(p.date, inv);
  }
  const invoices = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  const monthMap = new Map<string, number>();
  for (const i of invoices) monthMap.set(i.date.slice(0, 7), (monthMap.get(i.date.slice(0, 7)) || 0) + i.amount);
  let cum = 0;
  const months = [...monthMap.entries()].sort().map(([month, amount]) => { cum += amount; return { month, amount, cumulative: cum }; });
  return { total, invoices, months, assumed, start: jobStart, end: jobEnd };
}

/** Share the estimate's total (GR, GL, profit and all) over its lines by their price, so the lines add up to the contract. */
export function allocateTotal(lines: { id: string; price: number }[], totalProject: number): Map<string, number> {
  const sum = lines.reduce((a, l) => a + Math.max(0, l.price), 0);
  const out = new Map<string, number>();
  if (sum <= 0) return out;
  let given = 0;
  const pos = lines.filter((l) => l.price > 0);
  pos.forEach((l, i) => {
    const amt = i === pos.length - 1 ? totalProject - given : Math.round((l.price / sum) * totalProject);
    given += amt;
    out.set(l.id, amt);
  });
  return out;
}
