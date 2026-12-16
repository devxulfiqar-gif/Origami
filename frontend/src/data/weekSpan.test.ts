import { describe, expect, it } from 'vitest';
import { weekSpanDates } from './weekSpan';

describe('weekly report week (Dec 4)', () => {
  it('matches the server: Mon–Sun, Mon–Fri, Sat–Fri', () => {
    expect(weekSpanDates('2026-12-03', 'mon-sun')).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(weekSpanDates('2026-12-03', 'mon-fri')).toHaveLength(5);
    expect(weekSpanDates('2026-12-03', 'sat-fri')[0]).toBe('2026-11-28');
    expect(weekSpanDates('2026-12-05', 'sat-fri')[0]).toBe('2026-12-05');
    expect(weekSpanDates('2026-12-03')[0]).toBe('2026-11-29'); // Sunday – Saturday by default
    expect(weekSpanDates('2026-12-06')[0]).toBe('2026-12-06');
  });
});
