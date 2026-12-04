/** Dec 4 sync (Edward): crews keep different weeks -- the same rule as the server's weekSpanDates. */
export type WeekSpan = 'mon-sun' | 'mon-fri' | 'sat-fri';
export const WEEK_SPAN_LABEL: Record<WeekSpan, string> = { 'mon-sun': 'Monday – Sunday', 'mon-fri': 'Monday – Friday', 'sat-fri': 'Saturday – Friday' };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plus = (day: string, n: number) => { const d = new Date(day + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };
const dow = (day: string) => new Date(day + 'T12:00:00').getDay(); // 0 = Sunday

export function weekSpanDates(anyDay: string, span: WeekSpan = 'mon-sun'): string[] {
  if (span === 'sat-fri') { const start = plus(anyDay, -((dow(anyDay) + 1) % 7)); return Array.from({ length: 7 }, (_, i) => plus(start, i)); }
  const monday = plus(anyDay, -((dow(anyDay) + 6) % 7));
  return Array.from({ length: span === 'mon-fri' ? 5 : 7 }, (_, i) => plus(monday, i));
}
const KEY = 'weeklyReport.span';
export const savedSpan = (): WeekSpan => { try { const v = localStorage.getItem(KEY); return v === 'mon-fri' || v === 'sat-fri' ? v : 'mon-sun'; } catch { return 'mon-sun'; } };
export const saveSpan = (v: WeekSpan) => { try { localStorage.setItem(KEY, v); } catch { /* private window */ } };
