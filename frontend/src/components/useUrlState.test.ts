import { describe, it, expect } from 'vitest';
import { withParam } from './useUrlState';

describe('withParam', () => {
  it('sets a value and keeps other params', () => {
    const p = withParam(new URLSearchParams('rfi=R1&project=4'), 'q', 'footing');
    expect(p.get('q')).toBe('footing');
    expect(p.get('rfi')).toBe('R1');
    expect(p.get('project')).toBe('4');
  });
  it('drops the key for the default or an empty value', () => {
    expect(withParam(new URLSearchParams('status=open&x=1'), 'status', 'all', 'all').has('status')).toBe(false);
    expect(withParam(new URLSearchParams('q=a'), 'q', '').toString()).toBe('');
  });
  it('does not change the params it was given', () => {
    const src = new URLSearchParams('q=a');
    withParam(src, 'q', 'b');
    expect(src.get('q')).toBe('a');
  });
});
