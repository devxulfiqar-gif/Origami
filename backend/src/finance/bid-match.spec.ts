import { matchScopes, tradeWords } from './bid-match';

describe('bid package sub matching (Dec 10: drywall → drywall subs)', () => {
  it('keeps the trade words, drops filler and plurals', () => {
    expect([...tradeWords('Drywall & Taping — interior walls')]).toEqual(['drywall', 'taping', 'wall']);
    expect([...tradeWords('Doors and Hardware')]).toEqual(['door', 'hardware']);
    expect([...tradeWords('General work')]).toEqual([]);
  });
  const scopes = [{ title: 'Drywall', csi: '09 21 16' }];
  it('matches by licence division', () => {
    expect(matchScopes(scopes, { divisions: ['09'], names: [] })).toEqual({ divisions: ['09'], words: [] });
  });
  it('matches by trade name when no licence is set', () => {
    expect(matchScopes(scopes, { divisions: [], names: ['Drywall / metal framing', null] })).toEqual({ divisions: [], words: ['drywall'] });
  });
  it('a framing or electrical sub does not match drywall', () => {
    expect(matchScopes(scopes, { divisions: ['06'], names: ['Rough framing'] })).toEqual({ divisions: [], words: [] });
    expect(matchScopes(scopes, { divisions: ['26'], names: ['Electrical'] })).toEqual({ divisions: [], words: [] });
  });
});
