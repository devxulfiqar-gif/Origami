import { RecentOnce, subtaskKey } from './recent-once';

describe('RecentOnce (Dec 18: duplicate subtasks)', () => {
  it('a repeat within the window gets the first result, not a second save', async () => {
    let t = 0; let made = 0;
    const once = new RecentOnce<number>(10_000, () => t);
    const make = () => Promise.resolve(++made);
    expect(await once.run('k', make)).toBe(1);
    t = 3_000;
    expect(await once.run('k', make)).toBe(1);
    expect(made).toBe(1);
    t = 20_000;
    expect(await once.run('k', make)).toBe(2);
  });
  it('two at once share one save', async () => {
    let made = 0;
    const once = new RecentOnce<number>();
    const make = () => new Promise<number>((r) => setTimeout(() => r(++made), 5));
    const [a, b] = await Promise.all([once.run('k', make), once.run('k', make)]);
    expect([a, b, made]).toEqual([1, 1, 1]);
  });
  it('forgets a failed save so trying again works', async () => {
    const once = new RecentOnce<number>();
    await expect(once.run('k', () => Promise.reject(new Error('down')))).rejects.toThrow('down');
    expect(await once.run('k', () => Promise.resolve(7))).toBe(7);
  });
  it('keys on parent, title and person', () => {
    expect(subtaskKey({ parentId: 'T1', title: ' Order  Tile ', assigneeId: 'U1' })).toBe(subtaskKey({ parentId: 'T1', title: 'order tile', assigneeId: 'U1' }));
    expect(subtaskKey({ parentId: 'T1', title: 'Order tile', assigneeId: 'U1' })).not.toBe(subtaskKey({ parentId: 'T1', title: 'Order tile', assigneeId: 'U2' }));
  });
});
