import { mergeRfiInto } from './rfi-merge';

describe('Merging RFIs (Nov 28 deck)', () => {
  const keep: any = { number: 'RFI-001', subject: 'Beam size', question: 'What size is the beam?', suggestion: '', attachments: [{ id: 'A1' }], drawings: [{ fileId: 'F1', name: 'A2.01', page: 1 }], cc: [{ name: 'Ann', email: 'ann@x.com' }], notes: [{ id: 'N1', at: '2026-12-01', by: 'Ed', text: 'one' }] };
  const dup: any = { number: 'RFI-004', subject: 'Header beam', question: 'Header over the door?', suggestion: 'Use a 4x12', attachments: [{ id: 'A1' }, { id: 'A2' }], drawings: [{ fileId: 'F1', name: 'A2.01', page: 1 }, { fileId: 'F2', name: 'S1', page: 2 }], cc: [{ name: 'ANN', email: 'Ann@x.com' }, { name: 'Bo' }], notes: [{ id: 'N0', at: '2026-11-30', by: 'Bo', text: 'zero' }] };

  it('takes the other questions under their number, without doubling files, drawings or people', () => {
    const m = mergeRfiInto(keep, [dup]);
    expect(m.question).toBe('What size is the beam?\n\n— From RFI-004: Header beam\nHeader over the door?');
    expect(m.suggestion).toBe('— From RFI-004: Header beam\nUse a 4x12');
    expect(m.attachments!.map((a: any) => a.id)).toEqual(['A1', 'A2']);
    expect(m.drawings!.map((d: any) => d.fileId)).toEqual(['F1', 'F2']);
    expect(m.cc!.map((c: any) => c.name)).toEqual(['Ann', 'Bo']);
    expect(m.notes!.map((n: any) => n.id)).toEqual(['N0', 'N1']);
  });
});
