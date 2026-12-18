import { deliveryLines, deliveryRows } from './delivery-lines';

describe('delivery item lines (Dec 4)', () => {
  it('lists each item on its own line; an older single-line delivery still reads as one line', () => {
    const r = { supplier: 'Milgard', poRef: 'T-55', receivedBy: 'George', lines: [{ id: 'a', item: 'Windows', qty: 10, condition: 'good', notes: 'Bedroom set', photo: { name: 'win.jpg' } }, { id: 'b', item: 'Sliding doors', qty: 3, condition: 'damaged' }, { id: 'c' }] };
    expect(deliveryLines(r)).toHaveLength(2);
    expect(deliveryRows(r)).toEqual([
      { supplier: 'Milgard', poRef: 'T-55', receivedBy: 'George', notes: '', items: 'Windows', qty: 10, condition: 'good', lineNotes: 'Bedroom set', photo: 'win.jpg' },
      { supplier: 'Milgard', poRef: 'T-55', receivedBy: 'George', notes: '', items: 'Sliding doors', qty: 3, condition: 'damaged', lineNotes: '', photo: '' },
    ]);
    expect(deliveryLines({ items: '40 sheets ply', qty: 40, condition: 'good' })).toEqual([{ item: '40 sheets ply', qty: 40, condition: 'good', notes: '', photo: null }]);
    expect(deliveryLines({ supplier: 'X' })).toEqual([]);
  });
});
