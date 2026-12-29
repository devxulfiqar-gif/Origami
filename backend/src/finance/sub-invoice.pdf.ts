import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { METHOD_LABEL, usd } from './sub-invoice-flow';

/** What the one-click PDF shows: the invoice, every line, and what's left on the subcontract (Dec 29). */
export interface InvoiceDoc {
  company: string;
  number: string;
  statusLabel: string;
  project: string;
  subcontract: string;
  vendor: string;
  billTo?: string | null;
  issueDate: string | null;
  dueDate: string | null;
  notes?: string | null;
  lines: { milestone: string; subMilestone: string; description: string; budgetC: number; previousC: number; amountC: number }[];
  totalC: number;
  retentionPct: number;
  retentionC: number;
  netC: number;
  contract: { committedC: number; billedToDateC: number; remainingC: number };
  payment?: { date: string | null; method: string | null; ref: string | null } | null;
  history?: { at: string; by: string; action: string; comment?: string | null }[];
}

// The standard PDF fonts only carry Latin-1 and a few typographic marks.
const safe = (s: unknown) => String(s ?? '').replace(/\u2212/g, '-').replace(/[^\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u2039\u203A]/g, '?');
const money = (c: number) => safe(usd(c));
const date = (d: string | null | undefined) => (d ? new Date(d.length === 10 ? d + 'T12:00:00Z' : d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '—');

/** Break text into lines that fit the width. */
function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  for (const para of safe(text).split(/\n/)) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (font.widthOfTextAtSize(next, size) <= width) { line = next; continue; }
      if (line) out.push(line);
      line = word;
      while (font.widthOfTextAtSize(line, size) > width && line.length > 1) {
        let cut = line.length - 1;
        while (cut > 1 && font.widthOfTextAtSize(line.slice(0, cut), size) > width) cut--;
        out.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
    out.push(line);
  }
  return out;
}

export async function invoicePdf(d: InvoiceDoc): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(safe(`${d.number} — ${d.vendor}`));
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 612, H = 792, M = 48;
  const ink = rgb(0.09, 0.13, 0.12), muted = rgb(0.38, 0.42, 0.4), line = rgb(0.85, 0.86, 0.84), accent = rgb(0.09, 0.2, 0.15);
  let page: PDFPage = pdf.addPage([W, H]);
  let y = H - M;
  const text = (s: string, x: number, size = 10, f = font, color = ink) => page.drawText(safe(s), { x, y, size, font: f, color });
  const right = (s: string, xRight: number, size = 10, f = font, color = ink) => page.drawText(safe(s), { x: xRight - f.widthOfTextAtSize(safe(s), size), y, size, font: f, color });
  const room = (h: number) => { if (y - h < M + 20) { page = pdf.addPage([W, H]); y = H - M; } };

  // Header
  text(d.company, M, 16, bold, accent);
  right('INVOICE', W - M, 16, bold, accent);
  y -= 20;
  text(`From ${d.vendor}`, M, 10, font, muted);
  right(d.number, W - M, 12, bold);
  y -= 14;
  right(d.statusLabel, W - M, 10, font, muted);
  y -= 22;
  const facts: [string, string][] = [['Project', d.project], ['Subcontract', d.subcontract], ['Issued', date(d.issueDate)], ['Due', date(d.dueDate)]];
  if (d.billTo) facts.splice(2, 0, ['Bill to', d.billTo]);
  for (const [k, v] of facts) { text(k, M, 9, bold, muted); text(v, M + 80, 10); y -= 14; }
  y -= 10;

  // Lines
  const cols = { desc: M, budget: 380, prev: 455, amount: W - M };
  const head = () => {
    page.drawRectangle({ x: M - 4, y: y - 4, width: W - 2 * M + 8, height: 18, color: rgb(0.95, 0.95, 0.93) });
    text('Milestone / description', cols.desc, 9, bold, muted);
    right('Budget', cols.budget, 9, bold, muted);
    right('Billed before', cols.prev, 9, bold, muted);
    right('This invoice', cols.amount, 9, bold, muted);
    y -= 20;
  };
  head();
  for (const l of d.lines) {
    const title = [l.milestone, l.subMilestone].filter(Boolean).join(' › ') || l.description;
    const body = l.description && l.description !== title ? wrap(l.description, font, 9, 260) : [];
    const titleLines = wrap(title, bold, 10, 260);
    room(14 * titleLines.length + 12 * body.length + 8);
    if (y > H - M - 1 && page !== pdf.getPage(0)) head();
    titleLines.forEach((t, i) => { text(t, cols.desc, 10, bold); if (!i) { right(money(l.budgetC), cols.budget, 10); right(money(l.previousC), cols.prev, 10); right(money(l.amountC), cols.amount, 10, bold); } y -= 13; });
    for (const b of body) { text(b, cols.desc, 9, font, muted); y -= 12; }
    page.drawLine({ start: { x: M, y: y + 4 }, end: { x: W - M, y: y + 4 }, thickness: 0.5, color: line });
    y -= 8;
  }

  // Totals
  room(110);
  const tot: [string, string, boolean][] = [
    ['Invoice total', money(d.totalC), true],
    [`Retention held (${d.retentionPct}%)`, '−' + money(d.retentionC), false],
    ['Net payable', money(d.netC), true],
  ];
  for (const [k, v, b] of tot) { right(k, 455, 10, b ? bold : font, b ? ink : muted); right(v, cols.amount, 10, b ? bold : font); y -= 15; }
  y -= 10;
  room(80);
  page.drawRectangle({ x: M - 4, y: y - 46, width: W - 2 * M + 8, height: 60, borderColor: line, borderWidth: 0.8 });
  text('Subcontract balance', M + 4, 10, bold, accent); y -= 16;
  text(`Contract value ${money(d.contract.committedC)}`, M + 4, 10);
  text(`Billed to date (incl. this) ${money(d.contract.billedToDateC)}`, 210, 10);
  y -= 16;
  text(`Remaining contract balance ${money(d.contract.remainingC)}`, M + 4, 11, bold);
  y -= 34;

  if (d.payment?.date) {
    room(30);
    text(`${d.statusLabel === 'Paid' ? 'Paid' : 'Payment sent'} ${date(d.payment.date)}${d.payment.method ? ' by ' + (METHOD_LABEL[d.payment.method] || d.payment.method) : ''}${d.payment.ref ? ' · ref ' + d.payment.ref : ''}`, M, 10, bold);
    y -= 20;
  }
  if (d.notes) {
    const ls = wrap(d.notes, font, 9.5, W - 2 * M);
    room(14 + ls.length * 12);
    text('Notes', M, 9, bold, muted); y -= 13;
    for (const l of ls) { text(l, M, 9.5); y -= 12; }
    y -= 8;
  }
  if (d.history?.length) {
    room(30);
    text('History', M, 9, bold, muted); y -= 13;
    for (const h of d.history) {
      const ls = wrap(`${date(h.at)} · ${h.by}: ${h.action}${h.comment ? ' — “' + h.comment + '”' : ''}`, font, 8.5, W - 2 * M);
      room(ls.length * 11);
      for (const l of ls) { text(l, M, 8.5, font, muted); y -= 11; }
    }
  }
  pdf.getPages().forEach((p, i, all) => p.drawText(safe(`${d.number} · page ${i + 1} of ${all.length}`), { x: M, y: 24, size: 8, font, color: muted }));
  return Buffer.from(await pdf.save());
}
