import { PDFDocument } from 'pdf-lib';
import { flattenPdf, visibleBox, zeroOrigin } from './markups';
import { appendDrawings } from '../rfis/rfi-drawings';

/** A CAD-style sheet: the page box starts at (100, -800), not (0, 0). */
async function offsetSheet() {
  const doc = await PDFDocument.create();
  const p = doc.addPage([1000, 600]);
  p.setMediaBox(100, -800, 1000, 600);
  return doc;
}

describe('pages whose box does not start at (0, 0) (R89 loose end)', () => {
  it('works out the visible box like a viewer', () => {
    expect(visibleBox({ x: 0, y: 0, width: 100, height: 100 }, { x: 10, y: 20, width: 50, height: 40 })).toEqual({ x: 10, y: 20, width: 50, height: 40 });
    expect(visibleBox({ x: 0, y: 0, width: 100, height: 100 }, { x: 80, y: 80, width: 50, height: 50 })).toEqual({ x: 80, y: 80, width: 20, height: 20 });
    // A crop off the page entirely: fall back to the MediaBox.
    expect(visibleBox({ x: 0, y: 0, width: 100, height: 100 }, { x: 200, y: 200, width: 10, height: 10 })).toEqual({ x: 0, y: 0, width: 100, height: 100 });
  });

  it('moves an offset page to (0, 0), keeping its size', async () => {
    const doc = await offsetSheet();
    const page = doc.getPage(0);
    expect(zeroOrigin(page)).toEqual({ x: 100, y: -800 });
    expect(page.getMediaBox()).toEqual({ x: 0, y: 0, width: 1000, height: 600 });
    expect(page.getCropBox()).toEqual({ x: 0, y: 0, width: 1000, height: 600 });
    // A second call does nothing.
    expect(zeroOrigin(page)).toEqual({ x: 0, y: 0 });
  });

  it('a page cropped to part of the sheet becomes just that part', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([1000, 600]);
    page.setCropBox(50, 0, 900, 600);
    zeroOrigin(page);
    expect(page.getMediaBox()).toEqual({ x: 0, y: 0, width: 900, height: 600 });
  });

  it('flattening and the RFI drawing page use the shifted page', async () => {
    const sheet = await offsetSheet();
    const bytes = await sheet.save();
    const flat = await PDFDocument.load(await flattenPdf(bytes, [{ page: 1, kind: 'rect', data: { points: [[0.4, 0.4], [0.6, 0.6]], color: '#e00', width: 2 } as any }]));
    expect(flat.getPage(0).getMediaBox()).toEqual({ x: 0, y: 0, width: 1000, height: 600 });
    const form = await PDFDocument.create(); form.addPage([612, 792]);
    const out = await PDFDocument.load(await appendDrawings(await form.save(), [{ bytes, page: 1, title: 'S-1', marks: [{ page: 1, kind: 'rect', data: { points: [[0.4, 0.4], [0.6, 0.6]], color: '#e00', width: 2 } as any }] }]));
    const crop = out.getPage(1).getCropBox();
    // Cropped around the markup (40-60% across), inside the sheet.
    expect(crop.x).toBeGreaterThanOrEqual(0); expect(crop.x).toBeLessThan(400);
    expect(crop.x + crop.width).toBeGreaterThan(600); expect(crop.x + crop.width).toBeLessThanOrEqual(1000);
  });
});
