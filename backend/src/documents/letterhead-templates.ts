/**
 * Dec 10 (letterhead builder): named letterhead templates -- a header and a
 * footer made of rows, each row split into one to three slots holding blocks
 * (logo, image, text with {fields}, colour band, divider, spacer) -- and which
 * template each kind of document and the emails use.
 *
 * Rendered to tables with inline styles only: the PDFs go through Google
 * Docs' HTML import and the emails through Gmail / Outlook, and neither keeps
 * anything positioned freely. Pure, so the builder's preview, every PDF and
 * every email draw the same thing.
 */
import type { Branding } from './letterhead';

export type BlockType = 'logo' | 'image' | 'text' | 'band' | 'divider' | 'spacer';
export interface LhBlock {
  id: string;
  type: BlockType;
  /** text: the words, with {fields}; band: optional words on it. */
  text?: string;
  /** image: a data URL (PNG / JPEG / GIF / SVG). */
  image?: string;
  /** logo / image: height in points. band / divider / spacer: thickness in points. */
  height?: number;
  /** text: size in points. */
  size?: number;
  bold?: boolean;
  italic?: boolean;
  /** text colour, band / divider colour. 'accent' = the brand colour. */
  color?: string;
  align?: 'left' | 'center' | 'right';
  /** logo: the main logo, or the footer logo (Branding → footer logo). */
  source?: 'main' | 'footer';
}
export type RowLayout = '1' | '1-1' | '1-1-1' | '2-1' | '1-2';
export interface LhRow {
  id: string;
  layout: RowLayout;
  /** One list of blocks per slot (as many as the layout has). */
  slots: LhBlock[][];
  /** Row background ('' = none, 'accent' = brand colour). */
  background?: string;
  /** Padding above and below, points. */
  padding?: number;
  valign?: 'top' | 'middle' | 'bottom';
}
export interface LhTemplate { id: string; name: string; header: LhRow[]; footer: LhRow[] }

/** The kinds of output a template can be assigned to. */
export const DOC_KINDS = [
  { key: 'letter', label: 'Letters, proposals & contracts' },
  { key: 'estimate', label: 'Estimates' },
  { key: 'change_order', label: 'Change orders' },
  { key: 'rfi', label: 'RFIs' },
  { key: 'report', label: 'Reports (weekly, daily log, approvals)' },
  { key: 'email', label: 'Emails' },
] as const;
export type DocKind = (typeof DOC_KINDS)[number]['key'];

export interface LetterheadSettings { templates: LhTemplate[]; assign: Partial<Record<DocKind, string>> }

/** What {fields} in text can say. */
export const FIELDS = ['company', 'tagline', 'address', 'phone', 'email', 'website', 'license', 'title', 'number', 'project', 'date'] as const;
export type FieldValues = Partial<Record<(typeof FIELDS)[number], string>>;

export const LAYOUT_WIDTHS: Record<RowLayout, number[]> = { '1': [100], '1-1': [50, 50], '1-1-1': [34, 32, 34], '2-1': [66, 34], '1-2': [34, 66] };
const BLOCK_TYPES: BlockType[] = ['logo', 'image', 'text', 'band', 'divider', 'spacer'];
const MAX_IMAGE = 900_000; // characters of data URL, about 650 KB
const MAX_TEMPLATES = 12, MAX_ROWS = 8, MAX_BLOCKS = 10;

const num = (v: unknown, lo: number, hi: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const str = (v: unknown, max: number) => String(v ?? '').slice(0, max);
const colour = (v: unknown) => { const s = String(v ?? '').trim(); return s === 'accent' || /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(s) ? s : ''; };
const idOf = (v: unknown, prefix: string, i: number) => (/^[A-Za-z0-9_-]{1,40}$/.test(String(v ?? '')) ? String(v) : `${prefix}${i}`);
export const imageOk = (v: unknown) => typeof v === 'string' && v.length <= MAX_IMAGE && /^data:image\/(png|jpe?g|gif|svg\+xml|webp);base64,[A-Za-z0-9+/=]+$/.test(v);

function cleanBlock(b: any, i: number): LhBlock | null {
  if (!b || !BLOCK_TYPES.includes(b.type)) return null;
  const out: LhBlock = { id: idOf(b.id, 'b', i), type: b.type };
  if (b.type === 'text' || b.type === 'band') out.text = str(b.text, 600);
  if (b.type === 'image') { if (!imageOk(b.image)) return null; out.image = b.image; }
  if (b.type === 'logo' || b.type === 'image') out.height = num(b.height, 12, 160, 48);
  if (b.type === 'band') out.height = num(b.height, 2, 80, b.text ? 22 : 6);
  if (b.type === 'divider') out.height = num(b.height, 0.5, 6, 1);
  if (b.type === 'spacer') out.height = num(b.height, 2, 80, 10);
  if (b.type === 'text' || b.type === 'band') { out.size = num(b.size, 6, 36, 10); out.bold = !!b.bold; out.italic = !!b.italic; }
  const c = colour(b.color); if (c) out.color = c;
  if (['left', 'center', 'right'].includes(b.align)) out.align = b.align;
  if (b.type === 'logo' && b.source === 'footer') out.source = 'footer';
  return out;
}
function cleanRows(rows: unknown, prefix: string): LhRow[] {
  return (Array.isArray(rows) ? rows : []).slice(0, MAX_ROWS).map((r: any, i) => {
    const layout: RowLayout = (Object.keys(LAYOUT_WIDTHS) as RowLayout[]).includes(r?.layout) ? r.layout : '1-1';
    const n = LAYOUT_WIDTHS[layout].length;
    const slots = Array.from({ length: n }, (_, s) => (Array.isArray(r?.slots?.[s]) ? r.slots[s] : []).slice(0, MAX_BLOCKS).map(cleanBlock).filter((b: LhBlock | null): b is LhBlock => !!b));
    const row: LhRow = { id: idOf(r?.id, `${prefix}r`, i), layout, slots, padding: num(r?.padding, 0, 40, 6) };
    const bg = colour(r?.background); if (bg) row.background = bg;
    if (['top', 'middle', 'bottom'].includes(r?.valign)) row.valign = r.valign;
    return row;
  });
}

/** Whatever the builder sends, made safe and bounded. Throws on something unusable. */
export function cleanLetterheads(input: any): LetterheadSettings {
  const list = (Array.isArray(input?.templates) ? input.templates : []).slice(0, MAX_TEMPLATES);
  const templates: LhTemplate[] = list.map((t: any, i: number) => ({
    id: idOf(t?.id, 't', i), name: str(t?.name, 60).trim() || `Letterhead ${i + 1}`,
    header: cleanRows(t?.header, 'h'), footer: cleanRows(t?.footer, 'f'),
  }));
  const imageChars = templates.flatMap((t) => [...t.header, ...t.footer]).flatMap((r) => r.slots.flat()).reduce((n, b) => n + (b.image?.length || 0), 0);
  if (imageChars > 4_200_000) throw new Error('The letterhead images are too large together (about 3 MB at most). Use smaller images.');
  const ids = new Set(templates.map((t) => t.id));
  if (ids.size !== templates.length) throw new Error('Two letterheads have the same id.');
  const assign: LetterheadSettings['assign'] = {};
  for (const k of DOC_KINDS) { const v = input?.assign?.[k.key]; if (typeof v === 'string' && ids.has(v)) assign[k.key] = v; }
  return { templates, assign };
}

/** The starting letterhead, built from Settings → Branding: logo and company left, contacts right; a contact line and band below. */
export function standardTemplate(): LhTemplate {
  return {
    id: 'standard', name: 'Standard',
    header: [
      { id: 'h1', layout: '1-1', padding: 6, valign: 'middle', slots: [
        [{ id: 'logo', type: 'logo', height: 42 }],
        [{ id: 'co', type: 'text', text: '{company}', size: 15, bold: true, align: 'right' }, { id: 'tg', type: 'text', text: '{tagline}', size: 9.5, color: '#7E9B93', align: 'right' }],
      ] },
      { id: 'h2', layout: '1', padding: 0, slots: [[{ id: 'line', type: 'band', height: 3, color: 'accent' }]] },
    ],
    footer: [
      { id: 'f0', layout: '1', padding: 0, slots: [[{ id: 'flogo', type: 'logo', source: 'footer', height: 40 }]] },
      { id: 'f1', layout: '1', padding: 0, slots: [[{ id: 'fb', type: 'band', text: '{address} · {phone} · {email} · {website}', size: 8.5, color: 'accent', align: 'right', height: 20 }]] },
    ],
  };
}

/** The saved letterheads, or the standard one if none are saved yet. */
export function readLetterheads(raw: string | null | undefined): LetterheadSettings {
  try {
    const v = cleanLetterheads(JSON.parse(raw || 'null'));
    if (v.templates.length) return v;
  } catch { /* fall through */ }
  return { templates: [standardTemplate()], assign: {} };
}
/** The template for this kind of output: its assigned one, else the first. */
export function templateFor(s: LetterheadSettings, kind: DocKind): LhTemplate {
  return s.templates.find((t) => t.id === s.assign[kind]) || s.templates[0] || standardTemplate();
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** {field} -> its value; separators left dangling by empty fields are tidied ("· {phone} ·" with no phone). */
export function fillFields(text: string, values: FieldValues): string {
  const filled = text.replace(/\{(\w+)\}/g, (_, k: string) => String((values as any)[k] ?? '').trim());
  return filled.split('\n').map((line) => line
    .replace(/(\s*[·|•,-]\s*)+$/g, '').replace(/^(\s*[·|•,-]\s*)+/g, '')
    .replace(/(\s+[·|•]\s+)(?:[·|•]\s+)+/g, '$1').replace(/\s{2,}/g, ' ').trim()).filter(Boolean).join('\n');
}

export interface RenderContext {
  brand: Branding;
  values: FieldValues;
  /** 'email': images by link (Gmail drops embedded ones). */
  target: 'doc' | 'email';
  /** For email: the link an image block is served from. */
  imageUrl?: (templateId: string, blockId: string) => string;
  templateId?: string;
}

function blockHtml(b: LhBlock, slotAlign: string, ctx: RenderContext, accent: string): string {
  const col = (c?: string, d = '#0B1A12') => (c === 'accent' ? accent : c || d);
  const align = b.align || slotAlign;
  if (b.type === 'logo' || b.type === 'image') {
    const data = b.type === 'logo' ? (b.source === 'footer' ? ctx.brand.footerLogoDataUrl : ctx.brand.logoDataUrl) : b.image;
    if (!data || !String(data).startsWith('data:image/')) return '';
    const src = ctx.target === 'email' && ctx.imageUrl ? ctx.imageUrl(ctx.templateId || '', b.type === 'logo' ? (b.source === 'footer' ? 'footer-logo' : 'logo') : b.id) : data;
    return `<div style="text-align:${align};margin:0 0 2pt 0;"><img src="${esc(src)}" alt="${b.type === 'logo' ? esc(ctx.brand.companyName) : ''}" style="height:${b.height}pt;width:auto;max-width:100%;" height="${Math.round((b.height || 48) * 1.333)}" /></div>`;
  }
  if (b.type === 'text') {
    const t = fillFields(b.text || '', ctx.values);
    if (!t) return '';
    return `<div style="text-align:${align};font-size:${b.size}pt;line-height:1.35;color:${col(b.color)};${b.bold ? 'font-weight:bold;' : ''}${b.italic ? 'font-style:italic;' : ''}margin:0 0 1pt 0;">${esc(t).replace(/\n/g, '<br/>')}</div>`;
  }
  if (b.type === 'band') {
    const t = fillFields(b.text || '', ctx.values);
    const bg = col(b.color, accent);
    return `<table width="100%" border="0" cellpadding="0" cellspacing="0" style="border-collapse:collapse;"><tr><td bgcolor="${bg}" style="background:${bg};height:${b.height}pt;padding:${t ? '3pt 10pt' : '0'};color:#ffffff;font-size:${b.size || 8}pt;text-align:${align};border:none;${b.bold ? 'font-weight:bold;' : ''}line-height:${t ? '1.3' : `${b.height}pt;font-size:1pt`};">${t ? esc(t).replace(/\n/g, '<br/>') : '&nbsp;'}</td></tr></table>`;
  }
  if (b.type === 'divider') return `<table width="100%" border="0" cellpadding="0" cellspacing="0"><tr><td style="border:none;border-top:${b.height}pt solid ${col(b.color, '#CBD3CF')};font-size:1pt;line-height:1pt;">&nbsp;</td></tr></table>`;
  return `<div style="height:${b.height}pt;line-height:${b.height}pt;font-size:1pt;">&nbsp;</div>`;
}

/** One part (header or footer) of a template as HTML. Empty when it has no rows. */
export function renderPart(t: LhTemplate, part: 'header' | 'footer', ctx: RenderContext): string {
  const rows = t[part] || [];
  if (!rows.length) return '';
  const accent = /^#[0-9a-f]{3,8}$/i.test(ctx.brand.accentColor) ? ctx.brand.accentColor : '#173326';
  const full = { ...ctx, templateId: t.id };
  const html = rows.map((r) => {
    const widths = LAYOUT_WIDTHS[r.layout] || [100];
    const bg = r.background === 'accent' ? accent : r.background || '';
    const pad = r.padding ?? 6;
    const cells = widths.map((w, i) => {
      const slotAlign = widths.length === 1 ? 'left' : i === 0 ? 'left' : i === widths.length - 1 ? 'right' : 'center';
      const inner = (r.slots[i] || []).map((b) => blockHtml(b, slotAlign, full, accent)).join('');
      return `<td width="${w}%" style="width:${w}%;vertical-align:${r.valign || 'top'};padding:${pad}pt ${i < widths.length - 1 ? 6 : 0}pt ${pad}pt 0;border:none;${bg ? `color:#ffffff;` : ''}">${inner || '&nbsp;'}</td>`;
    }).join('');
    return `<table width="100%" border="0" cellpadding="0" cellspacing="0" style="border-collapse:collapse;${bg ? `background:${bg};` : ''}"${bg ? ` bgcolor="${bg}"` : ''}><tr>${cells}</tr></table>`;
  }).join('');
  return `<div class="lh-${part}" style="margin:${part === 'header' ? '0 0 14pt 0' : '18pt 0 0 0'};">${html}</div>`;
}

/** The {fields} a document fills from the branding, plus its own (title, number, project, date). */
export function brandFields(brand: Branding & { license?: string }, own: FieldValues = {}): FieldValues {
  return {
    company: brand.companyName, tagline: brand.tagline, address: brand.address, phone: brand.phone,
    email: brand.email, website: brand.website, license: (brand as any).license || '', ...own,
  };
}

/** Where a block's image lives in a template ('logo' = the brand logo), for the public image link. */
export function imageOf(s: LetterheadSettings, brand: Branding, templateId: string, blockId: string): string | null {
  if (blockId === 'logo') return brand.logoDataUrl || null;
  if (blockId === 'footer-logo') return brand.footerLogoDataUrl || null;
  const t = s.templates.find((x) => x.id === templateId);
  for (const r of [...(t?.header || []), ...(t?.footer || [])]) for (const slot of r.slots) for (const b of slot) if (b.id === blockId && b.type === 'image') return b.image || null;
  return null;
}
