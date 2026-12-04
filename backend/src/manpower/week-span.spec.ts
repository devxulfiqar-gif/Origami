import { weekSpanDates, cleanSpan } from './weekly-report.service';

describe('weekly report week (Dec 4)', () => {
  it('Monday–Sunday (default), Monday–Friday, or Saturday–Friday around any day', () => {
    // Thursday 2026-12-03
    expect(weekSpanDates('2026-12-03')).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(weekSpanDates('2026-12-03', 'mon-fri')).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
    expect(weekSpanDates('2026-12-03', 'sat-fri')).toEqual(['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
    expect(weekSpanDates('2026-12-05', 'sat-fri')[0]).toBe('2026-12-05'); // a Saturday starts its own week
    expect(cleanSpan('nope')).toBe('mon-sun');
  });
});
