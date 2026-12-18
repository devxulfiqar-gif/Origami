/** Dec 4 sync (Edward): crews keep different weeks -- the same rule as the server's weekSpanDates.
 *  Nov 28 deck: Sunday – Saturday is the default, and each project keeps its own week. */
export type WeekSpan = 'sun-sat' | 'mon-sun' | 'mon-fri' | 'sat-fri';
export const DEFAULT_WEEK_SPAN: WeekSpan = 'sun-sat';
export const WEEK_SPAN_LABEL: Record<WeekSpan, string> = { 'sun-sat': 'Sunday – Saturday', 'mon-sun': 'Monday – Sunday', 'mon-fri': 'Monday – Friday', 'sat-fri': 'Saturday – Friday' };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plus = (day: string, n: number) => { const d = new Date(day + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };
const dow = (day: string) => new Date(day + 'T12:00:00').getDay(); // 0 = Sunday

export const isWeekSpan = (v: unknown): v is WeekSpan => typeof v === 'string' && v in WEEK_SPAN_LABEL;

export function weekSpanDates(anyDay: string, span: WeekSpan = DEFAULT_WEEK_SPAN): string[] {
  if (span === 'sun-sat') { const start = plus(anyDay, -dow(anyDay)); return Array.from({ length: 7 }, (_, i) => plus(start, i)); }
  if (span === 'sat-fri') { const start = plus(anyDay, -((dow(anyDay) + 1) % 7)); return Array.from({ length: 7 }, (_, i) => plus(start, i)); }
  const monday = plus(anyDay, -((dow(anyDay) + 6) % 7));
  return Array.from({ length: span === 'mon-fri' ? 5 : 7 }, (_, i) => plus(monday, i));
}
