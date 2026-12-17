import { PDFDocument } from 'pdf-lib';
import { appendDrawings, appendReport, cropAround, drawPagePlacement, pdfSafe, placeOnPage, tocPageCount, tocRows, withoutLinks } from './rfi-drawings';

describe('RFI PDF with its drawings (Nov 19)', () => {
  it('crops to the area around the markups, with room around them', () => {
    const box = cropAround([{ data: { points: [[0.5, 0.5], [0.55, 0.52]] } as any }], 2592, 1728, 0);
    expect(box.x).toBeGreaterThan(0); expect(box.width).toBeLessThan(2592);
    expect(box.x).toBeLessThan(0.5 * 2592); expect(box.x + box.width).toBeGreaterThan(0.55 * 2592);
    // No markups: the whole sheet.
    expect(cropAround([], 100, 50, 0)).toEqual({ x: 0, y: 0, width: 100, height: 50 });
  });

  it('adds one cropped, labelled page per sheet after the form', async () => {
    const form = await PDFDocument.create(); form.addPage([612, 792]);
    const sheet = await PDFDocument.create(); sheet.addPage([2592, 1728]); sheet.addPage([2592, 1728]);
    const out = await appendDrawings(await form.save(), [{ bytes: await sheet.save(), page: 2, title: 'A2.01 — Floor Plan · p. 2', marks: [{ page: 2, kind: 'rect', data: { points: [[0.4, 0.4], [0.6, 0.6]], color: '#e00', width: 2 } as any }] }]);
    const doc = await PDFDocument.load(out);
    expect(doc.getPageCount()).toBe(2);
    const crop = doc.getPage(1).getCropBox();
    expect(crop.width).toBeLessThan(2592);
    expect(crop.width).toBeGreaterThan(0.2 * 2592);
  });

  it('Nov 27: the report lists each item with its page, then one page per item', async () => {
    expect(tocPageCount(0)).toBe(0); expect(tocPageCount(26)).toBe(1); expect(tocPageCount(27)).toBe(2);
    const rows = tocRows([{ n: 1, kind: 'Cloud', label: 'Toilet change', sheet: 'A2.01 p. 2', origin: 'Ehsan', status: 'On the set' }, { n: 2, kind: 'Pen', label: '', sheet: 'A2.01 p. 2', origin: 'Ehsan', status: 'Draft (our team)' }], 2);
    expect(rows.map((r) => r.pdfPage)).toEqual([4, 5]);
    expect(pdfSafe('Toilet ✎ change — ok')).toBe('Toilet  change — ok');

    const form = await PDFDocument.create(); form.addPage([612, 792]);
    const sheet = await PDFDocument.create(); sheet.addPage([2592, 1728]); sheet.addPage([2592, 1728]);
    const bytes = await sheet.save();
    const mark = (x: number) => ({ page: 2, kind: 'cloud', data: { points: [[x, 0.4], [x + 0.1, 0.5]], color: '#e00', width: 2 } as any });
    const items = [1, 2].map((n) => ({ n, kind: 'Cloud', label: `Item ${n}`, sheet: 'A2.01 p. 2', origin: 'Ehsan', status: 'On the set', bytes, page: 2, mark: mark(n * 0.3), context: [mark(0.3), mark(0.6)], cacheKey: 'F|2' }));
    const out = await PDFDocument.load(await appendReport(await form.save(), { number: 'RFI-012', question: 'Can the toilet move 300mm to the east wall? '.repeat(6), items }));
    expect(out.getPageCount()).toBe(4); // form + contents + 2 items
    // Dec 10: each item is a letter page of its own, the drawing placed on it (not the sheet cropped in place).
    expect([out.getPage(2).getWidth(), out.getPage(2).getHeight()].sort()).toEqual([612, 792]);
  });

  it('Dec 10: an item that can’t be drawn has no page, and later pages don’t shift', async () => {
    const rows = tocRows([
      { n: 1, kind: 'Cloud', label: 'a', sheet: 's', origin: '', status: 'On the set' },
      { n: 2, kind: 'Cloud', label: 'b', sheet: 's', origin: '', status: 'On the set', drawn: false },
      { n: 3, kind: 'Cloud', label: 'c', sheet: 's', origin: '', status: 'On the set' },
    ], 1);
    expect(rows.map((r) => r.pdfPage)).toEqual([3, null, 4]);
    expect(rows[1].status).toMatch(/couldn’t be read/);
    const form = await PDFDocument.create(); form.addPage([612, 792]);
    const bad = { n: 1, kind: 'Cloud', label: 'x', sheet: 's', origin: '', status: 'On the set', bytes: new Uint8Array([1, 2, 3]), page: 1, mark: { page: 1, kind: 'cloud', data: { points: [[0.5, 0.5]], color: '#e00', width: 2 } as any } };
    const out = await PDFDocument.load(await appendReport(await form.save(), { number: 'RFI-1', items: [bad] }));
    expect(out.getPageCount()).toBe(2); // form + contents; no broken page
  });

  it('Dec 10: a sheet saved rotated is turned the right way up, its number by the markup', async () => {
    const crop = { width: 400, height: 200 };
    // Unrotated: straight through.
    expect(placeOnPage(10, 20, crop, 1, 0, 0, 0)).toEqual([10, 20]);
    // /Rotate 90 shows the sheet turned clockwise: the bottom-left corner ends up top-left.
    expect(placeOnPage(0, 0, crop, 1, 90, 0, 0)).toEqual([0, 400]);
    expect(placeOnPage(400, 200, crop, 1, 90, 0, 0)).toEqual([200, 0]);
    expect(drawPagePlacement(crop, 1, 90, 0, 0)).toEqual({ x: 0, y: 400, rotate: -90 });
    expect(placeOnPage(0, 0, crop, 1, 270, 0, 0)).toEqual([200, 0]);
    expect(drawPagePlacement(crop, 1, 270, 0, 0)).toEqual({ x: 200, y: 0, rotate: 90 });
    // A portrait sheet saved as landscape + /Rotate 90 makes a portrait page.
    const form = await PDFDocument.create(); form.addPage([612, 792]);
    const sheet = await PDFDocument.create(); const pg = sheet.addPage([1728, 2592]); pg.setRotation({ type: 'degrees', angle: 90 } as any);
    const item = { n: 1, kind: 'Cloud', label: 'x', sheet: 's', origin: '', status: 'On the set', bytes: await sheet.save(), page: 1, mark: { page: 1, kind: 'cloud', data: { points: [[0.2, 0.2], [0.8, 0.3]], color: '#e00', width: 2 } as any } };
    const out = await PDFDocument.load(await appendReport(await form.save(), { number: 'RFI-1', items: [item] }));
    expect(out.getPageCount()).toBe(3);
    expect(out.getPage(2).getRotation().angle).toBe(0);
  });

  it('Dec 10: items only -- just the drawing pages, for the report on screen', async () => {
    const sheet = await PDFDocument.create(); sheet.addPage([2592, 1728]);
    const item = { n: 1, kind: 'Cloud', label: 'x', sheet: 's', origin: '', status: 'On the set', bytes: await sheet.save(), page: 1, mark: { page: 1, kind: 'cloud', data: { points: [[0.2, 0.2], [0.4, 0.3]], color: '#e00', width: 2 } as any } };
    const empty = await (await PDFDocument.create()).save({ addDefaultPage: false });
    const out = await PDFDocument.load(await appendReport(empty, { number: 'RFI-1', items: [item, { ...item, n: 2 }], itemsOnly: true }));
    expect(out.getPageCount()).toBe(2);
  });

  it('Dec 10: links are taken out of the question printed on the drawings', () => {
    expect(withoutLinks('From 2 markups:\n1. Cloud (p.2): https://x.com/planroom?file=a&markup=b\n2. Pen (p.3): https://x.com/y')).toBe('From 2 markups:\n1. Cloud (p.2)\n2. Pen (p.3)');
  });
});
