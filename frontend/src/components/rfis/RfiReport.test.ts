import { describe, expect, it } from 'vitest';
import { rfiTimeline } from './RfiReport';

describe('RFI report timeline (Dec 4)', () => {
  it('notes, loose files and history in the order they happened', () => {
    const t = rfiTimeline({
      history: [{ at: '2026-12-01T09:00:00Z', by: 'Astrid', action: 'created' }, { at: '2026-12-03T09:00:00Z', by: 'Pat', action: 'published' }],
      notes: [{ id: 'n1', at: '2026-12-02T10:00:00Z', by: 'George', text: 'Pendant height?', attachmentIds: ['a1'] }],
      attachments: [{ id: 'a1', name: 'site.jpg' } as any, { id: 'a2', name: 'sketch.png', uploadedAt: '2026-12-02T08:00:00Z' } as any],
    } as any);
    expect(t.map((x) => x.text || x.files[0]?.name)).toEqual(['Created', 'sketch.png', 'Pendant height?', 'Published']);
    expect(t[2].files.map((f) => f.name)).toEqual(['site.jpg']);
  });
});
