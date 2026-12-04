import { describe, expect, it } from 'vitest';
import { isNewChange, NEW_DOTS_FROM } from './changeDots';

describe('change dots (Dec 4)', () => {
  it('red only for someone else’s change since you last looked', () => {
    const ch = { at: '2026-12-06T10:00:00Z', by: 'Astrid Rivas' };
    expect(isNewChange(ch, undefined, 'Edward C')).toBe(true);
    expect(isNewChange(ch, '2026-12-06T09:00:00Z', 'Edward C')).toBe(true);
    expect(isNewChange(ch, '2026-12-06T11:00:00Z', 'Edward C')).toBe(false);
    expect(isNewChange(ch, undefined, 'astrid rivas')).toBe(false);
    expect(isNewChange(undefined, undefined, 'x')).toBe(false);
  });
  it('changes from before red dots existed are orange', () => {
    expect(isNewChange({ at: '2026-12-01T10:00:00Z', by: 'A' }, undefined, 'B')).toBe(false);
    expect(NEW_DOTS_FROM < '2026-12-06').toBe(true);
  });
});
