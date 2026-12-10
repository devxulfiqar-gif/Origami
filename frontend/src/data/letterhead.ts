/** Dec 10 (letterhead builder): the shapes the server stores (backend/src/documents/letterhead-templates.ts). */
export type BlockType = 'logo' | 'image' | 'text' | 'band' | 'divider' | 'spacer';
export interface LhBlock {
  id: string; type: BlockType; text?: string; image?: string; height?: number; size?: number;
  bold?: boolean; italic?: boolean; color?: string; align?: 'left' | 'center' | 'right'; source?: 'main' | 'footer';
}
export type RowLayout = '1' | '1-1' | '1-1-1' | '2-1' | '1-2';
export interface LhRow { id: string; layout: RowLayout; slots: LhBlock[][]; background?: string; padding?: number; valign?: 'top' | 'middle' | 'bottom' }
export interface LhTemplate { id: string; name: string; header: LhRow[]; footer: LhRow[] }
export interface LetterheadSettings {
  templates: LhTemplate[];
  assign: Record<string, string>;
  kinds: { key: string; label: string }[];
  fields: string[];
}
export type Part = 'header' | 'footer';

export const LAYOUTS: { key: RowLayout; label: string; widths: number[] }[] = [
  { key: '1', label: 'One', widths: [100] },
  { key: '1-1', label: 'Two', widths: [50, 50] },
  { key: '1-1-1', label: 'Three', widths: [34, 32, 34] },
  { key: '2-1', label: 'Wide + narrow', widths: [66, 34] },
  { key: '1-2', label: 'Narrow + wide', widths: [34, 66] },
];
export const widthsOf = (l: RowLayout) => LAYOUTS.find((x) => x.key === l)?.widths || [100];

export const newId = (p = 'b') => p + Math.random().toString(36).slice(2, 9);

/** What the palette offers; each makes a fresh block. */
export const PALETTE: { key: string; label: string; hint: string; make: () => LhBlock }[] = [
  { key: 'logo', label: 'Logo', hint: 'From Branding', make: () => ({ id: newId(), type: 'logo', height: 46 }) },
  { key: 'footer-logo', label: 'Footer logo', hint: 'Small mark from Branding', make: () => ({ id: newId(), type: 'logo', source: 'footer', height: 40 }) },
  { key: 'image', label: 'Image', hint: 'Upload a picture', make: () => ({ id: newId(), type: 'image', height: 46 }) },
  { key: 'company', label: 'Company name', hint: '{company}', make: () => ({ id: newId(), type: 'text', text: '{company}', size: 13, bold: true }) },
  { key: 'contacts', label: 'Address & contacts', hint: '{address} …', make: () => ({ id: newId(), type: 'text', text: '{address}\n{phone} · {email}', size: 8.5, color: '#556660' }) },
  { key: 'doc', label: 'Document title & date', hint: '{title} {number}', make: () => ({ id: newId(), type: 'text', text: '{title} {number}\n{date}', size: 10, bold: true }) },
  { key: 'text', label: 'Text', hint: 'Your words', make: () => ({ id: newId(), type: 'text', text: 'Text', size: 10 }) },
  { key: 'band', label: 'Colour band', hint: 'Strip, words optional', make: () => ({ id: newId(), type: 'band', height: 6, color: 'accent' }) },
  { key: 'divider', label: 'Line', hint: 'Thin rule', make: () => ({ id: newId(), type: 'divider', height: 1 }) },
  { key: 'spacer', label: 'Space', hint: 'Gap', make: () => ({ id: newId(), type: 'spacer', height: 10 }) },
];

export const blockLabel = (b: LhBlock) =>
  b.type === 'logo' ? (b.source === 'footer' ? 'Footer logo' : 'Logo') : b.type === 'image' ? 'Image' : b.type === 'band' ? (b.text ? `Band: ${b.text}` : 'Colour band')
    : b.type === 'divider' ? 'Line' : b.type === 'spacer' ? 'Space' : (b.text || 'Text');

export function blankTemplate(name: string): LhTemplate {
  return { id: newId('t'), name, header: [{ id: newId('r'), layout: '1-1', slots: [[], []], padding: 6, valign: 'middle' }], footer: [] };
}

export function copyTemplate(t: LhTemplate, name: string): LhTemplate {
  const fresh = (rows: LhRow[]) => rows.map((r) => ({ ...r, id: newId('r'), slots: r.slots.map((s) => s.map((b) => ({ ...b, id: newId() }))) }));
  return { id: newId('t'), name, header: fresh(t.header), footer: fresh(t.footer) };
}

/** A row switched to another layout keeps its blocks: extra slots fold into the last one. */
export function relayout(r: LhRow, layout: RowLayout): LhRow {
  const n = widthsOf(layout).length;
  const slots: LhBlock[][] = Array.from({ length: n }, (_, i) => [...(r.slots[i] || [])]);
  for (let i = n; i < r.slots.length; i++) slots[n - 1].push(...r.slots[i]);
  return { ...r, layout, slots };
}

/** Where a block is: part, row index, slot, index. */
export interface Spot { part: Part; row: number; slot: number; index: number }

export function findBlock(t: LhTemplate, id: string): (Spot & { block: LhBlock }) | null {
  for (const part of ['header', 'footer'] as Part[]) {
    for (let row = 0; row < t[part].length; row++) {
      const slots = t[part][row].slots;
      for (let slot = 0; slot < slots.length; slot++) {
        const index = slots[slot].findIndex((b) => b.id === id);
        if (index >= 0) return { part, row, slot, index, block: slots[slot][index] };
      }
    }
  }
  return null;
}

/** Puts a block at a spot (taking it out of wherever it was first). */
export function placeBlock(t: LhTemplate, block: LhBlock, to: Spot): LhTemplate {
  const from = findBlock(t, block.id);
  const next: LhTemplate = { ...t, header: t.header.map((r) => ({ ...r, slots: r.slots.map((s) => [...s]) })), footer: t.footer.map((r) => ({ ...r, slots: r.slots.map((s) => [...s]) })) };
  let index = to.index;
  if (from) {
    next[from.part][from.row].slots[from.slot].splice(from.index, 1);
    if (from.part === to.part && from.row === to.row && from.slot === to.slot && from.index < index) index -= 1;
  }
  const slot = next[to.part][to.row]?.slots[to.slot];
  if (!slot) return t;
  slot.splice(Math.max(0, Math.min(index, slot.length)), 0, block);
  return next;
}

export function updateBlock(t: LhTemplate, id: string, patch: Partial<LhBlock>): LhTemplate {
  const map = (rows: LhRow[]) => rows.map((r) => ({ ...r, slots: r.slots.map((s) => s.map((b) => (b.id === id ? { ...b, ...patch } : b))) }));
  return { ...t, header: map(t.header), footer: map(t.footer) };
}
export function removeBlock(t: LhTemplate, id: string): LhTemplate {
  const map = (rows: LhRow[]) => rows.map((r) => ({ ...r, slots: r.slots.map((s) => s.filter((b) => b.id !== id)) }));
  return { ...t, header: map(t.header), footer: map(t.footer) };
}
