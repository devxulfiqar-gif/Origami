import { describe, expect, it } from 'vitest';
import { narrowsToPerson, withParents } from './TaskScope';

describe('withParents', () => {
  const pool = [
    { id: 'p1', parentId: null },
    { id: 's1', parentId: 'p1' },
    { id: 'p2', parentId: null },
  ];
  it('brings back the parent of a matched subtask so it can show on the board', () => {
    expect(withParents([pool[1]], pool).map((t) => t.id)).toEqual(['s1', 'p1']);
  });
  it('leaves the list alone when parents are already there or nothing is a subtask', () => {
    expect(withParents([pool[0], pool[1]], pool).map((t) => t.id)).toEqual(['p1', 's1']);
    expect(withParents([pool[2]], pool).map((t) => t.id)).toEqual(['p2']);
  });
});

describe('narrowsToPerson', () => {
  it('is true for my tasks, from me, and a picked person', () => {
    expect(narrowsToPerson('mine', '')).toBe(true);
    expect(narrowsToPerson('fromMe', '')).toBe(true);
    expect(narrowsToPerson('assigned', 'u1')).toBe(true);
    expect(narrowsToPerson('from', 'u1')).toBe(true);
  });
  it('is false for everyone, or Assigned with nobody picked', () => {
    expect(narrowsToPerson('all', 'u1')).toBe(false);
    expect(narrowsToPerson('assigned', '')).toBe(false);
  });
});
