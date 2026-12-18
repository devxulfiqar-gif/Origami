import { cleanMarkup, cleanTrail, nextMarkupNo, MARKUP_NAME_MAX } from './markups';

describe('Markup items (Nov 28 deck)', () => {
  const base = { kind: 'pen', page: 1, data: { points: [[0.1, 0.1], [0.2, 0.2]] } };

  it('keeps a short name of at most 25 characters', () => {
    const c = cleanMarkup({ ...base, data: { ...base.data, name: '  Toilet   change in the master bath now ' } });
    expect(c.data.name).toBe('Toilet change in the mast');
    expect(c.data.name!.length).toBe(MARKUP_NAME_MAX);
  });

  it('numbers the next markup one past the highest', () => {
    expect(nextMarkupNo([])).toBe(1);
    expect(nextMarkupNo([{ data: { no: 3 } }, { data: {} }, { data: { no: 7 } }])).toBe(8);
  });

  it('keeps only well-formed trail entries', () => {
    const t = cleanTrail([
      { id: 'a', at: '2026-12-01T00:00:00Z', kind: 'note', text: ' Called the plumber ', by: 'Edward' },
      { id: 'b', at: '2026-12-02T00:00:00Z', kind: 'photo', fileId: 'F1', name: 'p.jpg' },
      { id: 'c', at: '2026-12-02T00:00:00Z', kind: 'virus' },
      null,
    ]);
    expect(t.map((e) => e.id)).toEqual(['a', 'b']);
    expect(t[0].text).toBe('Called the plumber');
  });
});
