import { describe, it, expect } from 'vitest';
import { newActions, matchNewActions } from './newActions';

const all = () => true;
describe('newActions', () => {
  it('offers nothing to outside accounts', () => {
    expect(newActions(all, { internal: false, superintendent: false })).toEqual([]);
  });
  it('keeps only what the person may manage', () => {
    const can = (m: string) => m === 'rfis';
    expect(newActions(can, { internal: true, superintendent: false }).map((a) => a.key)).toEqual(['rfi']);
  });
  it('offers the daily report only to superintendents', () => {
    expect(newActions(all, { internal: true, superintendent: false }).some((a) => a.key === 'daily')).toBe(false);
    expect(newActions(all, { internal: true, superintendent: true }).some((a) => a.key === 'daily')).toBe(true);
  });
});

describe('matchNewActions', () => {
  const acts = newActions(all, { internal: true, superintendent: true });
  it('matches by name with or without "new"', () => {
    expect(matchNewActions(acts, 'new rfi').map((a) => a.key)).toEqual(['rfi']);
    expect(matchNewActions(acts, 'rfi').map((a) => a.key)).toEqual(['rfi']);
    expect(matchNewActions(acts, 'change').map((a) => a.key)).toEqual(['co']);
  });
  it('lists everything for a bare "new"', () => {
    expect(matchNewActions(acts, 'new ').length).toBe(acts.length);
  });
  it('lists nothing for unrelated words', () => {
    expect(matchNewActions(acts, 'perez')).toEqual([]);
  });
});
