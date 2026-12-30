/**
 * Dec 18 (Astrid): some subtasks were saved twice -- the same add sent again
 * moments later (a double Enter, a retry). The same key within the window gets
 * the first one's result instead of making another. A failed first try is
 * forgotten, so trying again works.
 */
export class RecentOnce<T> {
  private seen = new Map<string, { at: number; done: Promise<T> }>();
  constructor(private readonly windowMs = 10_000, private readonly now: () => number = Date.now) {}
  run(key: string, make: () => Promise<T>): Promise<T> {
    const t = this.now();
    for (const [k, v] of this.seen) if (t - v.at >= this.windowMs) this.seen.delete(k);
    const hit = this.seen.get(key);
    if (hit) return hit.done;
    const done = make();
    this.seen.set(key, { at: t, done });
    done.catch(() => { if (this.seen.get(key)?.done === done) this.seen.delete(key); });
    return done;
  }
}

/** Same parent, same title (any case/spacing), same person. */
export const subtaskKey = (dto: { parentId?: string; title?: string; assigneeId?: string; assignee?: string }) =>
  [dto.parentId, String(dto.title || '').trim().replace(/\s+/g, ' ').toLowerCase(), dto.assigneeId || String(dto.assignee || '').trim().toLowerCase()].join('|');
