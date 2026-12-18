import { weekSpanDates, cleanSpan } from './weekly-report.service';

describe('weekly report week (Dec 4)', () => {
  it('Monday–Sunday, Monday–Friday, or Saturday–Friday around any day', () => {
    // Thursday 2026-12-03
    expect(weekSpanDates('2026-12-03', 'mon-sun')).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(weekSpanDates('2026-12-03', 'mon-fri')).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
    expect(weekSpanDates('2026-12-03', 'sat-fri')).toEqual(['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
    expect(weekSpanDates('2026-12-05', 'sat-fri')[0]).toBe('2026-12-05'); // a Saturday starts its own week
    expect(cleanSpan('nope')).toBe('sun-sat');
  });

  it('Sunday–Saturday is the default (Nov 28 deck)', () => {
    expect(weekSpanDates('2026-12-03')).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
    expect(weekSpanDates('2026-12-06', 'sun-sat')[0]).toBe('2026-12-06'); // a Sunday starts its own week
    expect(weekSpanDates('2026-12-05', 'sun-sat')[6]).toBe('2026-12-05'); // a Saturday ends it
  });
});
