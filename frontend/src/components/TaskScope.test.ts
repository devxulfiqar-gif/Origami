import { describe, expect, it } from 'vitest';
import { namesAPerson, withParents } from './TaskScope';

describe('filtering the board by a person', () => {
  const pool = [
    { id: 'parent', parentId: null },
    { id: 'sub', parentId: 'parent' },
    { id: 'other', parentId: null },
  ];

  it('keeps the parent of a matching subtask, so the subtask can be seen', () => {
    expect(withParents([pool[1]], pool).map((t) => t.id)).toEqual(['parent', 'sub']);
  });

  it('adds nothing else', () => {
    expect(withParents([pool[2]], pool).map((t) => t.id)).toEqual(['other']);
    expect(withParents([], pool)).toEqual([]);
  });

  it('knows when the list is narrowed to one person', () => {
    expect(namesAPerson('mine', '')).toBe(true);
    expect(namesAPerson('assigned', 'U-1')).toBe(true);
    expect(namesAPerson('assigned', '')).toBe(false);
    expect(namesAPerson('all', 'U-1')).toBe(false);
  });
});
