import { describe, expect, it } from 'vitest';
import { earliestStart, logActuals, relinkOnDeactivate } from './scheduleLinks';

describe('schedule links (frontend copy)', () => {
  it('reads actual dates from filed daily logs that name the task', () => {
    const logs = [
      { date: '2026-02-03', status: 'approved', sections: { subs: { rows: [{ work: 'Pour concrete at footings' }] } } },
      { date: '2026-02-01', status: 'submitted', sections: { notes: [{ text: 'Started pour concrete prep' }] } },
      { date: '2026-02-05', status: 'draft', sections: { subs: { rows: [{ work: 'Pour concrete' }] } } },
      { date: '2026-02-04', status: 'approved', notes: 'Rain day' },
    ];
    expect(logActuals(logs, 'Pour Concrete')).toEqual({ start: '2026-02-01', end: '2026-02-03' });
    expect(logActuals(logs, 'Dig')).toEqual({ start: null, end: null });
  });

  it('matches the backend rules', () => {
    expect(earliestStart({ id: 't', deps: [{ id: 'p', type: 'FS', lag: 5 }] }, [{ id: 'p', startDate: '2026-01-01', endDate: '2026-01-10' }])).toBe('2026-01-16');
    expect(relinkOnDeactivate({ id: 'b', deps: [{ id: 'a' }] }, [{ id: 'c', deps: [{ id: 'b' }] }])[0].deps).toEqual([{ id: 'a', type: 'FS', lag: 0 }]);
  });
});
