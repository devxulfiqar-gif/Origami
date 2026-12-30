import { digestText } from './digest-text';
import { NOTIFY_EVENTS } from './matrix';

describe('digestText (Dec 18: say what the updates are)', () => {
  const a = NOTIFY_EVENTS[0].key, b = NOTIFY_EVENTS[2].key;
  it('names each kind with its first items and how many more', () => {
    const t = digestText('daily', [
      { event: a, title: 'Jordan Lee' }, { event: a, title: 'Maya Patel' }, { event: a, title: 'Sam Nguyen' },
      { event: b, title: 'Chris Ortega moved to Proposal Sent' },
    ], 'https://x/notifications?digest=daily');
    expect(t).toContain('Your daily digest — 4 updates:');
    expect(t).toContain(`${NOTIFY_EVENTS[0].label} (3): Jordan Lee; Maya Patel; +1 more`);
    expect(t).toContain(`${NOTIFY_EVENTS[2].label} (1): Chris Ortega moved to Proposal Sent`);
    expect(t.endsWith('See all: https://x/notifications?digest=daily')).toBe(true);
  });
  it('stays short when there are many kinds', () => {
    const list = NOTIFY_EVENTS.flatMap((e) => [{ event: e.key, title: 'A fairly long title for this update that goes on and on' }]);
    const t = digestText('weekly', list, 'https://x/n');
    expect(t.length).toBeLessThanOrEqual(600);
    expect(t).toMatch(/\+\d+ more kinds? of update/);
    expect(t.endsWith('See all: https://x/n')).toBe(true);
  });
});
