import { actualConflict, cleanLinks, cleanTaskType, earliestStart, linksOf, relinkOnDeactivate, restoreOnReactivate } from './schedule-links';

describe('schedule links (Nov 28 deck)', () => {
  it('cleans links: types, lag, no self or repeats', () => {
    expect(cleanLinks([{ id: 'a', type: 'ss', lag: 2.4 }, { id: 'a' }, { id: 'me' }, 'b', { id: 'c', type: 'XX' }], 'me'))
      .toEqual([{ id: 'a', type: 'SS', lag: 2 }, { id: 'b', type: 'FS', lag: 0 }, { id: 'c', type: 'FS', lag: 0 }]);
    expect(cleanLinks(null)).toEqual([]);
  });

  it('reads the old id-only list as finish-to-start', () => {
    expect(linksOf({ dependsOn: ['x'] })).toEqual([{ id: 'x', type: 'FS', lag: 0 }]);
    expect(linksOf({ deps: [], dependsOn: ['x'] })).toEqual([]);
  });

  it('knows the task types', () => {
    expect(cleanTaskType('Inspection')).toBe('inspection');
    expect(cleanTaskType('other')).toBeNull();
  });

  it('works out the earliest start for FS, SS and FF with lag', () => {
    const all = [{ id: 'p', startDate: '2026-01-01', endDate: '2026-01-10' }];
    const t = (type: string, lag: number) => ({ id: 't', startDate: '2026-01-01', endDate: '2026-01-04', deps: [{ id: 'p', type, lag }] });
    expect(earliestStart(t('FS', 0), all)).toBe('2026-01-11');
    expect(earliestStart(t('FS', 5), all)).toBe('2026-01-16');
    expect(earliestStart(t('SS', 2), all)).toBe('2026-01-03');
    expect(earliestStart(t('FF', 0), all)).toBe('2026-01-07'); // ends on the 10th
    expect(earliestStart({ id: 't', deps: [{ id: 'nope' }] }, all)).toBeNull();
  });

  it('re-links dependents through a deactivated task and restores them', () => {
    const gone = { id: 'b', deps: [{ id: 'a', type: 'FS', lag: 1 }] };
    const rows = [{ id: 'c', deps: [{ id: 'b', type: 'FS', lag: 2 }, { id: 'z', type: 'SS', lag: 0 }] }, { id: 'd', deps: [{ id: 'b' }] }, { id: 'e', deps: [] }];
    const out = relinkOnDeactivate(gone, rows, { d: [{ id: 'z', type: 'FF', lag: 0 }] });
    expect(out.map((o) => o.id)).toEqual(['c', 'd']);
    expect(out[0].deps).toEqual([{ id: 'z', type: 'SS', lag: 0 }, { id: 'a', type: 'FS', lag: 3 }]);
    expect(out[1].deps).toEqual([{ id: 'z', type: 'FF', lag: 0 }]);
    expect(out[0].saved).toEqual({ by: 'b', deps: [{ id: 'b', type: 'FS', lag: 2 }, { id: 'z', type: 'SS', lag: 0 }] });
    const back = restoreOnReactivate('b', [{ id: 'c', depsSaved: out[0].saved }, { id: 'x', depsSaved: { by: 'q', deps: [] } }]);
    expect(back).toEqual([{ id: 'c', deps: [{ id: 'b', type: 'FS', lag: 2 }, { id: 'z', type: 'SS', lag: 0 }] }]);
  });

  it('flags a daily log vs internal date conflict until one is picked', () => {
    expect(actualConflict({ start: '2026-01-02' }, { start: '2026-01-03' }, null)).toEqual(['start']);
    expect(actualConflict({ start: '2026-01-02' }, { start: '2026-01-03' }, { start: '2026-01-02|2026-01-03' })).toEqual([]);
    expect(actualConflict({ start: '2026-01-02', end: '2026-01-05' }, { start: '2026-01-02' }, null)).toEqual([]);
  });
});
