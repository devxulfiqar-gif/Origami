import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { useApp } from '../AppContext';
import { Skeleton } from '../components/Skeleton';
import {
  LAYOUTS, PALETTE, Part, blankTemplate, blockLabel, copyTemplate, findBlock, newId, placeBlock, relayout, removeBlock, updateBlock, widthsOf,
  type LetterheadSettings, type LhBlock, type LhRow, type LhTemplate, type RowLayout, type Spot,
} from '../data/letterhead';

/**
 * Dec 10: Settings → Letterheads. Named letterheads built by dragging blocks
 * (logo, images, text with {fields}, colour bands, lines) into the slots of
 * header and footer rows, with a live preview, and which letterhead each kind
 * of document and the emails use.
 */

const BG = 'var(--font-display)';
const card: React.CSSProperties = { background: 'var(--surface)', border: '1px solid rgba(var(--rgb-shade), 0.08)', borderRadius: 'var(--r-12)', padding: 16, marginBottom: 16 };
const input: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', padding: '7px 9px', borderRadius: 8, border: '1px solid rgba(var(--rgb-shade), 0.14)',
  background: 'var(--surface)', fontFamily: 'inherit', fontSize: 13, color: 'var(--ink)', outline: 'none',
};
const small: React.CSSProperties = { fontSize: 11.5, color: 'var(--c-5c6b65)' };
const btn: React.CSSProperties = {
  padding: '6px 11px', borderRadius: 8, border: '1px solid rgba(var(--rgb-shade), 0.16)', background: 'var(--surface)',
  fontFamily: 'inherit', fontSize: 12.5, color: 'var(--ink)', cursor: 'pointer', whiteSpace: 'nowrap',
};
const primary: React.CSSProperties = { ...btn, background: 'var(--accent, #173326)', color: '#fff', border: 'none', fontWeight: 600 };
const label: React.CSSProperties = { display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--c-5c6b65)', margin: '10px 0 4px' };

const DND = 'application/x-origami-letterhead';
type Drag = { kind: 'new'; preset: string } | { kind: 'move'; id: string };

const MAX_IMAGE_CHARS = 880_000;

/** A picture as a data URL, scaled down until it fits what the server keeps. */
async function imageToDataUrl(file: File): Promise<string> {
  const raw = await new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(r.error); r.readAsDataURL(file); });
  if (raw.length <= MAX_IMAGE_CHARS && /^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,/.test(raw)) return raw;
  const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('That file isn’t a picture we can read.')); i.src = raw; });
  for (const max of [1600, 1200, 900, 600]) {
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    const png = c.toDataURL('image/png');
    if (png.length <= MAX_IMAGE_CHARS) return png;
    const jpg = c.toDataURL('image/jpeg', 0.85);
    if (jpg.length <= MAX_IMAGE_CHARS) return jpg;
  }
  throw new Error('That picture is too large. Use one under about 600 KB.');
}

function ColourPick({ value, onChange, allowNone }: { value?: string; onChange: (v: string | undefined) => void; allowNone?: boolean }) {
  const isAccent = value === 'accent';
  return (
    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
      <button type="button" style={{ ...btn, ...(isAccent ? { borderColor: 'var(--ink)', fontWeight: 600 } : {}) }} onClick={() => onChange('accent')}>Brand colour</button>
      <input type="color" aria-label="Pick a colour" value={value && value.startsWith('#') && value.length === 7 ? value : '#0b1a12'} onChange={(e) => onChange(e.target.value)} style={{ width: 36, height: 30, padding: 0, border: 'none', background: 'none', cursor: 'pointer' }} />
      {allowNone && <button type="button" style={{ ...btn, ...(!value ? { borderColor: 'var(--ink)', fontWeight: 600 } : {}) }} onClick={() => onChange(undefined)}>None</button>}
    </div>
  );
}

export function LetterheadBuilder() {
  const { toast } = useApp();
  // Sized by the panel itself: inside Settings the window is wide but the panel isn't.
  const [width, setWidth] = useState(1000);
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el); return () => ro.disconnect();
  });
  const narrow = width < 640;
  const [data, setData] = useState<LetterheadSettings | null>(null);
  const [current, setCurrent] = useState('');
  const [selected, setSelected] = useState<{ type: 'block'; id: string } | { type: 'row'; part: Part; row: number } | null>(null);
  const [target, setTarget] = useState<{ part: Part; row: number; slot: number } | null>(null);
  const [dropAt, setDropAt] = useState<string>('');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<{ header: string; footer: string } | null>(null);
  const drag = useRef<Drag | null>(null);
  const fileFor = useRef<string>('');
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.settings.letterheads()
      .then((d) => { setData(d); setCurrent(d.templates[0]?.id || ''); })
      .catch((e: Error) => setError(e.message));
  }, []);

  const tpl = data?.templates.find((t) => t.id === current) || data?.templates[0];

  // Live preview from the server's own renderer, so it matches the PDFs exactly.
  const tplJson = useMemo(() => JSON.stringify(tpl || null), [tpl]);
  useEffect(() => {
    if (!tpl) return;
    const h = setTimeout(() => { api.settings.previewLetterhead(tpl).then(setPreview).catch(() => { /* keep the last one */ }); }, 350);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tplJson]);

  if (error && !data) return <div style={{ ...card, color: 'var(--c-b42318, #b42318)' }}>{error}</div>;
  if (!data || !tpl) return <Skeleton rows={6} label="Loading letterheads…" />;

  const change = (t: LhTemplate) => { setData({ ...data, templates: data.templates.map((x) => (x.id === t.id ? t : x)) }); setDirty(true); };
  const setRows = (part: Part, rows: LhRow[]) => change({ ...tpl, [part]: rows });

  const addTemplate = (copy: boolean) => {
    const name = window.prompt('Name for the new letterhead', copy ? `${tpl.name} copy` : 'New letterhead');
    if (!name?.trim()) return;
    const t = copy ? copyTemplate(tpl, name.trim()) : blankTemplate(name.trim());
    setData({ ...data, templates: [...data.templates, t] }); setCurrent(t.id); setSelected(null); setDirty(true);
  };
  const deleteTemplate = () => {
    if (data.templates.length < 2) { toast('Keep at least one letterhead'); return; }
    if (!window.confirm(`Delete the letterhead “${tpl.name}”? Documents that used it will use “${data.templates.find((t) => t.id !== tpl.id)!.name}”.`)) return;
    const templates = data.templates.filter((t) => t.id !== tpl.id);
    const assign = Object.fromEntries(Object.entries(data.assign).filter(([, v]) => v !== tpl.id));
    setData({ ...data, templates, assign }); setCurrent(templates[0].id); setSelected(null); setDirty(true);
  };

  const save = async () => {
    setSaving(true); setError('');
    try {
      const d = await api.settings.saveLetterheads({ templates: data.templates, assign: data.assign });
      setData(d); setDirty(false); toast('Letterheads saved');
    } catch (e) { setError((e as Error).message); toast('⚠ Couldn’t save the letterheads'); }
    finally { setSaving(false); }
  };

  // ---- adding and moving blocks ----
  const makeBlock = (preset: string) => PALETTE.find((p) => p.key === preset)!.make();
  const dropInto = (spot: Spot) => {
    const d = drag.current; drag.current = null; setDropAt('');
    if (!d) return;
    if (d.kind === 'new') {
      const b = makeBlock(d.preset);
      change(placeBlock(tpl, b, spot)); setSelected({ type: 'block', id: b.id });
      if (b.type === 'image') { fileFor.current = b.id; fileInput.current?.click(); }
    } else {
      const f = findBlock(tpl, d.id);
      if (f) change(placeBlock(tpl, f.block, spot));
    }
  };
  /** Tap-to-add (phones and anyone not dragging): into the chosen slot, else the header's first. */
  const addByClick = (preset: string) => {
    const where = target || (tpl.header.length ? { part: 'header' as Part, row: 0, slot: 0 } : null);
    let t = tpl;
    let spot: Spot;
    if (!where) {
      t = { ...tpl, header: [{ id: newId('r'), layout: '1', slots: [[]], padding: 6 }] };
      spot = { part: 'header', row: 0, slot: 0, index: 0 };
    } else {
      spot = { ...where, index: t[where.part][where.row].slots[where.slot].length };
    }
    const b = makeBlock(preset);
    change(placeBlock(t, b, spot)); setSelected({ type: 'block', id: b.id });
    if (b.type === 'image') { fileFor.current = b.id; fileInput.current?.click(); }
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f || !fileFor.current) return;
    try { change(updateBlock(tpl, fileFor.current, { image: await imageToDataUrl(f) })); }
    catch (err) { toast(`⚠ ${(err as Error).message}`); }
  };

  const addRow = (part: Part) => {
    const r: LhRow = { id: newId('r'), layout: part === 'footer' ? '1' : '1-1', slots: part === 'footer' ? [[]] : [[], []], padding: 6, valign: 'middle' };
    setRows(part, [...tpl[part], r]); setSelected({ type: 'row', part, row: tpl[part].length }); setTarget({ part, row: tpl[part].length, slot: 0 });
  };
  const moveRow = (part: Part, i: number, by: number) => {
    const rows = [...tpl[part]]; const j = i + by;
    if (j < 0 || j >= rows.length) return;
    [rows[i], rows[j]] = [rows[j], rows[i]]; setRows(part, rows); setSelected({ type: 'row', part, row: j });
  };
  const removeRow = (part: Part, i: number) => { setRows(part, tpl[part].filter((_, k) => k !== i)); setSelected(null); setTarget(null); };
  const patchRow = (part: Part, i: number, patch: Partial<LhRow>) => setRows(part, tpl[part].map((r, k) => (k === i ? { ...r, ...patch } : r)));

  const moveBlock = (id: string, by: number) => {
    const f = findBlock(tpl, id); if (!f) return;
    const len = tpl[f.part][f.row].slots[f.slot].length;
    const to = f.index + by;
    if (to < 0 || to >= len) return;
    change(placeBlock(tpl, f.block, { ...f, index: by > 0 ? to + 1 : to }));
  };

  const selBlock = selected?.type === 'block' ? findBlock(tpl, selected.id) : null;
  const selRow = selected?.type === 'row' ? tpl[selected.part][selected.row] : null;

  // ---- pieces ----
  const palette = (
    <div style={{ ...card, padding: 12 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        <div style={{ fontWeight: 700, fontSize: 13 }}>Blocks</div>
        <div style={small}>Drag one into a slot below, or tap it to add it to the {target ? 'chosen' : 'first'} slot.</div>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {PALETTE.map((p) => (
          <button key={p.key} type="button" draggable title={p.hint}
            onDragStart={(e) => { drag.current = { kind: 'new', preset: p.key }; e.dataTransfer.setData(DND, p.key); e.dataTransfer.effectAllowed = 'copy'; }}
            onDragEnd={() => { drag.current = null; setDropAt(''); }}
            onClick={() => addByClick(p.key)}
            style={{ ...btn, cursor: 'grab', fontWeight: 600 }}>
            <span aria-hidden style={{ opacity: 0.45, marginRight: 5 }}>⠿</span>{p.label}
          </button>
        ))}
      </div>
    </div>
  );

  const slotView = (part: Part, ri: number, si: number, blocks: LhBlock[], width: number, align: string) => {
    const key = `${part}-${ri}-${si}`;
    const chosen = target?.part === part && target.row === ri && target.slot === si;
    const over = (e: React.DragEvent, idx: number) => { if (drag.current) { e.preventDefault(); e.stopPropagation(); setDropAt(`${key}-${idx}`); } };
    return (
      <div key={si} data-slot={key}
        onClick={(e) => { e.stopPropagation(); setTarget({ part, row: ri, slot: si }); setSelected({ type: 'row', part, row: ri }); }}
        onDragOver={(e) => over(e, blocks.length)}
        onDrop={(e) => { e.preventDefault(); e.stopPropagation(); dropInto({ part, row: ri, slot: si, index: blocks.length }); }}
        style={{
          flex: `${width} 1 0`, minWidth: 0, minHeight: 54, padding: 6, borderRadius: 8, textAlign: align as any,
          border: `1.5px dashed ${dropAt.startsWith(key) ? 'var(--accent, #173326)' : chosen ? 'rgba(var(--rgb-shade),0.45)' : 'rgba(var(--rgb-shade),0.18)'}`,
          background: dropAt.startsWith(key) ? 'rgba(var(--rgb-shade),0.06)' : 'transparent',
        }}>
        {blocks.length === 0 && <div style={{ ...small, padding: '10px 4px', textAlign: 'center' }}>Drop blocks here</div>}
        {blocks.map((b, bi) => {
          const sel = selected?.type === 'block' && selected.id === b.id;
          return (
            <div key={b.id}>
              {dropAt === `${key}-${bi}` && <div style={{ height: 3, background: 'var(--accent, #173326)', borderRadius: 2, margin: '2px 0' }} />}
              <div draggable
                onDragStart={(e) => { e.stopPropagation(); drag.current = { kind: 'move', id: b.id }; e.dataTransfer.setData(DND, b.id); e.dataTransfer.effectAllowed = 'move'; }}
                onDragEnd={() => { drag.current = null; setDropAt(''); }}
                onDragOver={(e) => over(e, bi)}
                onDrop={(e) => { e.preventDefault(); e.stopPropagation(); dropInto({ part, row: ri, slot: si, index: bi }); }}
                onClick={(e) => { e.stopPropagation(); setSelected({ type: 'block', id: b.id }); setTarget({ part, row: ri, slot: si }); }}
                style={{
                  margin: '3px 0', padding: '5px 8px', borderRadius: 6, cursor: 'grab', fontSize: 12, textAlign: 'left',
                  background: sel ? 'rgba(var(--rgb-shade),0.10)' : 'rgba(var(--rgb-shade),0.04)',
                  border: `1px solid ${sel ? 'var(--ink)' : 'rgba(var(--rgb-shade),0.10)'}`,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }} title={blockLabel(b)}>
                {b.type === 'image' && b.image
                  ? <img src={b.image} alt="" style={{ height: 22, maxWidth: '100%', verticalAlign: 'middle' }} />
                  : <span>{b.type === 'image' ? 'Image (no picture yet)' : blockLabel(b).replace(/\n/g, ' · ')}</span>}
              </div>
            </div>
          );
        })}
        {dropAt === `${key}-${blocks.length}` && blocks.length > 0 && <div style={{ height: 3, background: 'var(--accent, #173326)', borderRadius: 2, margin: '2px 0' }} />}
      </div>
    );
  };

  const partView = (part: Part) => (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <div style={{ fontWeight: 700, fontSize: 13 }}>{part === 'header' ? 'Header' : 'Footer'} <span style={{ ...small, fontWeight: 400 }}>{part === 'header' ? 'top of the first page and of every email' : 'end of the document and of every email'}</span></div>
        <button type="button" style={btn} onClick={() => addRow(part)}>+ Row</button>
      </div>
      {tpl[part].length === 0 && <div style={{ ...small, padding: 12, border: '1px dashed rgba(var(--rgb-shade),0.18)', borderRadius: 8 }}>No {part}. Add a row to start one.</div>}
      {tpl[part].map((r, ri) => {
        const widths = widthsOf(r.layout);
        const sel = selected?.type === 'row' && selected.part === part && selected.row === ri;
        return (
          <div key={r.id} onClick={(e) => { e.stopPropagation(); setSelected({ type: 'row', part, row: ri }); }}
            style={{ border: `1px solid ${sel ? 'var(--ink)' : 'rgba(var(--rgb-shade),0.12)'}`, borderRadius: 10, padding: 6, marginBottom: 8, background: r.background && r.background !== 'accent' ? `${r.background}22` : r.background === 'accent' ? 'rgba(var(--rgb-shade),0.06)' : 'transparent' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6, flexWrap: 'wrap' }}>
              <span style={{ ...small, fontWeight: 600 }}>Row {ri + 1}</span>
              <div role="group" aria-label="Columns" style={{ display: 'flex', gap: 3 }}>
                {LAYOUTS.map((l) => (
                  <button key={l.key} type="button" title={l.label} aria-pressed={r.layout === l.key}
                    onClick={(e) => { e.stopPropagation(); const rows = [...tpl[part]]; rows[ri] = relayout(r, l.key as RowLayout); setRows(part, rows); }}
                    style={{ ...btn, padding: '4px 4px', display: 'flex', gap: 2, width: 32, borderRadius: 6, borderColor: r.layout === l.key ? 'var(--ink)' : undefined }}>
                    {l.widths.map((w, k) => <span key={k} style={{ flex: `${w} 1 0`, height: 10, borderRadius: 2, background: r.layout === l.key ? 'var(--ink)' : 'rgba(var(--rgb-shade),0.3)' }} />)}
                  </button>
                ))}
              </div>
              <span style={{ flex: 1 }} />
              <button type="button" style={{ ...btn, padding: '3px 7px' }} aria-label="Move row up" onClick={(e) => { e.stopPropagation(); moveRow(part, ri, -1); }}>↑</button>
              <button type="button" style={{ ...btn, padding: '3px 7px' }} aria-label="Move row down" onClick={(e) => { e.stopPropagation(); moveRow(part, ri, 1); }}>↓</button>
              <button type="button" style={{ ...btn, padding: '3px 7px' }} aria-label="Delete row" onClick={(e) => { e.stopPropagation(); removeRow(part, ri); }}>✕</button>
            </div>
            <div style={{ display: 'flex', gap: 6, flexDirection: width < 520 && widths.length > 2 ? 'column' : 'row' }}>
              {widths.map((w, si) => slotView(part, ri, si, r.slots[si] || [], w, widths.length === 1 ? 'left' : si === 0 ? 'left' : si === widths.length - 1 ? 'right' : 'center'))}
            </div>
          </div>
        );
      })}
    </div>
  );

  const fieldsHint = <div style={{ ...small, marginTop: 4 }}>Fields: {data.fields.map((f) => <code key={f} style={{ marginRight: 4 }}>{`{${f}}`}</code>)}</div>;

  const inspector = (
    <div style={{ ...card, padding: 12 }}>
      {!selBlock && !selRow && <div style={small}>Click a block or a row to change it.</div>}
      {selBlock && (() => {
        const b = selBlock.block;
        const set = (p: Partial<LhBlock>) => change(updateBlock(tpl, b.id, p));
        return (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ fontWeight: 700, fontSize: 13, flex: 1 }}>{b.type === 'text' ? 'Text' : blockLabel(b).split(':')[0]}</div>
              <button type="button" style={{ ...btn, padding: '3px 7px' }} aria-label="Move up" onClick={() => moveBlock(b.id, -1)}>↑</button>
              <button type="button" style={{ ...btn, padding: '3px 7px' }} aria-label="Move down" onClick={() => moveBlock(b.id, 1)}>↓</button>
              <button type="button" style={{ ...btn, padding: '3px 7px' }} onClick={() => { change(removeBlock(tpl, b.id)); setSelected(null); }}>Delete</button>
            </div>
            {b.type === 'logo' && <div style={{ ...small, marginTop: 6 }}>Uses the {b.source === 'footer' ? 'footer logo' : 'logo'} from Branding &amp; Letterhead.</div>}
            {b.type === 'image' && (
              <>
                <label style={label}>Picture</label>
                {b.image && <img src={b.image} alt="" style={{ maxWidth: '100%', maxHeight: 80, display: 'block', marginBottom: 6, border: '1px solid rgba(var(--rgb-shade),0.1)' }} />}
                <button type="button" style={btn} onClick={() => { fileFor.current = b.id; fileInput.current?.click(); }}>{b.image ? 'Replace picture' : 'Upload picture'}</button>
              </>
            )}
            {(b.type === 'text' || b.type === 'band') && (
              <>
                <label style={label}>{b.type === 'band' ? 'Words on the band (optional)' : 'Text'}</label>
                <textarea value={b.text || ''} rows={3} onChange={(e) => set({ text: e.target.value })} style={{ ...input, resize: 'vertical' }} />
                {fieldsHint}
                <label style={label}>Size (pt)</label>
                <input type="number" min={6} max={36} step={0.5} value={b.size ?? 10} onChange={(e) => set({ size: Number(e.target.value) })} style={{ ...input, width: 90 }} />
                <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
                  <label style={{ fontSize: 12.5 }}><input type="checkbox" checked={!!b.bold} onChange={(e) => set({ bold: e.target.checked })} /> Bold</label>
                  {b.type === 'text' && <label style={{ fontSize: 12.5 }}><input type="checkbox" checked={!!b.italic} onChange={(e) => set({ italic: e.target.checked })} /> Italic</label>}
                </div>
              </>
            )}
            {['logo', 'image', 'band', 'divider', 'spacer'].includes(b.type) && (
              <>
                <label style={label}>{b.type === 'logo' || b.type === 'image' ? 'Height (pt)' : 'Thickness (pt)'}</label>
                <input type="number" min={b.type === 'divider' ? 0.5 : 2} max={b.type === 'logo' || b.type === 'image' ? 160 : 80} step={b.type === 'divider' ? 0.5 : 1}
                  value={b.height ?? 10} onChange={(e) => set({ height: Number(e.target.value) })} style={{ ...input, width: 90 }} />
              </>
            )}
            {(b.type === 'text' || b.type === 'band' || b.type === 'divider') && (
              <>
                <label style={label}>{b.type === 'text' ? 'Text colour' : 'Colour'}</label>
                <ColourPick value={b.color} onChange={(v) => set({ color: v })} allowNone />
              </>
            )}
            {b.type !== 'divider' && b.type !== 'spacer' && (
              <>
                <label style={label}>Align</label>
                <div style={{ display: 'flex', gap: 4 }}>
                  {(['', 'left', 'center', 'right'] as const).map((a) => (
                    <button key={a || 'auto'} type="button" onClick={() => set({ align: a || undefined })}
                      style={{ ...btn, borderColor: (b.align || '') === a ? 'var(--ink)' : undefined, fontWeight: (b.align || '') === a ? 600 : 400 }}>{a ? a[0].toUpperCase() + a.slice(1) : 'Slot'}</button>
                  ))}
                </div>
              </>
            )}
          </div>
        );
      })()}
      {selRow && selected?.type === 'row' && (
        <div>
          <div style={{ fontWeight: 700, fontSize: 13 }}>{selected.part === 'header' ? 'Header' : 'Footer'} row {selected.row + 1}</div>
          <label style={label}>Background</label>
          <ColourPick value={selRow.background} onChange={(v) => patchRow(selected.part, selected.row, { background: v })} allowNone />
          {selRow.background && <div style={{ ...small, marginTop: 4 }}>Text on a coloured row is easier to read in white.</div>}
          <label style={label}>Space above and below (pt)</label>
          <input type="number" min={0} max={40} value={selRow.padding ?? 6} onChange={(e) => patchRow(selected.part, selected.row, { padding: Number(e.target.value) })} style={{ ...input, width: 90 }} />
          <label style={label}>Line up the slots</label>
          <div style={{ display: 'flex', gap: 4 }}>
            {(['top', 'middle', 'bottom'] as const).map((v) => (
              <button key={v} type="button" onClick={() => patchRow(selected.part, selected.row, { valign: v })}
                style={{ ...btn, borderColor: (selRow.valign || 'top') === v ? 'var(--ink)' : undefined, fontWeight: (selRow.valign || 'top') === v ? 600 : 400 }}>{v[0].toUpperCase() + v.slice(1)}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const page = (
    <div style={{ ...card }}>
      <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>Preview <span style={{ ...small, fontWeight: 400 }}>sample values; the same drawing goes on the PDFs and emails</span></div>
      <iframe title="Letterhead preview" sandbox="" style={{ width: '100%', height: narrow ? 420 : 520, border: '1px solid rgba(var(--rgb-shade),0.12)', borderRadius: 8, background: '#fff' }}
        srcDoc={`<!doctype html><html><body style="margin:0;background:#e9ecea;font-family:Arial,Helvetica,sans-serif;"><div style="max-width:612pt;margin:16px auto;background:#fff;padding:36pt 40pt;box-shadow:0 1px 6px rgba(0,0,0,.15);min-height:520pt;box-sizing:border-box;">${preview?.header || ''}<div style="color:#9aa5a0;font-size:10pt;line-height:1.6;"><p>Dear Client,</p><p>The body of the letter, estimate, report or email goes here. ${'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '.repeat(4)}</p><p>${'Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. '.repeat(3)}</p></div>${preview?.footer || ''}</div></body></html>`} />
    </div>
  );

  const assignments = (
    <div style={card}>
      <div style={{ fontWeight: 700, fontSize: 13 }}>Which letterhead goes where</div>
      <div style={{ ...small, marginBottom: 8 }}>Anything not set uses “{data.templates[0].name}”, the first letterhead. Emails load their pictures from {window.location.host}, and email apps don’t show SVG pictures, so use PNG or JPEG for a letterhead used on emails.</div>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
        {data.kinds.map((k) => (
          <label key={k.key} style={{ fontSize: 12.5 }}>
            <span style={{ display: 'block', fontWeight: 600, marginBottom: 3 }}>{k.label}</span>
            <select value={data.assign[k.key] || ''} onChange={(e) => { const assign = { ...data.assign }; if (e.target.value) assign[k.key] = e.target.value; else delete assign[k.key]; setData({ ...data, assign }); setDirty(true); }} style={input}>
              <option value="">{data.templates[0].name} (first)</option>
              {data.templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
        ))}
      </div>
    </div>
  );

  return (
    <div ref={box}>
      <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml" hidden onChange={onFile} />
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ fontFamily: BG, fontWeight: 700, fontSize: 18 }}>Letterheads</div>
          <div style={small}>The header and footer on letters, proposals, contracts, estimates, change orders, RFIs, reports and emails. Logo, colour and contact details come from Branding &amp; Letterhead.</div>
        </div>
        <button type="button" style={{ ...primary, opacity: saving || !dirty ? 0.6 : 1 }} disabled={saving || !dirty} onClick={save}>{saving ? 'Saving…' : dirty ? 'Save letterheads' : 'Saved'}</button>
      </div>
      {error && <div role="alert" style={{ ...card, padding: 10, color: '#b42318', fontSize: 13 }}>{error}</div>}

      <div style={{ ...card, padding: 10, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <div role="tablist" aria-label="Letterheads" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {data.templates.map((t) => (
            <button key={t.id} role="tab" aria-selected={t.id === tpl.id} type="button" onClick={() => { setCurrent(t.id); setSelected(null); setTarget(null); }}
              style={{ ...btn, borderRadius: 999, ...(t.id === tpl.id ? { background: 'var(--ink)', color: 'var(--surface)', borderColor: 'var(--ink)' } : {}) }}>{t.name}</button>
          ))}
        </div>
        <span style={{ flex: 1 }} />
        <button type="button" style={btn} onClick={() => addTemplate(false)}>+ New</button>
        <button type="button" style={btn} onClick={() => addTemplate(true)}>Copy</button>
        <button type="button" style={btn} onClick={() => { const n = window.prompt('Rename letterhead', tpl.name); if (n?.trim()) change({ ...tpl, name: n.trim().slice(0, 60) }); }}>Rename</button>
        <button type="button" style={btn} onClick={deleteTemplate}>Delete</button>
      </div>

      {palette}
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'minmax(0, 1fr) 240px', gap: 14, alignItems: 'start' }}>
        <div style={{ ...card }} onClick={() => { setSelected(null); }}>
          {partView('header')}
          {partView('footer')}
        </div>
        <div style={narrow ? {} : { position: 'sticky', top: 12 }}>{inspector}</div>
      </div>
      {page}
      {assignments}
    </div>
  );
}
