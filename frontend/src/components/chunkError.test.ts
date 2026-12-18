import { describe, expect, it } from 'vitest';
import { isChunkError } from './chunkError';

describe('isChunkError', () => {
  it('spots the browsers’ failed page-file messages', () => {
    expect(isChunkError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/A-1.js'))).toBe(true);
    expect(isChunkError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isChunkError(new Error('error loading dynamically imported module'))).toBe(true);
  });
  it('leaves ordinary errors alone', () => {
    expect(isChunkError(new Error('Cannot read properties of undefined'))).toBe(false);
    expect(isChunkError(null)).toBe(false);
  });
});
