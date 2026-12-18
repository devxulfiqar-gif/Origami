import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SymbolPalette } from './SymbolPalette';
import { createPortal } from 'react-dom';
import { api } from '../../api';
import { DrawingSetBanner, DrawingSetSection, isReviewLayer, useDrawingState } from './DrawingSetPanel';
import { LAYER_STATE_LABEL, isPublishedState, type LayerState } from './LayerAccess';
import { useApp } from '../../AppContext';
import { CsiSelect } from '../CsiSelect';
import { LayerAccessEditor, layerBadge, type LayerAudience, type LayerPerson, type LayerRule } from './LayerAccess';
import {
  KIND_LABEL, MARKUP_COLORS, sheetNumberOf, itemNumbers, itemNoLabel, markupName, MARKUP_NAME_MAX, type MarkupTrailEntry, TEXT_SIZES, draggedSize, sheetTextScale, arrowHead, capRenderScale, nextSize, textMatches, boundsOf, cloudPath, layerKey, layersOf, measureLabel, parseLength, scaleFrom,
  FILLABLE, MARKUP_LEADS, MIN_POINTS, MULTI_POINT, dedupePoints, simplifyStroke, SCALE_KINDS, linkLabel, markupLink, overlayPixels, pasteCopy, PHOTO_LONG_SIDE, isPhotoFile, sheetNameFrom, sheetNameFromLines, isDoubleTap, PHONE_RENDER_PIXELS, TOOL_GROUPS, groupOfTool, trianglePts, wrapLines, labelLayout, markupsBrief, pickCompareDefault, type CompareShow, type LinkTarget, type Revision, type MarkupLinkType, type Markup, type MarkupData, type MarkupKind, type MarkupSymbol, type Pt, type TextRun, sheetNameInAreas, sheetNameFromAreaText, type TitleAreas, type TitleBox } from '../../data/markup';
import './PdfMarkupViewer.css';
import { STAMPS, stampStrokes } from '../../data/stamps';
import { FOR_RECORD_TOPICS } from '../../data/tasks';
import { withDrawingCache } from '../../data/drawingCache';
import { SheetPicker } from './SheetPicker';
import { SketchPad } from './SketchPad';
import { LiveLayer, type LiveApi } from './LiveLayer';
import { DRAWING_TAB_CHIP, type DrawingTab } from '../../data/drawingTabs';

type Tool = 'select' | 'pan' | Exclude<MarkupKind, never>;
type PdfDoc = { numPages: number; getPage: (n: number) => Promise<any> };

/**
 * pdf.js is big: loaded the first time someone opens a drawing to mark up. The
 * "legacy" build carries its own polyfills, so older iPads and browsers work too.
 */
let pdfjsOnce: Promise<any> | null = null;
const loadPdfjs = () => (pdfjsOnce ??= Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]).then(([lib, worker]) => {
  lib.GlobalWorkerOptions.workerSrc = worker.default;
  return lib;
}));

const TOOLS: { key: Tool; label: string; icon: string; group: 'nav' | 'draw' | 'measure' }[] = [
  { key: 'select', label: 'Select / move', icon: '↖', group: 'nav' },
  { key: 'pan', label: 'Pan (or hold Space)', icon: '✋', group: 'nav' },
  { key: 'pen', label: 'Pen', icon: '✎', group: 'draw' },
  { key: 'highlight', label: 'Highlighter', icon: '▮', group: 'draw' },
  { key: 'text', label: 'Text', icon: 'T', group: 'draw' },
  { key: 'pin', label: 'Pin — a note and site photos on a spot', icon: '📌', group: 'draw' },
  { key: 'link', label: 'Link — a box that goes to another page or file', icon: '🔗', group: 'draw' },
  { key: 'line', label: 'Line', icon: '╱', group: 'draw' },
  { key: 'polyline', label: 'Polyline — click each corner, double-click (or Enter) to finish', icon: '⌇', group: 'draw' },
  { key: 'arrow', label: 'Arrow', icon: '↗', group: 'draw' },
  { key: 'rect', label: 'Box', icon: '▭', group: 'draw' },
  { key: 'ellipse', label: 'Circle / ellipse', icon: '◯', group: 'draw' },
  { key: 'triangle', label: 'Triangle', icon: '△', group: 'draw' },
  { key: 'polygon', label: 'Polyshape — click each corner, double-click (or Enter) to close it', icon: '⬡', group: 'draw' },
  { key: 'cloud', label: 'Revision cloud', icon: '☁', group: 'draw' },
  { key: 'symbol', label: 'Symbol — pick one, click to drop it (or drag to size it)', icon: '◆', group: 'draw' },
  { key: 'stamp', label: 'Stamp — click to drop an icon, or drag to size it', icon: '✓', group: 'draw' },
  { key: 'scale', label: 'Set scale (draw over a known dimension)', icon: '⇔', group: 'measure' },
  { key: 'measure_len', label: 'Measure length', icon: '📏', group: 'measure' },
  { key: 'measure_path', label: 'Measure a path — click each point, double-click to finish; the segments are added up', icon: '〽', group: 'measure' },
  { key: 'measure_area', label: 'Measure area (click points, double-click to finish)', icon: '⬠', group: 'measure' },
];
const TWO_POINT: MarkupKind[] = ['line', 'arrow', 'rect', 'ellipse', 'triangle', 'cloud', 'scale', 'measure_len', 'link'];
/** New text boxes start this wide (share of the page); drag the box's edge to resize. */
const TEXT_BOX_W = 0.25;
/** A clicked (not dragged) stamp: this share of the page's width. */
const STAMP_DEFAULT = 0.035;

export interface LinkableFile { id: string; name: string; mimeType?: string; folderPath?: string[] }
const isPdfFile = (f: { name: string; mimeType?: string }) => /\.pdf$/i.test(f.name) || f.mimeType === 'application/pdf';
/** What opens in the viewer: a PDF or a photo. */
const isMarkableFile = (f: { name: string; mimeType?: string }) => isPdfFile(f) || isPhotoFile(f);

/**
 * A photo as a one-page "document" with the bits of pdf.js the viewer uses
 * (Oct 31): its long side is PHOTO_LONG_SIDE points, it draws itself scaled,
 * and it has no text.
 */
async function photoDoc(bytes: ArrayBuffer): Promise<PdfDoc & { destroy: () => Promise<void> }> {
  const bmp = await createImageBitmap(new Blob([bytes]));
  const k = PHOTO_LONG_SIDE / Math.max(bmp.width, bmp.height, 1);
  const W = bmp.width * k, H = bmp.height * k;
  const page = {
    getViewport: ({ scale }: { scale: number }) => ({ width: W * scale, height: H * scale, convertToViewportPoint: (x: number, y: number) => [x * scale, (H - y) * scale] }),
    render: ({ canvasContext, viewport }: { canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number } }) => {
      canvasContext.drawImage(bmp, 0, 0, viewport.width, viewport.height);
      return { promise: Promise.resolve(), cancel: () => undefined };
    },
    getTextContent: async () => ({ items: [] }),
  };
  return { numPages: 1, getPage: async () => page, destroy: async () => bmp.close() };
}

type Hit = { page: number; box: { x0: number; y0: number; x1: number; y1: number }; context: string; markupId?: string };

type Ask =
  | { kind: 'text'; at: Pt; value: string }
  | { kind: 'pin'; at: Pt; value: string }
  | { kind: 'link'; points: Pt[]; to: 'page' | 'file'; page: string; fileId: string; filePage: string; value: string }
  | { kind: 'scale'; points: Pt[]; value: string; unit: 'ft' | 'm' }
  | { kind: 'rfi' | 'task' | 'co' | 'record'; markups: Markup[]; value: string; topic?: string }
  | { kind: 'symbols' };

/**
 * Mark up a PDF in the File Room (Oct 2026). The drawing never changes: each
 * person's markups are a layer over it, saved one by one as they're drawn.
 * Team-visible by default; "Private draft" keeps new ones to yourself.
 */
export function PdfMarkupViewer({ file, projectId, projectName, focusMarkupId, initialPage, projectFiles, onOpenFile, back, onClose, onSavedCopy, onUploaded, revisions, rfiDraft }: {
  /** Nov 17: drawing for an RFI -- new markups go on its draft layer (our team only) and are linked to it. */
  rfiDraft?: { rfiId: string; number: string; layer: string } | null;
  /** size + updatedAt (when given) let the drawing be kept in the browser and opened instantly next time (Nov 10). */
  file: { id: string; name: string; isLatest?: boolean; folderPath?: string[]; size?: number | null; updatedAt?: string | null; drawingTab?: DrawingTab };
  projectId?: number | null;
  projectName?: string | null;
  focusMarkupId?: string | null;
  /** Open on this page (a link from another drawing). */
  initialPage?: number | null;
  /** The project's other files, for links. */
  projectFiles?: LinkableFile[];
  /** Follow a link to another PDF in the File Room. */
  onOpenFile?: (fileId: string, page?: number, fromPage?: number) => void;
  /** "← Back to A-201" after following a link here from another drawing. */
  back?: { label: string; go: () => void } | null;
  onClose: () => void;
  onSavedCopy?: () => void;
  onUploaded?: () => void;
  /** Every revision of this drawing (this one included), for comparing. */
  revisions?: Revision[];
}) {
  const { toast, currentUser, authUser, can } = useApp();
  const me = authUser?.id || currentUser?.id || '';
  // i-1 and i-2 (admin, principal) see and manage every markup.
  const isAdmin = MARKUP_LEADS.includes(authUser?.roleKey || '');
  const canDraw = (authUser?.tier || currentUser?.tier) !== 'client';

  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [error, setError] = useState('');
  const [pageNo, setPageNo] = useState(1);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const [fitScale, setFitScale] = useState(1);
  const scale = zoom === 'fit' ? fitScale : zoom;

  const [marks, setMarks] = useState<Markup[]>([]);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [tool, setTool] = useState<Tool>(canDraw ? 'pen' : 'select');
  const [color, setColor] = useState(MARKUP_COLORS[0]);
  const [width, setWidth] = useState(2);
  const [privateDraft, setPrivateDraft] = useState(false);
  /** The named layer new markups go on ('' = your own layer). */
  const [layer, setLayer] = useState(rfiDraft?.layer || '');
  const [photoView, setPhotoView] = useState<{ url: string; name: string; fileId?: string } | null>(null);
  const [draft, setDraft] = useState<Pt[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(focusMarkupId || null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [busy, setBusy] = useState(false);
  /** Nov 23: markups being saved right now, and whether the last save failed -- shown next to "Save marked-up copy". */
  const [savingMarks, setSavingMarks] = useState(0);
  const [markSaveFailed, setMarkSaveFailed] = useState(false);
  const [copying, setCopying] = useState(false);
  const tracked = <T,>(p: Promise<T>): Promise<T> => {
    setSavingMarks((n) => n + 1);
    return p.then((v) => { setMarkSaveFailed(false); return v; }, (e) => { setMarkSaveFailed(true); throw e; })
      .finally(() => setSavingMarks((n) => Math.max(0, n - 1)));
  };
  const [stampIcon, setStampIcon] = useState<string>(() => { try { return localStorage.getItem('origami.markup.stamp') || 'check'; } catch { return 'check'; } });
  const pickStamp = (k: string) => { setStampIcon(k); try { localStorage.setItem('origami.markup.stamp', k); } catch { /* private window */ } };
  const [textSize, setTextSize] = useState<number>(() => { try { return Number(localStorage.getItem('origami.markup.textSize')) || 12; } catch { return 12; } });
  const pickTextSize = (n: number) => { setTextSize(n); try { localStorage.setItem('origami.markup.textSize', String(n)); } catch { /* private window */ } };
  /** Shapes drawn see-through filled (remembered per browser). */
  const [fill, setFillState] = useState<boolean>(() => { try { return localStorage.getItem('origami.markup.fill') === '1'; } catch { return false; } });
  const setFill = (v: boolean) => { setFillState(v); try { localStorage.setItem('origami.markup.fill', v ? '1' : '0'); } catch { /* private window */ } };
  /** Where the pointer is while clicking out a polyline / path / polyshape (the rubber band). */
  const hover = useRef<Pt | null>(null);
  /**
   * Faster drawing (Nov 12): a pen stroke or a shape being dragged out lives here, not in state,
   * and is drawn by the live layer only; the viewer redraws once, when the pen lifts.
   */
  const stroke = useRef<Pt[] | null>(null);
  const live = useRef<LiveApi>(null);
  /** The drawing's place on screen, read once per gesture rather than on every move. */
  const rectAt = useRef<DOMRect | null>(null);
  /** The selection box, hidden while its markup is dragged or resized on the live layer. */
  const selG = useRef<SVGGElement>(null);
  /** The shared symbol library, and the one the Symbol tool drops (remembered per browser). */
  const [symbols, setSymbols] = useState<MarkupSymbol[]>([]);
  const symbolMap = useMemo(() => Object.fromEntries(symbols.map((x) => [x.id, x])), [symbols]);
  const [symbolId, setSymbolIdState] = useState<string>(() => { try { return localStorage.getItem('origami.markup.symbol') || ''; } catch { return ''; } });
  /** Nov 23: the ◆ tool's picture palette. */
  const [paletteOpen, setPaletteOpen] = useState(false);
  const symbolToolRef = useRef<HTMLSpanElement>(null);
  const pickSymbol = (id: string) => { setSymbolIdState(id); try { localStorage.setItem('origami.markup.symbol', id); } catch { /* private window */ } };
  const canKeepSymbols = authUser?.roleKey === 'admin';
  /** Sheet numbers by page ("1": "A100"), read from the title blocks and correctable (Oct 31). */
  const [sheets, setSheets] = useState<Record<string, string>>({});
  const [sheetsLoaded, setSheetsLoaded] = useState(false);
  const sheet = (n: number): string | undefined => sheets[String(n)];
  const pageName = (n: number) => sheet(n) || `p. ${n}`;
  /** Fingers on the drawing (touch), for two-finger pinch-zoom and pan (Oct 31). */
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d0: number; s0: number; cx: number; cy: number } | null>(null);
  /** A touch screen (iPad): bigger grips; once a pen is used, fingers pan instead of draw. */
  const coarse = useMemo(() => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches, []);
  const penSeen = useRef(false);
  // Phone layout (Nov 4): a touch screen that's narrow, or a phone on its side.
  const phoneNow = () => coarse && (window.innerWidth <= 760 || window.innerHeight <= 500);
  const [phone, setPhone] = useState(phoneNow);
  const [landscape, setLandscape] = useState(() => coarse && window.innerHeight <= 500 && window.innerWidth > window.innerHeight);
  // Nov 27 (Weekly Sync): which set this drawing is in, and the open logged for the audit trail (Approved / Not city-approved only, once a day).
  const [setTab, setSetTab] = useState<DrawingTab | undefined>(file.drawingTab);
  useEffect(() => {
    setSetTab(file.drawingTab);
    let live = true;
    api.fileRoom.drawingOpened(file.id).then((r) => { if (live && r?.tab) setSetTab(r.tab as DrawingTab); }).catch(() => { });
    return () => { live = false; };
  }, [file.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const on = () => {
      setPhone(phoneNow());
      setLandscape(coarse && window.innerHeight <= 500 && window.innerWidth > window.innerHeight);
    };
    const turned = () => { on(); setZoom('fit'); };
    window.addEventListener('resize', on);
    window.addEventListener('orientationchange', turned);
    return () => { window.removeEventListener('resize', on); window.removeEventListener('orientationchange', turned); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The page underneath doesn't scroll or bounce while a drawing is open.
  useEffect(() => {
    const b = document.body.style, before = { overflow: b.overflow, overscroll: b.overscrollBehavior };
    b.overflow = 'hidden'; b.overscrollBehavior = 'none';
    return () => { b.overflow = before.overflow; b.overscrollBehavior = before.overscroll; };
  }, []);
  // Touch gestures: the last tap (double-tap), a long press in progress, and a tap that opens Text / Pin on release.
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);
  const longPress = useRef<{ timer: number; x: number; y: number; fired: boolean } | null>(null);
  const tapAsk = useRef<{ p: Pt; x: number; y: number } | null>(null);
  // Phone bottom sheets (More, colour, a tool group) and each group's last-used tool.
  const [bs, setBs] = useState<null | 'more' | 'colour' | { group: string }>(null);
  const [lastInGroup, setLastInGroup] = useState<Record<string, string>>({});
  const cancelLongPress = () => { if (longPress.current) { window.clearTimeout(longPress.current.timer); longPress.current = null; } };
  /** Dragging a text box's edge to resize it. */
  const resizing = useRef<{ id: string; x0: number; orig: number; m: Markup; w?: number } | null>(null);
  /** A text's corner being dragged: the letters scale freely (Nov 16). */
  const scaling = useRef<{ id: string; m: Markup; b: { x0: number; y0: number; x1: number; y1: number }; fs0: number; w0?: number; fs?: number; w?: number } | null>(null);
  const [liveSize, setLiveSize] = useState<number | null>(null);
  // Searching the drawing's own text (and the markups' notes).
  const [search, setSearch] = useState<{ q: string; hits: Hit[]; at: number; busy: boolean; noText: boolean } | null>(null);
  const pageText = useRef(new Map<number, TextRun[]>());
  /** Files uploaded from the link dialog, until the File Room list catches up. */
  const extraFiles = useRef<LinkableFile[]>([]);
  const extraFilesList = () => extraFiles.current;
  const [listAll, setListAll] = useState(false);
  const [showNos, setShowNos] = useState(() => { try { return localStorage.getItem('origami.markupNos') !== 'off'; } catch { return true; } });
  useEffect(() => { try { localStorage.setItem('origami.markupNos', showNos ? 'on' : 'off'); } catch { /* private mode */ } }, [showNos]);
  /** Markups picked to make one RFI or task from (Nov 10 sync); null when not picking. */
  const [picking, setPicking] = useState<Set<string> | null>(null);
  // The list starts open on a desk, closed on a phone (it would cover the drawing).
  // Open beside the drawing on a wide screen; on a phone or an iPad in portrait it slides over, so it starts closed.
  const [panel, setPanel] = useState(() => window.innerWidth > (window.matchMedia?.('(pointer: coarse)').matches ? 1100 : 720));
  const undo = useRef<{ type: 'add' | 'remove' | 'edit'; before?: Markup; after?: Markup }[]>([]);
  const redo = useRef<typeof undo.current>([]);

  const scroller = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: string; from: Pt; orig: Pt[]; m: Markup; d?: Pt } | null>(null);
  const pan = useRef<{ x: number; y: number; sl: number; st: number } | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);

  // ---------------------------------------------------------------- load
  useEffect(() => {
    let live = true;
    let loading: { destroy: () => Promise<void> } | null = null;
    setSheetsLoaded(false);
    api.fileRoom.symbols().then((list) => { if (live) setSymbols(Array.isArray(list) ? list : []); }).catch(() => undefined);
    api.fileRoom.sheets(file.id).then((n) => { if (live) { setSheets(n || {}); setSheetsLoaded(true); } }).catch(() => { if (live) { setSheets({}); setSheetsLoaded(true); } });
    // Photos open from a 2400 px copy: markups are stored in page units, so they land in the same place.
    const photo = isPhotoFile(file);
    Promise.all([loadPdfjs(), photo ? api.fileRoom.photoBytes(file.id).catch(() => api.fileRoom.bytes(file.id)) : withDrawingCache(file.id, file, () => api.fileRoom.bytes(file.id)), api.fileRoom.markups(file.id)])
      .then(async ([lib, bytes, list]) => {
        let d: PdfDoc;
        if (photo) {
          const ph = await photoDoc(bytes);
          // Closed while it was decoding: let the bitmap go now, or it stays in memory.
          if (!live) { void ph.destroy(); return; }
          loading = ph; d = ph;
        }
        else {
          const task = lib.getDocument({ data: new Uint8Array(bytes) });
          loading = task;
          d = await task.promise;
        }
        if (!live) return;
        setDoc(d);
        setMarks(list);
        const focus = focusMarkupId ? list.find((m) => m.id === focusMarkupId) : null;
        if (focus) setPageNo(focus.page);
        else if (initialPage && initialPage >= 1 && initialPage <= d.numPages) setPageNo(initialPage);
      })
      .catch((e: Error) => { if (live) setError(e.message || 'Couldn’t open this PDF.'); });
    return () => { live = false; void loading?.destroy().catch(() => undefined); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file.id, focusMarkupId]);

  // Sheet names and titles from each page's title block (Oct 31; titles Nov 3): read once when the drawing has
  // none, or again with ↻. Pages with no text (scans) go through Google Drive's OCR -- no AI.
  const [readingTitles, setReadingTitles] = useState<string | null>(null);
  // Nov 19 (Edward): where the sheet number and title sit, picked by drawing two boxes -- this drawing's, else the last used.
  const areasKey = `origami.titleAreas.${file.id}`;
  const [areas, setAreas] = useState<TitleAreas>(() => { try { return JSON.parse(localStorage.getItem(areasKey) || localStorage.getItem('origami.titleAreas.last') || '{}'); } catch { return {}; } });
  const [areaPick, setAreaPick] = useState<null | 'num' | 'title'>(null);
  const [dragBox, setDragBox] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const areasRef = useRef<TitleAreas>(areas);
  const saveAreas = (a: TitleAreas) => { areasRef.current = a; setAreas(a); try { localStorage.setItem(areasKey, JSON.stringify(a)); localStorage.setItem('origami.titleAreas.last', JSON.stringify(a)); } catch { /* private window */ } };
  const ocrArea = async (full: HTMLCanvasElement, b: TitleBox) => {
    const crop = document.createElement('canvas');
    const x = Math.floor(full.width * b.x0), y = Math.floor(full.height * b.y0);
    crop.width = Math.max(1, Math.ceil(full.width * (b.x1 - b.x0))); crop.height = Math.max(1, Math.ceil(full.height * (b.y1 - b.y0)));
    crop.getContext('2d')!.drawImage(full, x, y, crop.width, crop.height, 0, 0, crop.width, crop.height);
    return (await api.fileRoom.titleOcr(crop.toDataURL('image/png'))).text || '';
  };
  const titleOf = async (n: number): Promise<string | null> => {
    const runs = await runsOf(n).catch(() => [] as TextRun[]);
    const ar = areasRef.current;
    if (runs.length) return ar.num ? sheetNameInAreas(runs, ar) : sheetNameFrom(runs);
    // A scan: the bottom-right corner, as a picture, read by OCR.
    const page = await doc!.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: Math.min(3, 2400 / Math.max(base.width, base.height)) });
    const full = document.createElement('canvas');
    full.width = Math.ceil(vp.width); full.height = Math.ceil(vp.height);
    await page.render({ canvasContext: full.getContext('2d')!, viewport: vp } as any).promise;
    if (ar.num) return sheetNameFromAreaText(await ocrArea(full, ar.num), ar.title ? await ocrArea(full, ar.title) : '');
    const crop = document.createElement('canvas');
    const cx = Math.floor(full.width * 0.6), cy = Math.floor(full.height * 0.6);
    crop.width = full.width - cx; crop.height = full.height - cy;
    crop.getContext('2d')!.drawImage(full, cx, cy, crop.width, crop.height, 0, 0, crop.width, crop.height);
    const { text } = await api.fileRoom.titleOcr(crop.toDataURL('image/png'));
    return sheetNameFromLines(text || '');
  };
  const readTitles = async (announce = false) => {
    if (!doc) return;
    const found: Record<string, string> = {};
    let scanned = 0, failed = '';
    for (let n = 1; n <= doc.numPages; n++) {
      setReadingTitles(`Reading sheet titles… ${n} / ${doc.numPages}`);
      try {
        if (!(await runsOf(n).catch(() => [])).length) scanned++;
        const name = await titleOf(n);
        if (name) found[String(n)] = name;
      } catch (e) { failed = (e as Error).message; if (/Connect Google/i.test(failed)) break; }
    }
    setReadingTitles(null);
    if (Object.keys(found).length) {
      const merged = { ...sheets, ...found };
      setSheets(merged);
      api.fileRoom.setSheets(file.id, merged, true).catch(() => undefined);
    }
    if (announce) toast(Object.keys(found).length ? `Named ${Object.keys(found).length} of ${doc.numPages} sheets${scanned ? ` (${scanned} read from scans)` : ''} — fix any with ✎` : failed ? '⚠ ' + failed : 'No sheet numbers found in the title blocks');
  };
  useEffect(() => {
    if (!doc || !sheetsLoaded || Object.keys(sheets).length || !canDraw) return;
    void readTitles(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, sheetsLoaded]);
  const renameSheet = async (n: number) => {
    const to = window.prompt(`Name page ${n} — its sheet number and title, e.g. “A100 — FLOOR PLAN” (empty for “p. ${n}”)`, sheet(n) || '');
    if (to === null) return;
    try { setSheets(await api.fileRoom.setSheets(file.id, { [String(n)]: to.trim() })); }
    catch (e) { toast('⚠ ' + ((e as Error).message || 'Not saved')); }
  };

  // ---------------------------------------------------------------- comparing revisions
  type Compare = { rev: Revision; doc: PdfDoc | null; show: CompareShow; dx: number; dy: number; error?: string };
  const [compare, setCompare] = useState<Compare | null>(null);
  const [comparePick, setComparePick] = useState(false);
  const [compareMissing, setCompareMissing] = useState(false);
  const otherRevisions = (revisions || []).filter((r) => r.id !== file.id);
  const thisRev = (revisions || []).find((r) => r.id === file.id);
  /** The other revision is the older one when it was uploaded first. */
  const otherIsOlder = !!compare && (compare.rev.updatedAt || '') <= (thisRev?.updatedAt || '');
  const revLabel = (r?: Revision) => (r?.updatedAt ? new Date(r.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'this revision') + (r?.isLatest ? ' (current)' : '');
  const startCompare = (rev: Revision) => {
    setComparePick(false);
    setCompare({ rev, doc: null, show: 'both', dx: 0, dy: 0 });
    Promise.all([loadPdfjs(), withDrawingCache(rev.id, rev as { size?: number | null; updatedAt?: string | null }, () => api.fileRoom.bytes(rev.id))])
      .then(([lib, bytes]) => lib.getDocument({ data: new Uint8Array(bytes) }).promise)
      .then((d: PdfDoc) => setCompare((c) => (c && c.rev.id === rev.id ? { ...c, doc: d } : c)))
      .catch((e: Error) => { toast('⚠ ' + (e.message || 'Couldn’t open that revision')); setCompare(null); });
  };

  // ---------------------------------------------------------------- render the page
  // The last few pages drawn, kept as canvases so flipping back is instant.
  const rendered = useRef(new Map<string, HTMLCanvasElement>());
  const lastPage = useRef(0);
  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<void> } | null = null;
    // A new page draws at once; zooming waits for the zooming to stop (the page just stretches meanwhile).
    const wait = lastPage.current === pageNo ? 150 : 0;
    lastPage.current = pageNo;
    const timer = window.setTimeout(async () => {
      const page = await doc.getPage(pageNo);
      const base = page.getViewport({ scale: 1 });
      if (cancelled) return;
      setSize({ w: base.width, h: base.height });
      const box = scroller.current?.getBoundingClientRect();
      const fit = box ? Math.max(0.1, Math.min((box.width - 32) / base.width, (box.height - 32) / base.height)) : 1;
      setFitScale(fit);
      const s = zoom === 'fit' ? fit : zoom;
      const rs = capRenderScale(base.width, base.height, s, Math.min(window.devicePixelRatio || 1, 2), phone ? PHONE_RENDER_PIXELS : undefined);
      const c = canvas.current;
      if (!c) return;
      const key = `${file.id}:${pageNo}@${rs.toFixed(4)}`;
      const show = (src: HTMLCanvasElement) => {
        c.width = src.width; c.height = src.height;
        c.getContext('2d')!.drawImage(src, 0, 0);
      };
      /** A page rendered to a canvas of exactly w x h pixels (cached). */
      const renderTo = async (pg: any, k: string, w: number, h: number) => {
        const hit = rendered.current.get(k);
        if (hit) return hit;
        const b = pg.getViewport({ scale: 1 });
        const vp = pg.getViewport({ scale: Math.min(w / b.width, h / b.height) });
        const off = document.createElement('canvas');
        off.width = w; off.height = h;
        const ctx = off.getContext('2d')!;
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
        task = pg.render({ canvasContext: ctx, viewport: vp });
        const ok = await task!.promise.then(() => true, () => false);
        if (!ok || cancelled) return null;
        rendered.current.set(k, off);
        while (rendered.current.size > (phone ? 2 : 6)) rendered.current.delete(rendered.current.keys().next().value!);
        return off;
      };
      const vp = page.getViewport({ scale: rs });
      const W = Math.floor(vp.width), H = Math.floor(vp.height);
      const ours = await renderTo(page, key, W, H);
      if (!ours || cancelled) return;
      const cdoc = compare?.doc;
      if (!compare || !cdoc) { setCompareMissing(false); show(ours); }
      else if (pageNo > cdoc.numPages) { setCompareMissing(true); show(ours); }
      else {
        setCompareMissing(false);
        const theirs = await renderTo(await cdoc.getPage(pageNo), `${compare.rev.id}:${pageNo}@${W}x${H}`, W, H);
        if (!theirs || cancelled) return;
        // Nudge (page points) moves the other revision to line up a scan.
        const shifted = document.createElement('canvas');
        shifted.width = W; shifted.height = H;
        const sc = shifted.getContext('2d')!;
        sc.fillStyle = '#fff'; sc.fillRect(0, 0, W, H);
        sc.drawImage(theirs, compare.dx * rs, compare.dy * rs);
        const a = ours.getContext('2d')!.getImageData(0, 0, W, H).data;
        const bpx = sc.getImageData(0, 0, W, H).data;
        c.width = W; c.height = H;
        const cc = c.getContext('2d')!;
        const out = cc.createImageData(W, H);
        const older = otherIsOlder ? bpx : a, newer = otherIsOlder ? a : bpx;
        overlayPixels(older, newer, out.data, compare.show);
        cc.putImageData(out, 0, 0);
      }
      // Have the next page ready to go.
      if (pageNo < doc.numPages) void doc.getPage(pageNo + 1).catch(() => undefined);
    }, wait);
    return () => { cancelled = true; window.clearTimeout(timer); task?.cancel(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, pageNo, zoom, file.id, compare?.doc, compare?.show, compare?.dx, compare?.dy]);

  // ---------------------------------------------------------------- helpers
  const layers = useMemo(() => layersOf(marks, me), [marks, me]);
  // Who sees each layer (Oct 30 sync): only the restricted ones come back.
  const [layerRules, setLayerRules] = useState<Record<string, LayerRule>>({});
  // Nov 22 (Edward): a drawing opens with only approved layers on; the others are listed, turned off.
  const rulesApplied = useRef('');
  useEffect(() => {
    if (rulesApplied.current === file.id || !Object.keys(layerRules).length) return;
    rulesApplied.current = file.id;
    const off = Object.values(layerRules).filter((r) => r.state && !isPublishedState(r.state)).map((r) => r.layerKey);
    if (off.length) setHidden((h) => new Set([...h, ...off]));
  }, [layerRules, file.id]);
  // Nov 20: drawing sets -- its revision, the approved set, the city flag, history.
  const drawingSet = useDrawingState(file.id);
  // Nov 22: a layer that isn't approved yet (private, routed, hold, rejected) -- or an old I1/X1 one with no state.
  const notApproved = (l: { key: string; named: boolean; name: string }) => {
    const st = layerRules[l.key]?.state;
    return st ? !isPublishedState(st) : l.named && isReviewLayer(l.name);
  };
  const reviewShown = layers.some((l) => notApproved(l) && !hidden.has(l.key));
  const approvedId = drawingSet.state?.approved?.id ?? null;
  // Nov 22 (Edward p8): "when a user goes to open the files, this is where it takes them" -- the approved set.
  // Admins and principals (i-1, i-2) can still open any revision.
  const sentToApproved = useRef('');
  useEffect(() => {
    if (isAdmin || !onOpenFile || !drawingSet.state?.base || !approvedId || approvedId === file.id || sentToApproved.current === file.id) return;
    sentToApproved.current = file.id;
    toast(`Opened the approved set (${drawingSet.state.approved?.rev}) — everyone works from it`);
    onOpenFile(approvedId);
  }, [isAdmin, onOpenFile, drawingSet.state, approvedId, file.id, toast]);
  const setRev = (id: string) => drawingSet.state?.revisions.find((r) => r.id === id)?.rev || '';

  const [accessFor, setAccessFor] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api.fileRoom.layerAccess(file.id).then((r) => { if (live) setLayerRules(Object.fromEntries((r || []).map((x) => [x.layerKey, x]))); }).catch(() => undefined);
    return () => { live = false; };
  }, [file.id]);
  const canSetAccess = (key: string) => canDraw && (isAdmin || marks.some((m) => layerKey(m) === key && m.authorId === me));
  const saveAccess = async (key: string, r: { audience: LayerAudience; people: LayerPerson[] }) => {
    try {
      const saved = await api.fileRoom.setLayerAccess(file.id, key, r);
      setLayerRules((prev) => { const n = { ...prev }; if (saved.audience === 'everyone' && !prev[key]?.state) delete n[key]; else n[key] = { ...prev[key], ...saved }; return n; });
      toast(saved.audience === 'everyone' ? 'Everyone can see this layer' : saved.audience === 'internal' ? 'Only our team sees this layer' : 'Only our team and the people you picked see this layer');
    } catch (e) { toast('⚠ ' + (e as Error).message); throw e; }
  };
  // Nov 22 (Edward p5-8): route, take back, hold, approve, reject, or modify (as a copy) a review layer.
  const layerAction = async (key: string, act: string) => {
    try {
      if (act === 'modify') {
        const r = await api.fileRoom.duplicateLayer(file.id, key);
        setMarks(await api.fileRoom.markups(file.id));
        setLayerRules(Object.fromEntries(((await api.fileRoom.layerAccess(file.id)) || []).map((x) => [x.layerKey, x])));
        toast(`Copied to “${r.layer}” — Modified Approved, shared back to its owner`);
      } else {
        const [state, audience] = act.split(':') as [string, 'internal' | 'everyone' | undefined];
        const saved = await api.fileRoom.layerState(file.id, key, state, audience);
        setLayerRules((prev) => ({ ...prev, [key]: { ...prev[key], ...saved, state: saved.state as LayerState } }));
        toast(`${LAYER_STATE_LABEL[saved.state as LayerState]}${state === 'approved' ? (saved.audience === 'everyone' ? ' — everyone on the project sees it' : ' — our team sees it') : ''}`);
      }
      drawingSet.reload();
    } catch (e) { toast('⚠ ' + (e as Error).message); }
  };
  const namedLayers = layers.filter((l) => l.named).map((l) => l.name);
  const shownMarks = marks.filter((m) => !hidden.has(layerKey(m)));
  const onPage = shownMarks.filter((m) => m.page === pageNo);
  const itemNo = useMemo(() => itemNumbers(marks), [marks]);
  const pageScale = useMemo(() => {
    const s = marks.filter((m) => m.page === pageNo && m.kind === 'scale').pop();
    return s && size ? scaleFrom(s, size.w, size.h) : null;
  }, [marks, pageNo, size]);
  const selected = marks.find((m) => m.id === selectedId) || null;
  const mine = (m: Markup) => isAdmin || (!!me && m.authorId === me);

  /** A pointer event as a page-relative point. */
  const at = (e: { clientX: number; clientY: number }): Pt => {
    const r = rectAt.current || svg.current!.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  };

  const save = useCallback(async (kind: MarkupKind, data: MarkupData, page = pageNo) => {
    try {
      const forRfi = rfiDraft && layer === rfiDraft.layer ? { linkType: 'rfi', linkId: rfiDraft.rfiId } : {};
      // Nov 22 (Edward): on a drawing set, someone other than i-1 / i-2 names their layer the first time they draw.
      let useLayer = layer;
      if (!useLayer && !rfiDraft && !isAdmin && drawingSet.state?.base && kind !== 'scale') {
        const own = marks.find((m) => m.authorId === me && m.layer);
        if (own?.layer) useLayer = own.layer;
        else {
          const typed = window.prompt('Name your layer — what it is and who it’s by, e.g. “C-10 Electrical – Move power by Losi”. It stays private (our team only) until you route it and it’s approved.', '');
          if (typed === null) return null;
          useLayer = typed.trim().slice(0, 60);
        }
        if (useLayer) setLayer(useLayer);
      }
      const m = await tracked(api.fileRoom.addMarkup(file.id, { kind, page, data, private: privateDraft, layer: useLayer || null, ...forRfi }));
      setMarks((prev) => [...prev, m]);
      undo.current.push({ type: 'add', after: m });
      redo.current = [];
      return m;
    } catch (e) { toast('⚠ ' + ((e as Error).message || 'Markup not saved')); return null; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file.id, pageNo, privateDraft, layer, toast, rfiDraft, isAdmin, drawingSet.state?.base, marks, me]);

  const replace = (m: Markup) => setMarks((prev) => prev.map((x) => (x.id === m.id ? m : x)));
  const editMarkup = async (m: Markup, patch: Partial<Pick<Markup, 'data' | 'private' | 'layer'>>, record = true) => {
    try {
      const saved = await tracked(api.fileRoom.editMarkup(m.id, patch));
      replace(saved);
      if (record) { undo.current.push({ type: 'edit', before: m, after: saved }); redo.current = []; }
      return saved;
    } catch (e) { toast('⚠ ' + ((e as Error).message || 'Not saved')); replace(m); return null; }
  };
  const removeMarkup = async (m: Markup, record = true) => {
    try {
      await tracked(api.fileRoom.removeMarkup(m.id));
      setMarks((prev) => prev.filter((x) => x.id !== m.id));
      if (selectedId === m.id) setSelectedId(null);
      if (record) { undo.current.push({ type: 'remove', before: m }); redo.current = []; }
    } catch (e) { toast('⚠ ' + ((e as Error).message || 'Not deleted')); }
  };

  /** Nov 23: picking a symbol only chooses it -- each click on the drawing drops one there (a preview follows the pointer). */
  const chooseSymbol = (id: string) => {
    pickSymbol(id); setTool('symbol'); setDraft(null); setPaletteOpen(false);
    const sym = symbols.find((x) => x.id === id);
    if (sym) toast(`${sym.name} chosen — click the drawing where it goes`);
  };
  /** The faded symbol under the pointer while the Symbol tool is on (set directly, no re-render). */
  const symbolGhost = useRef<SVGImageElement>(null);
  const moveGhost = (e: { clientX: number; clientY: number; pointerType?: string } | null) => {
    const g = symbolGhost.current; if (!g) return;
    const sym = symbolMap[symbolId] || symbols[0];
    const r = svg.current?.getBoundingClientRect();
    if (!e || coarse || e.pointerType === 'touch' || tool !== 'symbol' || !sym || !size || !r || !r.width) { g.style.display = 'none'; return; }
    const x = ((e.clientX - r.left) / r.width) * size.w, y = ((e.clientY - r.top) / r.height) * size.h;
    const side = STAMP_DEFAULT * size.w;
    if (g.getAttribute('href') !== sym.image) g.setAttribute('href', sym.image);
    g.setAttribute('x', String(x - side / 2)); g.setAttribute('y', String(y - side / 2));
    g.setAttribute('width', String(side)); g.setAttribute('height', String(side));
    g.style.display = '';
  };
  useEffect(() => { if (tool !== 'symbol' && symbolGhost.current) symbolGhost.current.style.display = 'none'; }, [tool]);

  /** Add a symbol to the library (admins): shrunk to 256 px and kept as a PNG. */
  const addSymbol = async (f?: File) => {
    if (!f) return;
    const name = window.prompt('Name the symbol — it shows when someone points at it', f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' '));
    if (name === null || !name.trim()) return;
    try {
      const url = URL.createObjectURL(f);
      const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('Couldn’t read that image.')); i.src = url; });
      const k = 256 / Math.max(img.naturalWidth || 256, img.naturalHeight || 256, 1);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round((img.naturalWidth || 256) * Math.min(1, k)));
      c.height = Math.max(1, Math.round((img.naturalHeight || 256) * Math.min(1, k)));
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      const made = await api.fileRoom.addSymbol(name.trim(), c.toDataURL('image/png'));
      setSymbols((cur) => [...cur, made]);
      pickSymbol(made.id);
      toast(`“${made.name}” added to the symbols`);
    } catch (e) { toast('⚠ ' + ((e as Error).message || 'Symbol not added')); }
  };

  /** Copy and paste (Oct 31): Ctrl/⌘+C, then Ctrl/⌘+V on this page or another; Duplicate does both. */
  const clip = useRef<Markup | null>(null);
  const copyMarkup = (m: Markup, quiet = false) => {
    if (m.kind === 'scale') { toast('A page has one scale — draw a new one instead of copying it.'); return; }
    clip.current = m;
    if (!quiet) toast('Copied — Ctrl+V (⌘V) pastes it, on this page or another');
  };
  const pasteMarkup = async () => {
    const m = clip.current;
    if (!m) return;
    const made = await save(m.kind, pasteCopy(m, pageNo), pageNo);
    if (made) { setSelectedId(made.id); setTool('select'); clip.current = made; }
  };

  /** Undo / redo this session's own changes (adds come back as new markups). */
  const step = async (back: boolean) => {
    const from = back ? undo.current : redo.current;
    const to = back ? redo.current : undo.current;
    const a = from.pop();
    if (!a) return;
    if ((a.type === 'add') === back) {
      const m = (a.after || a.before)!;
      await removeMarkup(marks.find((x) => x.id === m.id) || m, false);
      to.push(a);
    } else if (a.type === 'add' || a.type === 'remove') {
      const m = (a.after || a.before)!;
      const again = await api.fileRoom.addMarkup(file.id, { kind: m.kind, page: m.page, data: m.data, private: m.private, layer: m.layer ?? null }).catch(() => null);
      if (again) { setMarks((prev) => [...prev, again]); to.push(a.type === 'add' ? { type: 'add', after: again } : { type: 'remove', before: again }); }
    } else {
      const target = back ? a.before! : a.after!;
      const cur = marks.find((x) => x.id === target.id);
      if (cur) await editMarkup(cur, { data: target.data, private: target.private }, false);
      to.push(a);
    }
  };

  // ---------------------------------------------------------------- keyboard
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); openSearch(); return; }
      const typing = (e.target as HTMLElement)?.closest?.('input, textarea, select');
      if (typing) return;
      if (e.key === ' ') { setSpaceDown(true); e.preventDefault(); }
      // Esc backs out one step at a time; it never closes a drawing, but with nothing left open it closes a photo (Nov 10).
      if (e.key === 'Escape') { if (photoView) setPhotoView(null); else if (ask) setAsk(null); else if (draft) setDraft(null); else if (comparePick) setComparePick(false); else if (compare) setCompare(null); else if (search) setSearch(null); else if (selectedId) setSelectedId(null); else if (isPhotoFile(file)) close(); }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected && mine(selected)) { e.preventDefault(); void removeMarkup(selected); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); void step(!e.shiftKey); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c' && selected) { e.preventDefault(); copyMarkup(selected); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v' && clip.current && canDraw) { e.preventDefault(); void pasteMarkup(); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd' && selected && canDraw) { e.preventDefault(); copyMarkup(selected, true); void pasteMarkup(); }
      if (e.key === 'Enter' && draft && MULTI_POINT.includes(tool as MarkupKind)) finishMulti();
      if (e.key === 'PageDown' || e.key === 'ArrowRight') setPageNo((p) => Math.min(doc?.numPages || 1, p + 1));
      if (e.key === 'PageUp' || e.key === 'ArrowLeft') setPageNo((p) => Math.max(1, p - 1));
    };
    const up = (e: KeyboardEvent) => { if (e.key === ' ') setSpaceDown(false); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  });

  // ---------------------------------------------------------------- drawing
  const hit = (p: Pt): Markup | null => {
    if (!size) return null;
    const tol = 8 / (size.w * scale);
    for (const m of [...onPage].reverse()) {
      const b0 = boxOf(m);
      // Small text on a big sheet: a grab area of at least ~24 screen pixels.
      const minW = m.kind === 'text' ? 24 / (size.w * scale) : 0, minH = m.kind === 'text' ? 24 / (size.h * scale) : 0;
      const b = { x0: b0.x0, y0: b0.y0, x1: Math.max(b0.x1, b0.x0 + minW), y1: Math.max(b0.y1, b0.y0 + minH) };
      if (p[0] >= b.x0 - tol && p[0] <= b.x1 + tol && p[1] >= b.y0 - tol && p[1] <= b.y1 + tol) return m;
    }
    return null;
  };

  /** Finish a click-to-draw markup: area, path length, polyline or polyshape. */
  const finishMulti = () => {
    const kind = tool as MarkupKind;
    const pts = draft ? dedupePoints(draft) : [];
    setDraft(null); hover.current = null;
    if (!size || pts.length < (MIN_POINTS[kind] || 2)) return;
    const data: MarkupData = { points: pts, color, width };
    if (kind === 'measure_area' || kind === 'measure_path') {
      if (!pageScale) { toast('Set the scale on this page first (⇔), then measure.'); return; }
      data.label = measureLabel(kind, pts, size.w, size.h, pageScale);
    }
    if (kind === 'polygon' && fill) data.fill = true;
    void save(kind, data);
  };

  /** A text markup's box (0-1): wrapped to its width when it has one. */
  const boxOf = (m: Markup) => {
    if (!size) return boundsOf(m);
    if (m.kind !== 'text') return boundsOf(m, 120 / size.w, 16 / size.h);
    const fs = m.data.size || 12;
    const width = textWidth(fs);
    const lines = wrapLines(m.data.text || '', textWrapW(m.data, size), width);
    const [x, y] = m.data.points[0];
    const w = m.data.boxW || Math.max(...lines.map(width), fs) / size.w;
    return { x0: x, y0: y, x1: x + w, y1: y + (lines.length * fs * 1.2 + fs * 0.3) / size.h };
  };

  /** Two fingers: pinch to zoom, move to pan (the point between them stays under the fingers). */
  const startPinch = () => {
    const [a, b] = [...touches.current.values()];
    const box = scroller.current!.getBoundingClientRect();
    const mx = (a.x + b.x) / 2 - box.left, my = (a.y + b.y) / 2 - box.top;
    // Where that point sits on the unscaled drawing.
    pinch.current = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, s0: scale, cx: (scroller.current!.scrollLeft + mx) / scale, cy: (scroller.current!.scrollTop + my) / scale };
    // A second finger means a gesture, not a drawing: drop whatever the first finger started.
    dropLive();
    if (drag.current) { unhide(drag.current.id); drag.current = null; }
    if (resizing.current) { unhide(resizing.current.id); resizing.current = null; }
    if (scaling.current) { unhide(scaling.current.id); scaling.current = null; setLiveSize(null); }
    pan.current = null; rectAt.current = null;
  };
  const movePinch = () => {
    const pz = pinch.current, st = scroller.current;
    if (!pz || !st || touches.current.size < 2) return;
    const [a, b] = [...touches.current.values()];
    const box = st.getBoundingClientRect();
    const next = Math.min(8, Math.max(0.1, pz.s0 * (Math.hypot(a.x - b.x, a.y - b.y) / pz.d0)));
    const mx = (a.x + b.x) / 2 - box.left, my = (a.y + b.y) / 2 - box.top;
    setZoom(next);
    requestAnimationFrame(() => { st.scrollLeft = pz.cx * next - mx; st.scrollTop = pz.cy * next - my; });
  };

  /** Drop whatever is being drawn (a second finger, a long press). */
  const dropLive = () => { stroke.current = null; hover.current = null; setDraft(null); live.current?.show(null); };
  const markupEl = (id: string) => svg.current?.querySelector<SVGGElement>(`[data-markup="${CSS.escape(id)}"]`) || null;
  /**
   * A markup being moved or resized is drawn on the live layer and hidden on the sheet meanwhile,
   * so the sheet's other markups aren't redrawn on every move.
   */
  const hide = (id: string) => { const el = markupEl(id); if (el) el.style.visibility = 'hidden'; if (selG.current) selG.current.style.visibility = 'hidden'; };
  const unhide = (id: string) => { const el = markupEl(id); if (el) el.style.visibility = ''; if (selG.current) selG.current.style.visibility = ''; live.current?.show(null); };
  /** A markup as it looks on the sheet, with its selection box, for the live layer. */
  const lifted = (m: Markup, data: MarkupData, d: Pt = [0, 0]) => {
    if (!size) return null;
    const b = boxOf({ ...m, data });
    return <g transform={`translate(${d[0] * size.w} ${d[1] * size.h})`}>
      <g opacity={m.private ? 0.75 : 1}>{shapeOf({ kind: m.kind, data }, size, SCALE_KINDS.has(m.kind) ? scale : 1, false, sheets, m.kind === 'symbol' ? symbolMap[m.data.symbolId || ''] : undefined)}</g>
      <rect x={b.x0 * size.w - 4} y={b.y0 * size.h - 4} width={(b.x1 - b.x0) * size.w + 8} height={(b.y1 - b.y0) * size.h + 8} fill="none" stroke="#2563EB" strokeWidth={1} strokeDasharray="4 3" />
    </g>;
  };
  /** The stroke or shape being drawn, as it looks so far. */
  const showStroke = () => {
    const pts = stroke.current, kind = tool as MarkupKind;
    if (!pts) { live.current?.show(null); return; }
    live.current?.show(() => ghost(kind, pts));
  };

  /**
   * Your own selected text's handles (corner: letter size; right edge: box width), then your own
   * text under the pointer, are grabbed with Select or with the Text tool (Nov 16). True when taken.
   */
  const grabText = (e: React.PointerEvent, p: Pt): boolean => {
    if (!size) return false;
    const reach = (coarse ? 22 : 9) / (size.w * scale), reachY = (coarse ? 22 : 9) / (size.h * scale);
    if (selected?.kind === 'text' && mine(selected) && selected.page === pageNo) {
      const b = boxOf(selected);
      if (Math.abs(p[0] - b.x1) < reach && Math.abs(p[1] - b.y1) < reachY) {
        scaling.current = { id: selected.id, m: selected, b, fs0: selected.data.size || 12, w0: selected.data.boxW };
        rectAt.current = svg.current!.getBoundingClientRect();
        (e.target as Element).setPointerCapture?.(e.pointerId);
        return true;
      }
      if (selected.data.boxW && Math.abs(p[0] - b.x1) < (coarse ? 22 : 8) / (size.w * scale) && p[1] >= b.y0 && p[1] <= b.y1) {
        resizing.current = { id: selected.id, x0: b.x0, orig: selected.data.boxW, m: selected };
        rectAt.current = svg.current!.getBoundingClientRect();
        (e.target as Element).setPointerCapture?.(e.pointerId);
        return true;
      }
    }
    if (tool !== 'text') return false;
    const m = hit(p);
    if (!m || m.kind !== 'text' || !mine(m)) return false;
    setSelectedId(m.id);
    drag.current = { id: m.id, from: p, orig: m.data.points, m };
    rectAt.current = svg.current!.getBoundingClientRect();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    return true;
  };

  const onDown = (e: React.PointerEvent) => {
    rectAt.current = null;
    if (e.pointerType === 'pen') penSeen.current = true;
    if (e.pointerType === 'touch') {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.current.size === 2) { startPinch(); return; }
      if (touches.current.size > 2 || pinch.current) return;
      // Drawing with an Apple Pencil: a resting palm or finger moves the sheet instead of drawing on it.
      if (penSeen.current && tool !== 'select' && tool !== 'pan') {
        const sc = scroller.current!;
        pan.current = { x: e.clientX, y: e.clientY, sl: sc.scrollLeft, st: sc.scrollTop };
        return;
      }
    }
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      const tap = { t: Date.now(), x: e.clientX, y: e.clientY };
      const twice = isDoubleTap(lastTap.current, tap);
      lastTap.current = twice ? null : tap;
      // A double tap finishes a polyline / polyshape / path / area (there's no double-click on a phone).
      if (twice && MULTI_POINT.includes(tool as MarkupKind) && draft?.length) { finishMulti(); return; }
      // …and with Select or Pan it zooms in there, or back to the whole sheet.
      if (twice && (tool === 'select' || tool === 'pan')) {
        const st = scroller.current, box = st?.getBoundingClientRect();
        if (zoom !== 'fit' && scale > fitScale * 1.5) { setZoom('fit'); return; }
        const next = Math.min(8, fitScale * 2.5);
        if (st && box) {
          const cx = (st.scrollLeft + e.clientX - box.left) / scale, cy = (st.scrollTop + e.clientY - box.top) / scale;
          setZoom(next);
          requestAnimationFrame(() => { st.scrollLeft = cx * next - (e.clientX - box.left); st.scrollTop = cy * next - (e.clientY - box.top); });
        } else setZoom(next);
        return;
      }
      // Hold a finger on a markup to select it, whatever tool is on.
      if (tool !== 'select' && tool !== 'pan') {
        cancelLongPress();
        const p0 = at(e);
        const lp = { x: e.clientX, y: e.clientY, fired: false, timer: 0 };
        lp.timer = window.setTimeout(() => {
          const m = hit(p0);
          if (!m) return;
          lp.fired = true;
          dropLive(); tapAsk.current = null;
          setSelectedId(m.id);
          navigator.vibrate?.(15);
        }, 500);
        longPress.current = lp;
      }
      // Your own text (or its handles) is picked up to move or size it, even with the Text tool.
      if (tool === 'text' && grabText(e, at(e))) { cancelLongPress(); return; }
      // Text and Pin open their box when the finger lifts, so a long press can still select instead.
      if (tool === 'text' || tool === 'pin') { tapAsk.current = { p: at(e), x: e.clientX, y: e.clientY }; return; }
    }
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const p = at(e);
    if (tool === 'pan' || spaceDown) {
      const s = scroller.current!;
      pan.current = { x: e.clientX, y: e.clientY, sl: s.scrollLeft, st: s.scrollTop };
      (e.target as Element).setPointerCapture?.(e.pointerId);
      return;
    }
    if (tool === 'select') {
      // A selected text's corner (letter size) or right edge (box width).
      if (grabText(e, p)) return;
      const m = hit(p);
      // Someone else's link (or any link, for a viewer) goes where it points; your own is picked up to move.
      if (m?.kind === 'link' && !mine(m)) { follow(m); return; }
      setSelectedId(m?.id || null);
      if (m && mine(m)) { drag.current = { id: m.id, from: p, orig: m.data.points, m }; rectAt.current = svg.current!.getBoundingClientRect(); (e.target as Element).setPointerCapture?.(e.pointerId); }
      // On a touch screen, dragging empty paper with Select moves the sheet.
      else if (!m && e.pointerType !== 'mouse') { const sc = scroller.current!; pan.current = { x: e.clientX, y: e.clientY, sl: sc.scrollLeft, st: sc.scrollTop }; }
      return;
    }
    if (!canDraw) return;
    if (tool === 'text' && grabText(e, p)) return;
    if (tool === 'text' || tool === 'pin') { setAsk(tool === 'pin' ? { kind: 'pin', at: p, value: '' } : { kind: 'text', at: p, value: '' }); return; }
    if (MULTI_POINT.includes(tool as MarkupKind)) {
      if (tool === 'measure_path' && !pageScale) { toast('Set the scale on this page first (⇔): draw over a dimension you know.'); return; }
      setDraft((d) => [...(d || []), p]);
      return;
    }
    if ((tool === 'measure_len') && !pageScale) { toast('Set the scale on this page first (⇔): draw over a dimension you know.'); return; }
    stroke.current = [p, p];
    rectAt.current = svg.current!.getBoundingClientRect();
    showStroke();
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };

  const onMove = (e: React.PointerEvent) => {
    moveGhost(e);
    if (longPress.current && Math.hypot(e.clientX - longPress.current.x, e.clientY - longPress.current.y) > 10) { cancelLongPress(); }
    if (tapAsk.current && Math.hypot(e.clientX - tapAsk.current.x, e.clientY - tapAsk.current.y) > 10) tapAsk.current = null;
    if (e.pointerType === 'touch' && touches.current.has(e.pointerId)) {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch.current) { movePinch(); return; }
    }
    if (pan.current) {
      const s = scroller.current!;
      s.scrollLeft = pan.current.sl - (e.clientX - pan.current.x);
      s.scrollTop = pan.current.st - (e.clientY - pan.current.y);
      return;
    }
    const p = at(e);
    if (scaling.current) {
      // The letters scale with the corner; drawn on the live layer until the pen lifts.
      const s = scaling.current;
      const rx = (p[0] - s.b.x0) / Math.max(1e-6, s.b.x1 - s.b.x0), ry = (p[1] - s.b.y0) / Math.max(1e-6, s.b.y1 - s.b.y0);
      const fs = draggedSize(s.fs0, Math.max(rx, ry));
      if (s.fs === undefined) hide(s.id);
      s.fs = fs;
      s.w = s.w0 ? Math.max(0.03, Math.min(1 - s.b.x0, s.w0 * (fs / s.fs0))) : undefined;
      setLiveSize(fs);
      const data = { ...s.m.data, size: fs, ...(s.w ? { boxW: s.w } : {}) };
      live.current?.show(() => lifted(s.m, data));
      return;
    }
    if (resizing.current) {
      // The box is drawn at its new width on the live layer; the markup itself waits for the pen to lift.
      const r = resizing.current;
      const w = Math.max(0.03, Math.min(1 - r.x0, p[0] - r.x0));
      if (r.w === undefined) hide(r.id);
      r.w = w;
      live.current?.show(() => lifted(r.m, { ...r.m.data, boxW: w }));
      return;
    }
    if (drag.current) {
      const d = drag.current;
      if (!d.d) hide(d.id);
      const by: Pt = [p[0] - d.from[0], p[1] - d.from[1]];
      d.d = by;
      live.current?.show(() => lifted(d.m, d.m.data, by));
      return;
    }
    if (MULTI_POINT.includes(tool as MarkupKind)) {
      if (draft) { hover.current = p; const kind = tool as MarkupKind, pts = draft; live.current?.show(() => ghost(kind, pts, p)); }
      return;
    }
    const pts = stroke.current;
    if (!pts) return;
    if (tool === 'pen' || tool === 'highlight') {
      // An Apple Pencil reports more points than there are frames: take them all, so curves stay smooth.
      const all = (e.nativeEvent as PointerEvent).getCoalescedEvents?.();
      for (const ev of all && all.length ? all : [e]) {
        const q = ev === e ? p : at(ev);
        const last = pts[pts.length - 1];
        if (Math.hypot(q[0] - last[0], q[1] - last[1]) > 0.0015) pts.push(q);
      }
    } else pts[1] = p;
    showStroke();
  };

  const onUp = (e?: React.PointerEvent) => {
    const pressed = longPress.current?.fired;
    cancelLongPress();
    if (e?.pointerType === 'touch') {
      touches.current.delete(e.pointerId);
      if (pinch.current) { if (touches.current.size < 2) pinch.current = null; tapAsk.current = null; return; }
    }
    rectAt.current = null;
    if (pressed) { dropLive(); tapAsk.current = null; return; }
    if (tapAsk.current) {
      const p = tapAsk.current.p;
      tapAsk.current = null;
      if (canDraw) setAsk(tool === 'pin' ? { kind: 'pin', at: p, value: '' } : { kind: 'text', at: p, value: '' });
      return;
    }
    if (pan.current) { pan.current = null; return; }
    if (scaling.current) {
      const s = scaling.current;
      scaling.current = null;
      setLiveSize(null);
      unhide(s.id);
      const m = marks.find((x) => x.id === s.id);
      if (m && s.fs !== undefined && s.fs !== s.fs0) {
        const data = { ...m.data, size: s.fs, ...(s.w ? { boxW: s.w } : {}) };
        replace({ ...m, data });
        void editMarkup(m, { data });
      }
      return;
    }
    if (resizing.current) {
      const r = resizing.current;
      resizing.current = null;
      unhide(r.id);
      const m = marks.find((x) => x.id === r.id);
      if (m && r.w !== undefined && r.w !== r.orig) {
        const data = { ...m.data, boxW: r.w };
        replace({ ...m, data });
        void editMarkup(m, { data });
      }
      return;
    }
    if (drag.current) {
      const d = drag.current;
      drag.current = null;
      unhide(d.id);
      const m = marks.find((x) => x.id === d.id);
      if (m && d.d && (d.d[0] || d.d[1])) {
        const [dx, dy] = d.d;
        const data = { ...m.data, points: d.orig.map(([x, y]) => [x + dx, y + dy] as Pt) };
        replace({ ...m, data });
        void editMarkup(m, { data });
      }
      return;
    }
    const drawn = stroke.current;
    stroke.current = null;
    if (!drawn || MULTI_POINT.includes(tool as MarkupKind) || !size) { live.current?.show(null); return; }
    const kind = tool as MarkupKind;
    // A pen line keeps the points it needs: within 0.6 px of what was drawn, at this zoom.
    const pts = kind === 'pen' || kind === 'highlight' ? simplifyStroke(drawn, 0.6 / scale, size.w, size.h) : drawn;
    // The stroke stays on the live layer until it's saved and drawn as a markup.
    const keep = (k: MarkupKind, d: MarkupData) => void save(k, d).finally(() => { if (!stroke.current) live.current?.show(null); });
    const clear = () => live.current?.show(null);
    if (kind === 'symbol') {
      const sym = symbolMap[symbolId] || symbols[0];
      if (!sym) { clear(); toast(canKeepSymbols ? 'Add a symbol to the library first (+ Add symbol).' : 'There are no symbols yet — an admin adds them.'); return; }
      const dragged = Math.hypot((pts[1][0] - pts[0][0]) * size.w, (pts[1][1] - pts[0][1]) * size.h) >= 8;
      const half = STAMP_DEFAULT / 2, halfH = (STAMP_DEFAULT * size.w) / size.h / 2;
      const box: Pt[] = dragged ? [pts[0], pts[1]] : [[pts[0][0] - half, pts[0][1] - halfH], [pts[0][0] + half, pts[0][1] + halfH]];
      keep('symbol', { points: box, color, width: 1, symbolId: sym.id, label: sym.name });
      return;
    }
    if (kind === 'stamp') {
      // A click drops it at a standard size (square on screen); a drag sets its box.
      const dragged = Math.hypot((pts[1][0] - pts[0][0]) * size.w, (pts[1][1] - pts[0][1]) * size.h) >= 8;
      const half = STAMP_DEFAULT / 2, halfH = (STAMP_DEFAULT * size.w) / size.h / 2;
      const box: Pt[] = dragged ? [pts[0], pts[1]] : [[pts[0][0] - half, pts[0][1] - halfH], [pts[0][0] + half, pts[0][1] + halfH]];
      keep('stamp', { points: box, color, width: Math.max(1.5, width), icon: stampIcon });
      return;
    }
    if (TWO_POINT.includes(kind) && Math.hypot((pts[1][0] - pts[0][0]) * size.w, (pts[1][1] - pts[0][1]) * size.h) < 4) { clear(); return; }
    if (kind === 'scale') { clear(); setAsk({ kind: 'scale', points: pts, value: '', unit: pageScale?.unit || 'ft' }); return; }
    if (kind === 'link') { clear(); setAsk({ kind: 'link', points: pts, to: 'page', page: String(Math.min(pageNo + 1, doc?.numPages || 1)), fileId: '', filePage: '', value: '' }); return; }
    const data: MarkupData = { points: pts, color: kind === 'highlight' && color === MARKUP_COLORS[0] ? '#FACC15' : color, width: kind === 'highlight' ? Math.max(8, width * 5) : width };
    if (kind === 'measure_len' && pageScale) data.label = measureLabel('measure_len', pts, size.w, size.h, pageScale);
    if (FILLABLE.includes(kind) && fill) data.fill = true;
    keep(kind, data);
  };

  // ---------------------------------------------------------------- asks
  const answer = async () => {
    if (!ask || !size) return;
    if (ask.kind === 'text') {
      // New text wraps in a box (Oct 31); it can be dragged wider or narrower.
      // Sized for the sheet (Nov 16): 12 pt reads like 12 pt on a letter page, even on a 36x24 drawing.
      if (ask.value.trim()) {
        const m = await save('text', { points: [ask.at], color, width: 1, text: ask.value.trim(), size: textSize * sheetTextScale(size.w), boxW: Math.min(TEXT_BOX_W * Math.min(2, sheetTextScale(size.w)), 1 - ask.at[0]) });
        if (m) setSelectedId(m.id); // ready to drag, or to size by its corner
      }
    } else if (ask.kind === 'link') {
      let target: LinkTarget | null = null;
      if (ask.to === 'page') {
        const n = Math.floor(Number(ask.page));
        if (!(n >= 1 && n <= (doc?.numPages || 1))) { toast(`Pick a page from 1 to ${doc?.numPages || 1}`); return; }
        target = { type: 'page', page: n };
      } else {
        const f = otherFiles.find((x) => x.id === ask.fileId);
        if (!f) { toast('Pick the file to link to'); return; }
        const n = Math.floor(Number(ask.filePage));
        target = { type: 'file', fileId: f.id, name: f.name, ...(isPdfFile(f) && n >= 1 ? { page: n } : {}) };
      }
      await save('link', { points: ask.points, color: '#1D4ED8', width: 1.5, target });
    } else if (ask.kind === 'pin') {
      // Selected straight away, so photos can go on it.
      const m = await save('pin', { points: [ask.at], color, width: 1, ...(ask.value.trim() ? { text: ask.value.trim() } : {}) });
      if (m) { setSelectedId(m.id); setPanel(true); }
    } else if (ask.kind === 'scale') {
      const real = parseLength(ask.value, ask.unit);
      if (!real) { toast(ask.unit === 'ft' ? 'Type a length like 12\'-6" or 12.5' : 'Type a length like 3.81'); return; }
      await save('scale', { points: ask.points, color: '#7C3AED', width: 1.5, real, unit: ask.unit });
      toast('Scale set for this page — measure away');
    } else if (ask.kind !== 'symbols') {
      const ms = ask.markups;
      const m = ms[0];
      const brief = markupsBrief(ms, file, window.location.origin, ms.length > 1 ? pageName : undefined);
      const subject = ask.value.trim() || brief.subject;
      // One markup: its note, then the link; several: the list says each one's note.
      const from = ms.length > 1 ? brief.body : `${brief.question ? brief.question + '\n\n' : ''}${brief.body}`;
      const csi = ms.find((x) => x.data.csiCodeId)?.data.csiCodeId;
      // Every markup links to what was made, so each one's panel opens it.
      const linkAll = async (linkType: MarkupLinkType, linkId: string) => {
        for (const x of ms) replace(await api.fileRoom.editMarkup(x.id, { linkType, linkId }));
      };
      setBusy(true);
      try {
        if (ask.kind === 'rfi') {
          if (!projectId) throw new Error('This file isn’t in a project.');
          const rfi = await api.rfis.create({
            projectId, subject, question: brief.rfiQuestion,
            drawingRef: brief.drawingRef,
            drawings: ms.map((x) => ({ fileId: file.id, name: file.name, markupId: x.id, page: x.page })),
            ...(csi ? { csiCodeId: csi } : {}),
          });
          await linkAll('rfi', rfi.id);
          toast(`RFI ${rfi.number ? '#' + rfi.number + ' ' : ''}drafted${ms.length > 1 ? ` from ${ms.length} markups` : ''} — open it from the markup’s panel when you’re ready`);
        } else if (ask.kind === 'co') {
          if (!projectId) throw new Error('This file isn’t in a project.');
          // Its CSI code goes on the change order's first line, so the change is tracked to the contract (Nov 3 sync).
          const co: any = await api.finance.createChangeOrder(projectId, { title: subject, reason: 'unforeseen', description: from, ...(csi ? { items: [{ description: subject, csiCodeId: csi }] } : {}) });
          await linkAll('co', co.id);
          toast(`Change order ${co.number || ''} drafted — open it from the markup’s panel when you’re ready`);
        } else {
          const record = ask.kind === 'record';
          const t: any = await api.tasks.create({
            subject, project: projectName || '', description: from,
            ...(record ? { topicType: ask.topic || 'Observation' } : {}),
            ...(csi ? { csiCodeId: csi } : {}),
          });
          await linkAll(record ? 'record' : 'task', t.id);
          toast(record ? `${ask.topic || 'Observation'} added to FOR RECORD` : `Task created${ms.length > 1 ? ` from ${ms.length} markups` : ''}`);
        }
        setPicking(null);
        // Stay in the drawing (Oct 31): the panel links to what was made.
        setSelectedId(m.id);
        setPanel(true);
      } catch (e) { toast('⚠ ' + ((e as Error).message || 'Not created')); }
      finally { setBusy(false); }
    }
    setAsk(null);
  };

  // ---------------------------------------------------------------- exports
  const visibleLayers = layers.filter((l) => !hidden.has(l.key)).map((l) => l.key);
  const download = async () => {
    setBusy(true);
    try {
      const bytes = await api.fileRoom.markedUpPdf(file.id, hidden.size ? visibleLayers : undefined);
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url; a.download = file.name.replace(/\.pdf$/i, '') + ' (marked up).pdf';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) { toast('⚠ ' + ((e as Error).message || 'Download failed')); }
    finally { setBusy(false); }
  };
  const saveCopy = async () => {
    setBusy(true); setCopying(true);
    try {
      const f = await api.fileRoom.saveMarkedUpCopy(file.id, hidden.size ? visibleLayers : undefined);
      toast(`Saved “${f.name}” beside the drawing. The drawing itself is unchanged and your markups stay editable — delete the copy any time to go back.`);
      onSavedCopy?.();
    } catch (e) { toast('⚠ ' + ((e as Error).message || 'Not saved')); }
    finally { setBusy(false); setCopying(false); }
  };

  // Email the markups (Nov 3 sync): a marked-up copy is saved beside the drawing and its link emailed.
  const canEmail = authUser?.roleKey === 'admin' || (authUser?.tier || currentUser?.tier) === 'internal';
  const [emailing, setEmailing] = useState<{ to: string; note: string } | null>(null);
  const sendEmail = async () => {
    if (!emailing?.to.trim()) return;
    setBusy(true);
    try {
      const f = await api.fileRoom.saveMarkedUpCopy(file.id, hidden.size ? visibleLayers : undefined);
      await api.fileRoom.email(f.id, emailing.to.trim(), emailing.note.trim());
      toast(`Emailed “${f.name}” to ${emailing.to.trim()}`);
      setEmailing(null);
      onSavedCopy?.();
    } catch (e) { toast('⚠ ' + ((e as Error).message || 'Not sent')); }
    finally { setBusy(false); }
  };

  // ---------------------------------------------------------------- links
  const otherFiles = [...(projectFiles || []), ...extraFilesList()].filter((f, i, all) => f.id !== file.id && all.findIndex((x) => x.id === f.id) === i).sort((a, b) => a.name.localeCompare(b.name));
  /** Pages visited by following links on this drawing, for "← Back to p. 2". */
  const [pageTrail, setPageTrail] = useState<number[]>([]);
  const follow = (m: Markup) => {
    const t = m.data.target;
    if (!t) return;
    if (t.type === 'page') {
      if (t.page > (doc?.numPages || 0)) { toast(`This drawing has no page ${t.page}`); return; }
      setPageTrail((tr) => [...tr, pageNo]);
      setPageNo(t.page);
      setSelectedId(null);
      return;
    }
    const f = (projectFiles || []).find((x) => x.id === t.fileId);
    if (projectFiles && !f) { toast('That file is no longer in the File Room.'); return; }
    if (isMarkableFile(f || { name: t.name }) && onOpenFile) onOpenFile(t.fileId, t.page, pageNo);
    else window.open(api.fileRoom.previewUrl(t.fileId), '_blank', 'noopener');
  };
  const goBack = () => { const tr = [...pageTrail]; const p = tr.pop(); setPageTrail(tr); if (p) setPageNo(p); };
  const uploadTarget = async (fl: FileList | null) => {
    if (!fl?.length || !projectId || ask?.kind !== 'link') return;
    setBusy(true);
    try {
      const folder = file.folderPath || (projectFiles || []).find((f) => f.id === file.id)?.folderPath || [];
      const saved = await api.fileRoom.upload(projectId, folder, fl) as any;
      const f = Array.isArray(saved) ? saved[0] : saved?.files?.[0];
      if (!f?.id) throw new Error('Upload failed');
      onUploaded?.();
      setAsk({ ...ask, to: 'file', fileId: f.id, filePage: '' });
      extraFiles.current.push({ id: f.id, name: f.name, mimeType: f.mimeType, folderPath: folder });
      toast(`Uploaded “${f.name}”`);
    } catch (e) { toast('⚠ ' + ((e as Error).message || 'Upload failed')); }
    finally { setBusy(false); }
  };

  // ---------------------------------------------------------------- closing
  /** Markups save as they're drawn; only a half-drawn area or a typed-in dialog would be lost. */
  const close = () => {
    const unfinished = (draft && MULTI_POINT.includes(tool as MarkupKind) && draft.length > 0) || (ask && 'value' in ask && ask.value.trim());
    if (unfinished && !window.confirm('Discard what you’re drawing?')) return;
    onClose();
  };

  // ---------------------------------------------------------------- search
  const openSearch = () => setSearch((cur) => cur || { q: '', hits: [], at: 0, busy: false, noText: false });
  /** A page's text runs, as boxes in page-relative coordinates (read once). */
  const runsOf = async (n: number): Promise<TextRun[]> => {
    const have = pageText.current.get(n);
    if (have) return have;
    const page = await doc!.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const runs: TextRun[] = [];
    for (const it of tc.items as any[]) {
      if (!it.str?.trim()) continue;
      const [, , c, d, e, f] = it.transform;
      const fh = Math.hypot(c, d) || it.height || 10;
      const a = vp.convertToViewportPoint(e, f);
      const b = vp.convertToViewportPoint(e + (it.width || 0), f + fh);
      runs.push({ str: it.str, x0: Math.min(a[0], b[0]) / vp.width, x1: Math.max(a[0], b[0]) / vp.width, y0: Math.min(a[1], b[1]) / vp.height, y1: Math.max(a[1], b[1]) / vp.height });
    }
    pageText.current.set(n, runs);
    return runs;
  };
  const searchSeq = useRef(0);
  const runSearch = async (q: string) => {
    const seq = ++searchSeq.current;
    setSearch({ q, hits: [], at: 0, busy: !!q.trim(), noText: false });
    if (!q.trim() || !doc) return;
    const hits: Hit[] = [];
    let anyText = false;
    for (let n = 1; n <= doc.numPages; n++) {
      const runs = await runsOf(n).catch(() => []);
      if (seq !== searchSeq.current) return;
      if (runs.length) anyText = true;
      for (const h of textMatches(runs, q)) hits.push({ page: n, ...h });
    }
    const ql = q.trim().toLowerCase();
    for (const m of shownMarks) {
      const note = [m.data.note, m.data.text || m.data.label || (m.kind === 'link' ? linkLabel(m.data.target) : '')].filter(Boolean).join(' · ');
      if (note.toLowerCase().includes(ql)) hits.push({ page: m.page, markupId: m.id, box: boundsOf(m, 0.02, 0.02), context: `${KIND_LABEL[m.kind]}: ${note.split('\n')[0].slice(0, 70)}` });
    }
    hits.sort((a, b) => a.page - b.page || a.box.y0 - b.box.y0);
    setSearch({ q, hits, at: 0, busy: false, noText: !anyText });
    if (hits[0]) goToHit(hits[0]);
  };
  const goToHit = (h: Hit) => {
    setPageNo(h.page);
    if (h.markupId) setSelectedId(h.markupId);
    // Bring it into view once the page is drawn at this size.
    window.setTimeout(() => {
      const st = scroller.current, pg = svg.current;
      if (!st || !pg) return;
      const r = pg.getBoundingClientRect(), sr = st.getBoundingClientRect();
      st.scrollLeft += r.left - sr.left + h.box.x0 * r.width - sr.width / 2;
      st.scrollTop += r.top - sr.top + h.box.y0 * r.height - sr.height / 2;
    }, 60);
  };
  const stepHit = (dir: 1 | -1) => {
    if (!search?.hits.length) return;
    const at = (search.at + dir + search.hits.length) % search.hits.length;
    setSearch({ ...search, at });
    goToHit(search.hits[at]);
  };
  const searchTimer = useRef<number>(0);

  // ---------------------------------------------------------------- layers and pins
  const canRename = (l: { named: boolean; authorId: string | null }) => canDraw && (l.named || isAdmin || (!!me && l.authorId === me));
  const renameLayer = async (l: { key: string; name: string; named: boolean; authorId: string | null }) => {
    const to = window.prompt(l.named ? 'Rename the layer' : 'Name this layer (e.g. “Electrical walk”)', l.named ? l.name : '');
    if (to === null || !to.trim() || to.trim() === l.name) return;
    try {
      const r = await api.fileRoom.renameLayer(file.id, l.named ? l.name : null, to.trim(), l.authorId);
      setMarks((prev) => prev.map((m) => (layerKey(m) === l.key ? { ...m, layer: r.layer } : m)));
      if (l.named && layer.toLowerCase() === l.name.toLowerCase()) setLayer(r.layer);
      if (hidden.has(l.key)) { const n = new Set(hidden); n.delete(l.key); n.add(layerKey({ layer: r.layer })); setHidden(n); }
      toast(`Layer renamed “${r.layer}”`);
    } catch (e) { toast('⚠ ' + ((e as Error).message || 'Not renamed')); }
  };
  const pickLayer = (v: string) => {
    if (v !== '__new') { setLayer(v); return; }
    const name = window.prompt('New layer name (e.g. “Electrical walk”, “Owner comments”)', '');
    if (name && name.trim()) { setLayer(name.trim().replace(/[\s,]+/g, ' ').slice(0, 60)); toast('New markups go on “' + name.trim() + '”'); }
  };
  const addPhotos = async (m: Markup, files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try { replace(await api.fileRoom.addPinPhotos(m.id, files)); toast(files.length === 1 ? 'Photo pinned' : `${files.length} photos pinned`); }
    catch (e) { toast('⚠ ' + ((e as Error).message || 'Photo not added')); }
    finally { setBusy(false); }
  };
  // Nov 28 deck (slide 27): a markup's trail -- dated notes, photos, files and sketches, in order.
  const [trailNote, setTrailNote] = useState<string | null>(null);
  const [sketching, setSketching] = useState(false);
  const trailInput = useRef<HTMLInputElement>(null);
  const trailKind = useRef<'photo' | 'file'>('photo');
  const trailPick = (kind: 'photo' | 'file') => {
    trailKind.current = kind;
    const el = trailInput.current;
    if (!el) return;
    el.accept = kind === 'photo' ? 'image/*' : '';
    el.value = '';
    el.click();
  };
  const addTrail = async (m: Markup, kind: MarkupTrailEntry['kind'], text?: string, files?: File[] | FileList | null) => {
    if (!text?.trim() && !files?.length) return;
    setBusy(true);
    try {
      replace(await api.fileRoom.addMarkupTrail(m.id, { kind, text: text?.trim() || undefined }, files?.length ? files : undefined));
      setTrailNote(null);
      toast(kind === 'note' ? 'Note added' : kind === 'sketch' ? 'Sketch added' : files && files.length > 1 ? `${files.length} added` : `${kind === 'photo' ? 'Photo' : 'File'} added`);
    } catch (e) { toast('⚠ ' + ((e as Error).message || 'Not added')); }
    finally { setBusy(false); }
  };
  const askValue = (m: Markup) => markupName(m) || (m.data.text ? m.data.text.split('\n')[0].slice(0, 120) : '');
  const removePhoto = async (m: Markup, fileId: string) => {
    try { replace(await api.fileRoom.removePinPhoto(m.id, fileId)); } catch (e) { toast('⚠ ' + ((e as Error).message || 'Not removed')); }
  };

  // ---------------------------------------------------------------- drawing a markup
  const render = (m: { kind: MarkupKind; data: MarkupData }, ghost = false) => (size ? shapeOf(m, size, scale, ghost) : null);

  /** A markup as it's being drawn (shown on the live layer): the points so far, and where the pointer is for click-out tools. */
  const ghost = (kind: MarkupKind, draft: Pt[], hoverAt?: Pt | null) => {
    if (!size) return null;
    if (MULTI_POINT.includes(kind)) {
      const pts = hoverAt ? [...draft, hoverAt] : draft;
      const live = (kind === 'measure_path' || kind === 'measure_area') && pageScale && pts.length >= (MIN_POINTS[kind] || 2) ? measureLabel(kind, pts, size.w, size.h, pageScale) : '';
      const last = pts[pts.length - 1];
      return <g>
        <polyline points={pts.map((p) => [p[0] * size.w, p[1] * size.h].join(',')).join(' ')} fill="none" stroke={color} strokeWidth={width} strokeDasharray={kind === 'polyline' || kind === 'polygon' ? undefined : '5 4'} opacity={0.8} />
        {pts.map((p, i) => <circle key={i} cx={p[0] * size.w} cy={p[1] * size.h} r={2.5 / scale} fill={color} />)}
        {live && <text x={last[0] * size.w + 6 / scale} y={last[1] * size.h - 6 / scale} fontSize={11 / scale} fill={color} stroke="#fff" strokeWidth={3 / scale} paintOrder="stroke" fontFamily="Helvetica, Arial, sans-serif">{live}</text>}
      </g>;
    }
    const data: MarkupData = { points: draft, color: kind === 'highlight' && color === MARKUP_COLORS[0] ? '#FACC15' : color, width: kind === 'highlight' ? Math.max(8, width * 5) : width };
    if (kind === 'measure_len' && pageScale) data.label = measureLabel('measure_len', draft, size.w, size.h, pageScale);
    if (FILLABLE.includes(kind) && fill) data.fill = true;
    return render({ kind, data }, true);
  };
  // Clicked-out points (polyline, path, area) show on the live layer too; it follows the clicks and the tool's settings.
  useEffect(() => {
    if (stroke.current) return;
    if (draft && MULTI_POINT.includes(tool as MarkupKind)) { const kind = tool as MarkupKind, pts = draft, h = hover.current; live.current?.show(() => ghost(kind, pts, h)); }
    else live.current?.show(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, tool, color, width, fill, scale, pageScale, size]);

  const selBox = selected && selected.page === pageNo && size ? boxOf(selected) : null;
  const textHandles = selected && selBox && size && selected.kind === 'text' && mine(selected) && (tool === 'select' || tool === 'text');
  const resizeHandle = textHandles && selected.data.boxW;
  const sk = size ? sheetTextScale(size.w) : 1;
  const cursor = tool === 'pan' || spaceDown ? (pan.current ? 'grabbing' : 'grab') : tool === 'select' ? 'default' : tool === 'text' ? 'text' : tool === 'pin' ? 'copy' : 'crosshair';
  const pages = doc?.numPages || 0;
  const listed = (listAll ? shownMarks : onPage).slice().sort((a, b) => a.page - b.page || a.createdAt.localeCompare(b.createdAt));

  // ---------------------------------------------------------------- phones (Nov 4)
  // The tool each group last used: tapping the group again picks it straight away.
  const toolInfo = (k: string) => TOOLS.find((t) => t.key === k);
  const pickTool = (k: string) => { setTool(k as Tool); setDraft(null); setLastInGroup((g) => ({ ...g, [groupOfTool(k)]: k })); setBs(null); if (k === 'symbol') setPaletteOpen(true); };
  const groups = TOOL_GROUPS.filter((g) => canDraw || g.key === 'select' || g.key === 'pan');
  const phoneBar = (
    <>
      {groups.map((g) => {
        const on = g.tools.includes(tool);
        const shown = on ? tool : lastInGroup[g.key];
        const icon = shown ? toolInfo(shown)?.icon || g.icon : g.icon;
        return (
          <button key={g.key} type="button" className={'mk-tool mk-group' + (on ? ' is-on' : '')} aria-label={g.label} title={g.label} aria-pressed={on}
            onClick={() => { if (g.tools.length === 1) pickTool(g.tools[0]); else if (!on && shown) pickTool(shown); else setBs({ group: g.key }); }}>
            {icon}{g.tools.length > 1 && <small aria-hidden>▾</small>}
          </button>
        );
      })}
      {canDraw && <>
        <i className="mk-sep" />
        <button type="button" className="mk-tool" aria-label="Colour and thickness" title="Colour and thickness" onClick={() => setBs('colour')}><span className="mk-dot" style={{ background: color }} /></button>
        <button type="button" className="mk-tool" title="Undo" aria-label="Undo" onClick={() => void step(true)}>↶</button>
        <button type="button" className="mk-tool" title="Redo" aria-label="Redo" onClick={() => void step(false)}>↷</button>
      </>}
    </>
  );
  const sheetRow = (label: string, onClick: () => void, disabled = false, hint?: string) => (
    <button type="button" className="mk-bs-row" disabled={disabled} onClick={() => { setBs(null); onClick(); }}>{label}{hint && <small>{hint}</small>}</button>
  );
  const bottomSheet = bs && (
    <div className="mk-bs-bg" onClick={() => setBs(null)}>
      <div className="mk-bs" role="dialog" aria-label={bs === 'more' ? 'More' : bs === 'colour' ? 'Colour' : 'Tools'} onClick={(e) => e.stopPropagation()}>
        <span className="mk-bs-grip" aria-hidden />
        {bs === 'more' && <>
          {phone && sheetRow('Search the drawing', () => openSearch())}
          {phone && sheetRow(zoom === 'fit' ? `Zoom ${Math.round(scale * 100)}% — fits the screen` : 'Fit the whole sheet', () => setZoom('fit'), zoom === 'fit', 'Pinch to zoom, or double-tap with Select')}
          {sheetRow('Download marked-up PDF', () => void download(), busy || !marks.length)}
          {canEmail && sheetRow('Email the markups', () => setEmailing({ to: '', note: '' }), busy || !marks.length)}
          {canDraw && sheetRow('Save marked-up copy', () => void saveCopy(), busy || !marks.length, 'Beside the drawing; the drawing isn’t changed')}
          {otherRevisions.length > 0 && sheetRow(compare ? 'Stop comparing' : 'Compare with another revision', () => { if (compare) setCompare(null); else if (otherRevisions.length === 1) startCompare(otherRevisions[0]); else setComparePick(true); })}
          {canDraw && pages > 0 && sheetRow('Name this sheet', () => void renameSheet(pageNo))}
          {canDraw && pages > 0 && sheetRow('Read sheet titles again', () => void readTitles(true), !!readingTitles)}
          {canDraw && pages > 0 && sheetRow('Pick where the sheet number and title are…', () => { setAreaPick('num'); setBs(null); }, !!readingTitles)}
          {canDraw && <label className="mk-bs-row"><input type="checkbox" checked={privateDraft} onChange={(e) => setPrivateDraft(e.target.checked)} /> Private drafts <small>Only you see what you draw while this is on</small></label>}
        </>}
        {bs === 'colour' && <>
          <div className="mk-bs-swatches">
            {MARKUP_COLORS.map((c) => <button key={c} type="button" className={'mk-swatch' + (color === c ? ' is-on' : '') + (c === '#FFFFFF' ? ' is-white' : '')} style={{ background: c }} aria-label={c === '#FFFFFF' ? 'White' : c}
              onClick={() => { setColor(c); if (selected && mine(selected) && !['link', 'scale', 'pin'].includes(selected.kind) && selected.data.color.toUpperCase() !== c) void editMarkup(selected, { data: { ...selected.data, color: c } }); }} />)}
          </div>
          <div className="mk-bs-widths" role="group" aria-label="Thickness">
            {[1, 2, 3, 5, 8].map((w) => <button key={w} type="button" className={'mk-btn' + (width === w ? ' is-on' : '')} onClick={() => setWidth(w)} aria-label={`${w} point${w === 1 ? '' : 's'}`}><span style={{ display: 'block', height: Math.max(1, w), width: 26, background: 'currentColor', borderRadius: 4 }} /></button>)}
          </div>
        </>}
        {typeof bs === 'object' && (
          <div className="mk-bs-tools">
            {(TOOL_GROUPS.find((g) => g.key === bs.group)?.tools || []).map((k) => {
              const t = toolInfo(k);
              return t && <button key={k} type="button" className={'mk-bs-tool' + (tool === k ? ' is-on' : '')} onClick={() => pickTool(k)}><span>{t.icon}</span>{t.label.split(' — ')[0].split(' (')[0]}</button>;
            })}
          </div>
        )}
      </div>
    </div>
  );
  // While a click-by-click shape is being drawn: finish it, take back a point, or drop it (no double-click on a phone).
  const multiPill = canDraw && MULTI_POINT.includes(tool as MarkupKind) && !!draft?.length && (
    <div className="mk-pill" role="toolbar" aria-label="Finish the shape">
      <button type="button" className="mk-btn is-text is-dark" onClick={finishMulti}>✓ Done</button>
      <button type="button" className="mk-btn is-text" onClick={() => setDraft((d) => (d && d.length > 1 ? d.slice(0, -1) : null))}>↶ Point</button>
      <button type="button" className="mk-btn is-text" onClick={() => { setDraft(null); hover.current = null; }}>✕ Cancel</button>
    </div>
  );
  // A selected markup on a phone or iPad (list closed): the everyday actions, without opening the list.
  const actionBar = coarse && selected && !draft && !panel && (
    <div className="mk-actionbar" role="toolbar" aria-label="Selected markup">
      <span className="mk-actionbar-name">{selected.data.note || KIND_LABEL[selected.kind]}</span>
      <button type="button" className="mk-btn is-text" onClick={() => setPanel(true)}>Details</button>
      {mine(selected) && !['link', 'scale', 'pin'].includes(selected.kind) && <button type="button" className="mk-btn" aria-label="Colour" onClick={() => setBs('colour')}><span className="mk-dot" style={{ background: selected.data.color }} /></button>}
      {mine(selected) && <button type="button" className="mk-btn is-text is-danger" onClick={() => void removeMarkup(selected)}>Delete</button>}
      <button type="button" className="mk-btn" aria-label="Deselect" onClick={() => setSelectedId(null)}>✕</button>
    </div>
  );

  return createPortal(
    <div className={'mk-shell' + (coarse ? ' is-touch' : '') + (phone ? ' is-phone' : '') + (landscape ? ' is-landscape' : '')} role="dialog" aria-label={`Mark up ${file.name}`}>
      <header className="mk-top">
        <button type="button" className="mk-btn is-text mk-close" onClick={close} aria-label="Close drawing" title="Close the drawing (your markups are already saved)">✕<span> Close drawing</span></button>
        <div className="mk-title" title={file.name}>{file.name}{file.isLatest === false && <span className="mk-old">older revision — these markups belong to it</span>}</div>
        {setTab && DRAWING_TAB_CHIP[setTab] && (
          <span className="mk-settab" role="status" title={DRAWING_TAB_CHIP[setTab]!.text} style={{ padding: '3px 10px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, whiteSpace: 'nowrap', background: DRAWING_TAB_CHIP[setTab]!.bg, color: DRAWING_TAB_CHIP[setTab]!.c, overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '42vw' }}>
            {phone ? DRAWING_TAB_CHIP[setTab]!.short : DRAWING_TAB_CHIP[setTab]!.text}
          </span>
        )}
        {rfiDraft && (
          <span className="mk-rfi-draft" role="status" title="Markups on this layer are seen by our team only, until the RFI is answered and they’re published to the set"
            style={{ padding: '3px 10px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, whiteSpace: 'nowrap', background: layer === rfiDraft.layer ? '#FBEBDD' : 'var(--c-efede8)', color: layer === rfiDraft.layer ? '#8A4B12' : 'var(--muted)' }}>
            {layer === rfiDraft.layer ? `✎ ${rfiDraft.number} draft · our team only` : `${rfiDraft.number}: switch to its layer to add callouts`}
          </span>
        )}
        <div className="mk-pages">
          {!phone && <button type="button" className="mk-btn" disabled={pageNo <= 1} onClick={() => setPageNo(pageNo - 1)} aria-label="Previous page">‹</button>}
          {(Object.keys(sheets).length > 0 || pages > 1) && pages > 0 ? (
            doc ? <SheetPicker doc={doc} pages={pages} page={pageNo} label={(n) => (sheet(n) ? `${sheet(n)} · p. ${n}` : `p. ${n}`)} onPick={setPageNo} /> : (
              <select className="mk-sheet" aria-label="Sheet" value={pageNo} onChange={(e) => setPageNo(Number(e.target.value))}>
                {Array.from({ length: pages }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{sheet(n) ? `${sheet(n)} · p. ${n}` : `p. ${n}`}</option>)}
              </select>
            )
          ) : <span>Page <input aria-label="Page" value={pageNo} onChange={(e) => { const n = Number(e.target.value); if (n >= 1 && n <= pages) setPageNo(n); }} /> of {pages || '…'}</span>}
          {canDraw && pages > 0 && !coarse && <button type="button" className="mk-btn" onClick={() => void renameSheet(pageNo)} aria-label="Name this sheet" title="Name this page by its sheet number (A100, E103…)">✎</button>}
          {canDraw && pages > 0 && !coarse && <button type="button" className="mk-btn" disabled={!!readingTitles} onClick={() => void readTitles(true)} aria-label="Read sheet titles" title="Read every page’s sheet number and title from its title block (scans by OCR)">↻</button>}
          {canDraw && pages > 0 && !coarse && <button type="button" className="mk-btn" disabled={!!readingTitles} onClick={() => setAreaPick('num')} aria-label="Pick title areas" title="Draw a box around the sheet number, then one around the title — every page is read from there">⌗</button>}
          {readingTitles && <span className="mk-muted" role="status">{readingTitles}</span>}
          {!phone && <button type="button" className="mk-btn" disabled={pageNo >= pages} onClick={() => setPageNo(pageNo + 1)} aria-label="Next page">›</button>}
        </div>
        {!phone && <div className="mk-zoom">
          {!phone && <button type="button" className="mk-btn" onClick={() => setZoom(Math.max(0.1, scale / 1.25))} aria-label="Zoom out">−</button>}
          <button type="button" className="mk-btn is-text" onClick={() => setZoom('fit')}>{zoom === 'fit' ? 'Fit' : `${Math.round(scale * 100)}%`}</button>
          {!phone && <button type="button" className="mk-btn" onClick={() => setZoom(Math.min(8, scale * 1.25))} aria-label="Zoom in">+</button>}
        </div>}
        {!phone && <button type="button" className={'mk-btn' + (search ? ' is-on' : '')} onClick={() => (search ? setSearch(null) : openSearch())} aria-label="Search the drawing" title="Search the drawing’s text and markup notes (Ctrl+F)" aria-pressed={!!search}>🔍</button>}
        {otherRevisions.length > 0 && !coarse && (
          <span className="mk-compare-wrap">
            <button type="button" className={'mk-btn is-text' + (compare ? ' is-on' : '')} aria-pressed={!!compare} title="Compare with another revision: removed in red, added in blue"
              onClick={() => { if (compare) setCompare(null); else if (otherRevisions.length === 1) startCompare(otherRevisions[0]); else setComparePick(!comparePick); }}>⇄ {compare ? 'Stop comparing' : 'Compare'}</button>
            {comparePick && (
              <div className="mk-compare-pick" role="menu">
                <b>Compare with…</b>
                {/* Nov 20 (Edward): the approved base first -- compare is between it and what you're looking at. */}
                {[...otherRevisions].sort((x, y) => Number(y.id === approvedId) - Number(x.id === approvedId) || (y.updatedAt || '').localeCompare(x.updatedAt || '')).map((r) => (
                  <button key={r.id} type="button" role="menuitem" className={pickCompareDefault(file.id, revisions || [], approvedId)?.id === r.id ? 'is-default' : ''} onClick={() => startCompare(r)}>
                    {r.id === approvedId ? `Approved base (${setRev(r.id) || revLabel(r)})` : setRev(r.id) ? `${setRev(r.id)} · ${revLabel(r)}` : `Rev. ${revLabel(r)}`}
                  </button>
                ))}
              </div>
            )}
          </span>
        )}
        <span className="mk-spacer" />
        {!coarse && <button type="button" className="mk-btn is-text" disabled={busy || !marks.length} onClick={download} title="The PDF with the layers you’re showing drawn in">Download marked-up PDF</button>}
        {canEmail && !coarse && <button type="button" className="mk-btn is-text" disabled={busy || !marks.length} onClick={() => setEmailing({ to: '', note: '' })} title="Saves a marked-up copy and emails a link to it">Email</button>}
        {canDraw && (savingMarks > 0 || markSaveFailed || marks.length > 0) && (
          <span className={'mk-saved' + (savingMarks ? ' is-saving' : markSaveFailed ? ' is-failed' : '')} role="status" aria-live="polite"
            title={markSaveFailed && !savingMarks ? 'The last change didn’t save — try it again' : 'Each markup is saved as soon as it’s drawn'}>
            {savingMarks ? <><i className="mk-spin" aria-hidden />Saving…</> : markSaveFailed ? '⚠ Not saved' : '✓ Saved'}
          </span>
        )}
        {canDraw && !coarse && <button type="button" className="mk-btn is-text is-dark" disabled={busy || !marks.length} aria-busy={copying} onClick={saveCopy} title="Saves a separate PDF with the markups drawn in, beside the drawing. The original drawing is never changed, and the markups stay editable here.">{copying ? <><i className="mk-spin is-light" aria-hidden />Saving copy…</> : 'Save marked-up copy'}</button>}
        <button type="button" className="mk-btn" onClick={() => setPanel(!panel)} aria-label="Markup list" aria-pressed={panel}>☰</button>
        {coarse && <button type="button" className="mk-btn" onClick={() => setBs('more')} aria-label="More" title="Download, email, save a copy, compare, sheet names">⋯</button>}
      </header>
      <DrawingSetBanner state={drawingSet.state} fileId={file.id} reviewLayersShown={reviewShown} onOpenFile={onOpenFile ? (id) => onOpenFile(id) : undefined}
        onHideReview={() => setHidden(new Set([...hidden, ...layers.filter(notApproved).map((l) => l.key)]))} />

      <div className="mk-body">
        <nav className="mk-tools" aria-label="Markup tools">
          {paletteOpen && canDraw && (
            <SymbolPalette anchor={phone ? null : symbolToolRef.current} symbols={symbols} selectedId={symbolMap[symbolId] ? symbolId : ''} canKeep={canKeepSymbols}
              onPick={chooseSymbol} onAdd={(f) => void addSymbol(f)} onManage={() => { setPaletteOpen(false); setAsk({ kind: 'symbols' }); }}
              onClose={() => setPaletteOpen(false)} />
          )}
          {phone ? phoneBar : <>
          {TOOLS.filter((t) => canDraw || t.group === 'nav').map((t, i, arr) => (
            <span key={t.key} style={{ display: 'contents' }}>
              {i > 0 && arr[i - 1].group !== t.group && <i className="mk-sep" />}
              {t.key === 'symbol' ? (
                // Nov 23: ◆ plus ▾ -- the symbols as pictures; picking one puts it on the drawing.
                <span ref={symbolToolRef} className="mk-tool-split">
                  <button type="button" className={'mk-tool' + (tool === t.key ? ' is-on' : '')} title={symbolMap[symbolId] ? `Symbol: ${symbolMap[symbolId].name} — click the drawing to drop it` : t.label} aria-label={t.label} aria-pressed={tool === t.key}
                    onClick={() => { setTool(t.key); setDraft(null); if (tool !== 'symbol') setPaletteOpen(true); }}>
                    {tool === 'symbol' && symbolMap[symbolId] ? <img className="mk-tool-symbol" src={symbolMap[symbolId].image} alt="" /> : t.icon}
                  </button>
                  <button type="button" className={'mk-tool-caret' + (paletteOpen ? ' is-open' : '')} aria-label="Choose a symbol" aria-haspopup="dialog" aria-expanded={paletteOpen}
                    title="Choose a symbol" onClick={() => setPaletteOpen((v) => !v)}>▾</button>
                </span>
              ) : (
                <button type="button" className={'mk-tool' + (tool === t.key ? ' is-on' : '')} title={t.label} aria-label={t.label} aria-pressed={tool === t.key}
                  onClick={() => { setTool(t.key); setDraft(null); }}>{t.icon}</button>
              )}
            </span>
          ))}
          </>}
          {canDraw && !phone && <>
            <i className="mk-sep" />
            {MARKUP_COLORS.map((c) => <button key={c} type="button" className={'mk-swatch' + (color === c ? ' is-on' : '') + (c === '#FFFFFF' ? ' is-white' : '')} style={{ background: c }} aria-label={c === '#FFFFFF' ? 'White (covers lines)' : `Colour ${c}`} title={c === '#FFFFFF' ? 'White — draw over lines to cover them' : undefined} onClick={() => setColor(c)} />)}
            <i className="mk-sep" />
            <select aria-label="Thickness (points)" title="Thickness (points)" value={width} onChange={(e) => setWidth(Number(e.target.value))}>
              {[1, 2, 3, 5, 8].map((w) => <option key={w} value={w}>{w}</option>)}
            </select>
            <label className="mk-private" title="Only you see markups drawn while this is on, until you share them">
              <input type="checkbox" checked={privateDraft} onChange={(e) => setPrivateDraft(e.target.checked)} /> Private
            </label>

            <i className="mk-sep" />
            <button type="button" className="mk-tool" title="Undo (Ctrl+Z)" aria-label="Undo" onClick={() => void step(true)}>↶</button>
            <button type="button" className="mk-tool" title="Redo (Ctrl+Shift+Z)" aria-label="Redo" onClick={() => void step(false)}>↷</button>
          </>}
          {canDraw && tool === 'stamp' && <>
            <i className="mk-sep" />
            <select aria-label="Stamp" title="Which stamp" value={stampIcon} onChange={(e) => pickStamp(e.target.value)}>
              {Object.entries(STAMPS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </>}
          {canDraw && FILLABLE.includes(tool as MarkupKind) && <>
            <i className="mk-sep" />
            <label className="mk-private" title="See-through fill of the colour">
              <input type="checkbox" checked={fill} onChange={(e) => setFill(e.target.checked)} /> Fill
            </label>
          </>}
          {canDraw && tool === 'text' && <>
            <i className="mk-sep" />
            <select aria-label="Text size (points)" title={sk > 1 ? `Text size — shown ×${sk} on this large sheet so it reads like on a letter page` : 'Text size (points)'} value={textSize} onChange={(e) => pickTextSize(Number(e.target.value))}>
              {TEXT_SIZES.map((n) => <option key={n} value={n}>{n} pt{sk > 1 ? ` (×${sk})` : ''}</option>)}
            </select>
          </>}
          {pageScale && <span className="mk-scale" title="This page’s scale">⇔ set</span>}
        </nav>

        <div className={'mk-stage' + (canDraw && tool !== 'select' && tool !== 'pan' ? ' is-drawing' : '')} ref={scroller}
          onWheel={(e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); setZoom(Math.min(8, Math.max(0.1, scale * (e.deltaY < 0 ? 1.1 : 1 / 1.1)))); } }}>
          {search && (
            <div className="mk-search" role="search">
              <input autoFocus value={search.q} placeholder="Search this drawing — room names, notes…" aria-label="Search the drawing"
                onChange={(e) => { const q = e.target.value; setSearch({ ...search, q }); window.clearTimeout(searchTimer.current); searchTimer.current = window.setTimeout(() => void runSearch(q), 250); }}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); stepHit(e.shiftKey ? -1 : 1); } else if (e.key === 'ArrowUp') { e.preventDefault(); stepHit(-1); } else if (e.key === 'Escape') setSearch(null); }} />
              <span className="mk-search-count">{search.busy ? 'Searching…' : search.q.trim() ? (search.hits.length ? `${search.at + 1} of ${search.hits.length}` : 'No matches') : ''}</span>
              <button type="button" className="mk-btn" onClick={() => stepHit(-1)} disabled={!search.hits.length} aria-label="Previous match">↑</button>
              <button type="button" className="mk-btn" onClick={() => stepHit(1)} disabled={!search.hits.length} aria-label="Next match">↓</button>
              <button type="button" className="mk-btn" onClick={() => setSearch(null)} aria-label="Close search">✕</button>
              {search.noText && !search.busy && search.q.trim() && <p className="mk-muted">This PDF has no searchable text (it may be a scan) — only markup notes were searched.</p>}
              {search.hits.length > 1 && (
                <ul className="mk-search-list">
                  {search.hits.slice(0, 50).map((h, i) => (
                    <li key={i} className={i === search.at ? 'is-on' : ''} onClick={() => { setSearch({ ...search, at: i }); goToHit(h); }}><b>{pageName(h.page)}</b> {h.context}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {compare && (
            <div className="mk-compare-bar" role="status">
              <span>{compare.doc ? <>Comparing with Rev. {revLabel(compare.rev)}</> : 'Opening the other revision…'}</span>
              {compare.doc && <>
                <span className="mk-key"><i style={{ background: '#E11D1D' }} /> removed (only in {otherIsOlder ? revLabel(compare.rev) : revLabel(thisRev)})</span>
                <span className="mk-key"><i style={{ background: '#1D4ED8' }} /> added (only in {otherIsOlder ? revLabel(thisRev) : revLabel(compare.rev)})</span>
                <span className="mk-key"><i style={{ background: '#111' }} /> unchanged</span>
                <span className="mk-seg">
                  {(['both', 'older', 'newer'] as CompareShow[]).map((v) => <button key={v} type="button" className={compare.show === v ? 'is-on' : ''} onClick={() => setCompare({ ...compare, show: v })}>{v === 'both' ? 'Both' : v === 'older' ? 'Older only' : 'Newer only'}</button>)}
                </span>
                <span className="mk-nudge" title="Move the other revision to line it up (scans)">
                  Nudge
                  <button type="button" aria-label="Nudge left" onClick={() => setCompare({ ...compare, dx: compare.dx - 1 })}>←</button>
                  <button type="button" aria-label="Nudge right" onClick={() => setCompare({ ...compare, dx: compare.dx + 1 })}>→</button>
                  <button type="button" aria-label="Nudge up" onClick={() => setCompare({ ...compare, dy: compare.dy - 1 })}>↑</button>
                  <button type="button" aria-label="Nudge down" onClick={() => setCompare({ ...compare, dy: compare.dy + 1 })}>↓</button>
                  {(compare.dx || compare.dy) ? <button type="button" onClick={() => setCompare({ ...compare, dx: 0, dy: 0 })}>Reset</button> : null}
                </span>
              </>}
              {compareMissing && compare.doc && <span className="mk-muted">Page {pageNo} isn’t in Rev. {revLabel(compare.rev)} — showing this one alone.</span>}
            </div>
          )}
          {(pageTrail.length > 0 || back) && (
            <div className="mk-back">
              {pageTrail.length > 0 && <button type="button" className="mk-btn is-text" onClick={goBack}>← Back to {pageName(pageTrail[pageTrail.length - 1])}</button>}
              {!pageTrail.length && back && <button type="button" className="mk-btn is-text" onClick={back.go}>← Back to {back.label}</button>}
            </div>
          )}
          {error && <div className="mk-msg">{error}</div>}
          {!doc && !error && <div className="mk-msg">Opening the drawing…</div>}
          <div className="mk-page" style={{ width: size ? size.w * scale : undefined, height: size ? size.h * scale : undefined, display: doc ? 'block' : 'none' }}>
            <canvas ref={canvas} />
            {areaPick && size && (
              <div className="mk-areas" aria-label={areaPick === 'num' ? 'Draw a box around the sheet number' : 'Draw a box around the sheet title'}
                style={{ position: 'absolute', inset: 0, zIndex: 6, cursor: 'crosshair', background: 'rgba(20,32,28,.08)', touchAction: 'none' }}
                onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); setDragBox({ x0: x, y0: y, x1: x, y1: y }); }}
                onPointerMove={(e) => { if (!dragBox) return; const r = e.currentTarget.getBoundingClientRect(); setDragBox({ ...dragBox, x1: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y1: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }); }}
                onPointerUp={() => {
                  if (!dragBox) return;
                  const b = { x0: Math.min(dragBox.x0, dragBox.x1), y0: Math.min(dragBox.y0, dragBox.y1), x1: Math.max(dragBox.x0, dragBox.x1), y1: Math.max(dragBox.y0, dragBox.y1) };
                  setDragBox(null);
                  if (b.x1 - b.x0 < 0.005 || b.y1 - b.y0 < 0.003) return;
                  if (areaPick === 'num') { saveAreas({ ...areas, num: b }); setAreaPick('title'); }
                  else { const next = { ...areas, title: b }; saveAreas(next); setAreaPick(null); toast('Reading every page from those two areas…'); setTimeout(() => void readTitles(true), 0); }
                }}>
                {[areas.num && areaPick === 'title' ? { b: areas.num, c: '#2563EB' } : null, dragBox ? { b: { x0: Math.min(dragBox.x0, dragBox.x1), y0: Math.min(dragBox.y0, dragBox.y1), x1: Math.max(dragBox.x0, dragBox.x1), y1: Math.max(dragBox.y0, dragBox.y1) }, c: '#D97706' } : null].filter(Boolean).map((x, i) => (
                  <div key={i} style={{ position: 'absolute', left: `${x!.b.x0 * 100}%`, top: `${x!.b.y0 * 100}%`, width: `${(x!.b.x1 - x!.b.x0) * 100}%`, height: `${(x!.b.y1 - x!.b.y0) * 100}%`, border: `2px solid ${x!.c}`, background: 'rgba(255,255,255,.15)' }} />
                ))}
                <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 60, display: 'inline-flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', maxWidth: 'calc(100vw - 32px)', padding: '8px 12px', borderRadius: 10, background: 'var(--ink)', color: '#fff', fontSize: 13, fontWeight: 600, boxShadow: '0 8px 24px rgba(0,0,0,.25)' }} onPointerDown={(e) => e.stopPropagation()}>
                  {areaPick === 'num' ? '1 of 2 — drag a box around the sheet number (e.g. A2.01)' : '2 of 2 — drag a box around the sheet title'}
                  {areaPick === 'title' && <button type="button" className="mk-btn" onClick={() => { const next = { ...areas, title: null }; saveAreas(next); setAreaPick(null); setTimeout(() => void readTitles(true), 0); }}>No title — just the number</button>}
                  <button type="button" className="mk-btn" onClick={() => { setAreaPick(null); setDragBox(null); }}>Cancel</button>
                  {areas.num && <button type="button" className="mk-btn" onClick={() => { saveAreas({}); setAreaPick(null); toast('Back to finding the title block by itself'); }}>Forget the areas</button>}
                </div>
              </div>
            )}
            {size && (
              <svg ref={svg} viewBox={`0 0 ${size.w} ${size.h}`} style={{ cursor, touchAction: 'none' }} aria-label="Markup layer"
                onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={() => moveGhost(null)} onDragStart={(e) => e.preventDefault()}
                onDoubleClick={(e) => { if (MULTI_POINT.includes(tool as MarkupKind)) { finishMulti(); return; } if (tool === 'select') { const m = hit(at(e)); if (m?.kind === 'link') follow(m); } }}>
                {onPage.map((m) => <g key={m.id} data-markup={m.id} opacity={m.private ? 0.75 : 1}><MarkupShape m={m} w={size.w} h={size.h} scale={SCALE_KINDS.has(m.kind) ? scale : 1} sheets={sheets} symbol={m.kind === 'symbol' ? symbolMap[m.data.symbolId || ''] : undefined} /></g>)}
                {/* Nov 28 deck (slide 30): each markup's item number beside it, to match the list and its notes. */}
                {showNos && onPage.map((m) => { const b = boundsOf(m); const n = itemNo.get(m.id); if (!n) return null; const r = 9 / scale; const x = Math.max(r, b.x0 * size.w - r * 1.2), y = Math.max(r, b.y0 * size.h - r * 1.2);
                  return <g key={'no-' + m.id} className="mk-no" pointerEvents="none"><circle cx={x} cy={y} r={r} fill="#fff" stroke={m.data.color} strokeWidth={1.5 / scale} /><text x={x} y={y} dy="0.35em" textAnchor="middle" fontSize={(n > 99 ? 7.5 : 9) / scale} fontWeight={700} fill="#1F2937" fontFamily="Helvetica, Arial, sans-serif">{n}</text></g>; })}
                {search?.hits[search.at]?.page === pageNo && (() => { const b = search.hits[search.at].box; return <rect className="mk-hit" x={b.x0 * size.w - 2} y={b.y0 * size.h - 2} width={(b.x1 - b.x0) * size.w + 4} height={(b.y1 - b.y0) * size.h + 4} />; })()}
                <image ref={symbolGhost} className="mk-symbol-ghost" style={{ display: 'none' }} opacity={0.55} pointerEvents="none" preserveAspectRatio="xMidYMid meet" aria-hidden />
                <g ref={selG}>
                  {selBox && <rect x={selBox.x0 * size.w - 4} y={selBox.y0 * size.h - 4} width={(selBox.x1 - selBox.x0) * size.w + 8} height={(selBox.y1 - selBox.y0) * size.h + 8} fill="none" stroke="#2563EB" strokeWidth={1} strokeDasharray="4 3" />}
                  {resizeHandle && <rect className="mk-resize" x={selBox.x1 * size.w - (coarse ? 9 : 4) / scale} y={((selBox.y0 + selBox.y1) / 2) * size.h - (coarse ? 20 : 10) / scale} width={(coarse ? 18 : 8) / scale} height={(coarse ? 40 : 20) / scale} rx={(coarse ? 5 : 2) / scale}><title>Drag to make the text box wider or narrower</title></rect>}
                  {textHandles && <rect className="mk-resize mk-scale-handle" x={selBox.x1 * size.w - (coarse ? 11 : 6) / scale} y={selBox.y1 * size.h - (coarse ? 11 : 6) / scale} width={(coarse ? 22 : 12) / scale} height={(coarse ? 22 : 12) / scale} rx={(coarse ? 4 : 2) / scale} style={{ cursor: 'nwse-resize' }}><title>Drag the corner to make the letters bigger or smaller</title></rect>}
                </g>
              </svg>
            )}
            {/* What's being drawn or moved right now, on its own layer above the sheet's markups. */}
            {size && <svg className="mk-live-svg" viewBox={`0 0 ${size.w} ${size.h}`} aria-hidden="true"><LiveLayer ref={live} /></svg>}
          </div>
        </div>

        {panel && (
          <aside className="mk-side" aria-label="Markups">
            <button type="button" className="mk-btn is-text mk-side-close" onClick={() => setPanel(false)} aria-label="Hide the list">Hide list ›</button>
            <section>
              <h4>Layers</h4>
              {canDraw && (
                <label className="mk-move">Draw on
                  <select aria-label="Draw on layer" title="The layer new markups go on" value={layer} onChange={(e) => pickLayer(e.target.value)}>
                    <option value="">My own layer</option>
                    {[...new Set([...namedLayers, ...(layer ? [layer] : [])])].map((n) => <option key={n} value={n}>{n}</option>)}
                    <option value="__new">+ New layer…</option>
                  </select>
                </label>
              )}
              {!layers.length && <p className="mk-muted">No markups yet{canDraw ? ' — pick a tool and draw.' : '.'}</p>}
              {layers.map((l) => (
                <Fragment key={l.key}>
                <div className="mk-layer">
                  <label>
                    <input type="checkbox" checked={!hidden.has(l.key)} onChange={() => { const n = new Set(hidden); if (n.has(l.key)) n.delete(l.key); else n.add(l.key); setHidden(n); }} />
                    <span>{layerRules[l.key]?.state && <b className={'mk-layer-state is-' + layerRules[l.key]!.state} title={layerRules[l.key]?.stateBy ? `${LAYER_STATE_LABEL[layerRules[l.key]!.state as LayerState]} · ${layerRules[l.key]!.stateBy}` : undefined}
                      style={{ marginRight: 4, fontWeight: 700, color: isPublishedState(layerRules[l.key]!.state) ? '#2F6B3A' : layerRules[l.key]!.state === 'rejected' ? '#8E2E0A' : '#8A4B12', background: layerRules[l.key]!.state === 'modified' ? '#FFF3B0' : undefined }}>({LAYER_STATE_LABEL[layerRules[l.key]!.state as LayerState]})</b>}
                      {l.named ? l.name : <>{l.name} <em>own layer</em></>}</span>
                  </label>
                  {layerRules[l.key]?.state && <LayerStateMenu state={layerRules[l.key]!.state as LayerState} lead={isAdmin} owner={marks.some((m) => layerKey(m) === l.key && m.authorId === me)} onPick={(act) => void layerAction(l.key, act)} />}
                  {layerBadge(layerRules[l.key]) && <span className="mk-layer-badge" title="Who sees this layer">{layerBadge(layerRules[l.key])}</span>}
                  <small>{l.count}</small>
                  {canRename(l) && <button type="button" className="mk-layer-edit" onClick={() => void renameLayer(l)} aria-label={`Rename ${l.name}`} title={l.named ? 'Rename for everyone' : 'Name this layer'}>✎</button>}
                  {canSetAccess(l.key) && <button type="button" className="mk-layer-edit" onClick={() => setAccessFor(accessFor === l.key ? null : l.key)} aria-label={`Who sees ${l.name}`} title="Who sees this layer">👁</button>}
                  {canDraw && <button type="button" className="mk-layer-edit" onClick={() => { setListAll(true); setPicking(new Set(marks.filter((m) => layerKey(m) === l.key && !hidden.has(l.key)).map((m) => m.id))); }} aria-label={`Pick every markup on ${l.name}`} title="Pick every markup on this layer, to make one RFI or task">☑</button>}
                </div>
                {accessFor === l.key && <LayerAccessEditor name={l.name} rule={layerRules[l.key]} onSave={(r) => saveAccess(l.key, r)} onClose={() => setAccessFor(null)} />}
                </Fragment>
              ))}
            </section>

            <DrawingSetSection state={drawingSet.state} fileId={file.id} isLead={isAdmin} canFlag={isAdmin || can('planroom', 'manage') || can('allfiles', 'manage')}
              projectFiles={(projectFiles || []).map((f) => ({ id: f.id, name: f.name }))}
              layers={layers.map((l) => ({ key: l.key, name: l.name, count: l.count, state: layerRules[l.key]?.state || null }))} onChanged={drawingSet.reload} onOpenFile={onOpenFile ? (id) => onOpenFile(id) : undefined} />

            {selected && (
              <section className="mk-selected">
                <h4><span className="mk-itemno">#{itemNoLabel(itemNo.get(selected.id))}</span> {KIND_LABEL[selected.kind]}{markupName(selected) ? ` — ${markupName(selected)}` : ''} · {pageName(selected.page)}</h4>
                <p className="mk-muted">{selected.authorName} · {new Date(selected.createdAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}{selected.private ? ' · private draft' : ''}</p>
                {/* Nov 28 deck (slide 26): the actions sit up top in two menus, like a task's More. */}
                <div className="mk-sel-bar">
                  <MkMenu label="More actions" items={[
                    ...(canDraw && selected.kind !== 'scale' ? [
                      { label: 'Copy', hint: 'Ctrl/⌘+C, then paste on any page', onClick: () => copyMarkup(selected) },
                      { label: 'Duplicate', hint: 'Ctrl/⌘+D', onClick: () => { copyMarkup(selected, true); void pasteMarkup(); } },
                    ] : []),
                    ...(canDraw && !selected.linkType && selected.kind !== 'scale' ? [
                      { label: 'Create RFI', disabled: busy || !projectId, hint: projectId ? undefined : 'Only for files in a project', onClick: () => setAsk({ kind: 'rfi', markups: [selected], value: askValue(selected) }) },
                      { label: 'Create task', disabled: busy, onClick: () => setAsk({ kind: 'task', markups: [selected], value: askValue(selected) }) },
                      { label: 'Create change order', disabled: busy || !projectId, onClick: () => setAsk({ kind: 'co', markups: [selected], value: askValue(selected) }) },
                      { label: 'Add to FOR RECORD', disabled: busy, onClick: () => setAsk({ kind: 'record', topic: 'Observation', markups: [selected], value: askValue(selected) }) },
                    ] : []),
                    ...(() => {
                      const k = layerKey(selected);
                      const st = layerRules[k]?.state as LayerState | undefined;
                      if (st && ['private', 'hold', 'rejected'].includes(st) && (mine(selected) || isAdmin)) return [{ label: 'Request to publish', hint: 'Routes its layer for approval', onClick: () => void layerAction(k, 'routed') }];
                      if (mine(selected) && selected.private) return [{ label: 'Request to publish', hint: 'Shares it with the team', onClick: () => void editMarkup(selected, { private: false }) }];
                      if (mine(selected) && !selected.private) return [{ label: 'Make private', onClick: () => void editMarkup(selected, { private: true }) }];
                      return [];
                    })(),
                    ...(mine(selected) ? [{ label: 'Delete', danger: true, onClick: () => void removeMarkup(selected) }] : []),
                  ]} />
                  {canDraw && <MkMenu label="+ Add" items={[
                    { label: 'Note', onClick: () => setTrailNote('') },
                    { label: 'Photo', disabled: busy, onClick: () => trailPick('photo') },
                    { label: 'File', disabled: busy, onClick: () => trailPick('file') },
                    { label: 'Sketch', disabled: busy, onClick: () => setSketching(true) },
                  ]} />}
                </div>
                {selected.private && <p className="mk-muted" style={{ fontSize: 11 }}>Private until published — only you{isAdmin ? '' : ' and the leads'} see it.</p>}
                {mine(selected) ? (
                  <label className="mk-move">Name <small className="mk-hint">(up to {MARKUP_NAME_MAX} characters)</small>
                    <input key={selected.id + '-name'} defaultValue={selected.data.name || ''} maxLength={MARKUP_NAME_MAX} placeholder={markupName(selected) || 'e.g. Toilet change'} aria-label="Its name"
                      onBlur={(e) => { const v = e.target.value.replace(/\s+/g, ' ').trim().slice(0, MARKUP_NAME_MAX); if (v !== (selected.data.name || '')) { const data: MarkupData = { ...selected.data, name: v }; if (!v) delete data.name; void editMarkup(selected, { data }); } }} />
                  </label>
                ) : null}
                {selected.data.text && <p className="mk-quote">{selected.data.text}</p>}
                {selected.kind === 'pin' && <PinPhotos markup={selected} canAdd={canDraw} busy={busy} onAdd={(f) => void addPhotos(selected, f)} onRemove={mine(selected) ? (id) => void removePhoto(selected, id) : undefined} onOpen={setPhotoView} />}
                {mine(selected) && (
                  <label className="mk-move">Layer
                    <select value={selected.layer || ''} onChange={(e) => void editMarkup(selected, { layer: e.target.value || null })}>
                      <option value="">{selected.authorName}’s own</option>
                      {[...new Set([...namedLayers, ...(layer ? [layer] : [])])].map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </label>
                )}
                {selected.data.label && <p className="mk-quote">{selected.data.label}</p>}
                {(mine(selected) || selected.data.csiCodeId) && (
                  <label className="mk-move">CSI code
                    <CsiSelect value={selected.data.csiCodeId} disabled={!mine(selected)} onChange={(v) => { const data: MarkupData = { ...selected.data, csiCodeId: v }; if (!v) delete data.csiCodeId; void editMarkup(selected, { data }); }} />
                  </label>
                )}
                {mine(selected) ? (
                  <label className="mk-move">Description
                    <textarea key={selected.id} defaultValue={selected.data.note || ''} maxLength={1000} rows={3} placeholder="Longer notes about this markup — kept here, not written on the drawing" aria-label="Description of this markup"
                      onBlur={(e) => { const v = e.target.value.trim(); if (v !== (selected.data.note || '')) { const data: MarkupData = { ...selected.data, note: v }; if (!v) delete data.note; void editMarkup(selected, { data }); } }} />
                  </label>
                ) : selected.data.note ? <p className="mk-quote" style={{ whiteSpace: 'pre-wrap' }}>{selected.data.note}</p> : null}
                {mine(selected) && !['link', 'scale', 'pin'].includes(selected.kind) && (
                  <div className="mk-recolor" role="group" aria-label="Change its colour">
                    {MARKUP_COLORS.map((c) => <button key={c} type="button" className={'mk-swatch' + (selected.data.color.toUpperCase() === c ? ' is-on' : '') + (c === '#FFFFFF' ? ' is-white' : '')} style={{ background: c }} aria-label={`Make it ${c === '#FFFFFF' ? 'white' : c}`}
                      onClick={() => { if (selected.data.color.toUpperCase() !== c) void editMarkup(selected, { data: { ...selected.data, color: c } }); }} />)}
                  </div>
                )}
                {selected.kind === 'link' && selected.data.target && <p><button type="button" className="mk-btn is-text is-dark" onClick={() => follow(selected)}>{selected.data.target.type === 'page' ? `Go to ${pageName(selected.data.target.page)}` : `Open ${selected.data.target.name}${selected.data.target.page ? `, p. ${selected.data.target.page}` : ''}`}</button></p>}
                {(() => { const l = markupLink(selected.linkType, selected.linkId); return l && <p><a href={l.href}>Open the {l.label} made from it →</a></p>; })()}
                {mine(selected) && <div className="mk-actions">
                    {selected.kind === 'text' && <button type="button" className="mk-btn is-text" onClick={() => { const t = window.prompt('Edit the text', selected.data.text || ''); if (t !== null && t.trim()) void editMarkup(selected, { data: { ...selected.data, text: t.trim() } }); }}>Edit text</button>}
                    {selected.kind === 'text' && <span className="mk-size">
                      <button type="button" className="mk-btn" aria-label="Smaller text" title="Smaller" disabled={(selected.data.size || 12) <= TEXT_SIZES[0] * sk} onClick={() => void editMarkup(selected, { data: { ...selected.data, size: nextSize(selected.data.size || 12, -1, sk) } })}>A−</button>
                      <span title="Drag the text's corner for any size">{Math.round((liveSize ?? selected.data.size ?? 12) / sk)} pt{sk > 1 ? ` (×${sk})` : ''}</span>
                      <button type="button" className="mk-btn" aria-label="Larger text" title="Larger" disabled={(selected.data.size || 12) >= TEXT_SIZES[TEXT_SIZES.length - 1] * sk} onClick={() => void editMarkup(selected, { data: { ...selected.data, size: nextSize(selected.data.size || 12, 1, sk) } })}>A+</button>
                      <small className="mk-hint">Drag to move · drag the corner to size</small>
                    </span>}
                    {FILLABLE.includes(selected.kind) && <button type="button" className="mk-btn is-text" onClick={() => { const data: MarkupData = { ...selected.data, fill: !selected.data.fill }; if (!data.fill) delete data.fill; void editMarkup(selected, { data }); }}>{selected.data.fill ? 'Outline only' : 'Fill it'}</button>}
                    {selected.kind === 'text' && !selected.data.boxW && <button type="button" className="mk-btn is-text" title="Wrap the text in a box you can resize" onClick={() => void editMarkup(selected, { data: { ...selected.data, boxW: Math.min(TEXT_BOX_W, 1 - selected.data.points[0][0]) } })}>Wrap in a box</button>}
                    {selected.kind === 'pin' && <button type="button" className="mk-btn is-text" onClick={() => { const t = window.prompt('The pin’s note', selected.data.text || ''); if (t !== null) { const data: MarkupData = { ...selected.data, text: t.trim() }; if (!data.text) delete data.text; void editMarkup(selected, { data }); } }}>{selected.data.text ? 'Edit note' : 'Add note'}</button>}
                </div>}
                <MarkupTrail markup={selected} adding={trailNote} onAdding={setTrailNote} onAddNote={(t) => void addTrail(selected, 'note', t)} onOpen={setPhotoView} onOpenFile={onOpenFile ? (id) => onOpenFile(id) : undefined} />
              </section>
            )}

            <section>
              <h4>
                Markups
                {canDraw && listed.length > 1 && !picking && <button type="button" className="mk-btn is-text mk-pick-btn" title="Pick several markups (or a whole layer) to make one RFI or task" onClick={() => setPicking(new Set())}>Pick several</button>}
                <label className="mk-nos-toggle" title="Show each markup's number on the sheet"><input type="checkbox" checked={showNos} onChange={(e) => setShowNos(e.target.checked)} /> #s</label>
                <span className="mk-seg">
                  <button type="button" className={listAll ? '' : 'is-on'} onClick={() => setListAll(false)}>This page</button>
                  <button type="button" className={listAll ? 'is-on' : ''} onClick={() => setListAll(true)}>All</button>
                </span>
              </h4>
              {!listed.length && <p className="mk-muted">None {listAll ? 'shown' : 'on this page'}.</p>}
              {picking && (
                <div className="mk-pickbar" role="group" aria-label="Picked markups">
                  <span><b>{picking.size}</b> picked</span>
                  <button type="button" className="mk-btn is-text" onClick={() => setPicking(new Set(listed.map((m) => m.id)))}>All {listed.length} shown</button>
                  <button type="button" className="mk-btn is-text" onClick={() => setPicking(null)}>Cancel</button>
                  {picking.size > 0 && (() => {
                    const ms = marks.filter((m) => picking.has(m.id));
                    const brief = markupsBrief(ms, file, '', pageName);
                    return <div className="mk-pickbar-do">
                      <button type="button" className="mk-btn is-text is-dark" disabled={busy || !projectId} title={projectId ? '' : 'Only for files in a project'} onClick={() => setAsk({ kind: 'rfi', markups: ms, value: brief.subject })}>One RFI</button>
                      <button type="button" className="mk-btn is-text is-dark" disabled={busy} onClick={() => setAsk({ kind: 'task', markups: ms, value: brief.subject })}>One task</button>
                      <button type="button" className="mk-btn is-text" disabled={busy || !projectId} onClick={() => setAsk({ kind: 'co', markups: ms, value: brief.subject })}>Change order</button>
                      <button type="button" className="mk-btn is-text" disabled={busy} onClick={() => setAsk({ kind: 'record', topic: 'Observation', markups: ms, value: brief.subject })}>FOR RECORD</button>
                    </div>;
                  })()}
                </div>
              )}
              {/* Nov 28 deck (slide 28): Item # · Type · Name · Plan location · Origin · Status · Page. */}
              {listed.length > 0 && (
                <div className="mk-table" role="table" aria-label="Markups">
                  <div className="mk-tr mk-th" role="row">
                    <span role="columnheader">#</span><span role="columnheader">Type</span><span role="columnheader">Name</span><span role="columnheader">Plan</span><span role="columnheader">Origin</span><span role="columnheader">Status</span><span role="columnheader">Page</span>
                  </div>
                  {listed.map((m) => {
                    const made = markupLink(m.linkType, m.linkId);
                    const st = layerRules[layerKey(m)]?.state as LayerState | undefined;
                    const status = made ? made.label : st ? LAYER_STATE_LABEL[st] : m.private ? 'Private' : 'Shared';
                    const plan = sheetNumberOf(sheet(m.page)) || '—';
                    return (
                      <div key={m.id} role="row" className={'mk-tr' + (m.id === selectedId ? ' is-on' : '') + (picking?.has(m.id) ? ' is-picked' : '')} onClick={() => {
                        if (picking) { const n = new Set(picking); if (n.has(m.id)) n.delete(m.id); else n.add(m.id); setPicking(n); return; }
                        setSelectedId(m.id); setPageNo(m.page); setTool('select');
                      }} title={[m.data.text?.split('\n')[0], m.data.note].filter(Boolean).join(' — ') || undefined}>
                        <span role="cell" className="mk-td-no">{picking ? <input type="checkbox" readOnly checked={picking.has(m.id)} aria-label="Pick" tabIndex={-1} /> : <i style={{ background: m.data.color }} />}{itemNoLabel(itemNo.get(m.id))}</span>
                        <span role="cell">{KIND_LABEL[m.kind]}</span>
                        <span role="cell" className="mk-td-name">{markupName(m) || (m.data.label ? m.data.label : m.kind === 'link' ? linkLabel(m.data.target, sheet) : '—')}{m.data.trail?.length ? <small> · {m.data.trail.length} in trail</small> : null}</span>
                        <span role="cell">{plan}</span>
                        <span role="cell">{m.authorName}</span>
                        <span role="cell">{status}</span>
                        <span role="cell">{m.page}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </aside>
        )}
      </div>

      <input ref={trailInput} type="file" multiple hidden aria-hidden tabIndex={-1} onChange={(e) => { if (selected && e.target.files?.length) void addTrail(selected, trailKind.current, undefined, Array.from(e.target.files)); }} />
      {sketching && selected && <SketchPad onClose={() => setSketching(false)} onSave={(f, caption) => { setSketching(false); void addTrail(selected, 'sketch', caption, [f]); }} />}
      {photoView && (
        <div className="mk-photo-bg" onClick={() => setPhotoView(null)} role="dialog" aria-label={photoView.name}>
          <img src={photoView.url} alt={photoView.name} />
          {photoView.fileId && onOpenFile && canDraw && <button type="button" className="mk-btn is-text is-dark mk-photo-markup" onClick={(e) => { e.stopPropagation(); const id = photoView.fileId!; setPhotoView(null); onOpenFile(id, 1, pageNo); }}>✎ Mark up this photo</button>}
          <button type="button" className="mk-btn" onClick={() => setPhotoView(null)} aria-label="Close the photo">✕</button>
        </div>
      )}

      {multiPill}
      {actionBar}
      {bottomSheet}
      {emailing && (
        <div className="mk-ask-bg" onClick={() => setEmailing(null)}>
          <form className="mk-ask" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); void sendEmail(); }}>
            <h4>Email the markups</h4>
            <p className="mk-muted">A marked-up copy (the layers you’re showing) is saved beside the drawing, and a link to it is emailed.</p>
            <input autoFocus type="text" inputMode="email" aria-label="Email to" placeholder="name@example.com, another@example.com" value={emailing.to} onChange={(e) => setEmailing({ ...emailing, to: e.target.value })} />
            <textarea rows={3} aria-label="Message" placeholder="A note (optional)" value={emailing.note} onChange={(e) => setEmailing({ ...emailing, note: e.target.value })} />
            <div className="mk-ask-row">
              <button type="button" className="mk-btn is-text" onClick={() => setEmailing(null)}>Cancel</button>
              <button type="submit" className="mk-btn is-text is-dark" disabled={busy || !emailing.to.trim()}>{busy ? 'Sending…' : 'Send'}</button>
            </div>
          </form>
        </div>
      )}
      {ask && (
        <div className="mk-ask-bg" onClick={() => setAsk(null)}>
          <form className="mk-ask" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); void answer(); }}>
            <h4>{ask.kind === 'symbols' ? 'Symbols' : ask.kind === 'text' ? 'Add text' : ask.kind === 'pin' ? 'Drop a pin' : ask.kind === 'link' ? 'Link to…' : ask.kind === 'scale' ? 'How long is the line you drew?' : (() => { const what = ask.markups.length > 1 ? `these ${ask.markups.length} markups` : 'this markup'; return ask.kind === 'rfi' ? `Create an RFI from ${what}` : ask.kind === 'co' ? `Create a change order from ${what}` : ask.kind === 'record' ? `Add ${what} to FOR RECORD` : `Create a task from ${what}`; })()}</h4>
            {ask.kind === 'symbols' && (
              <ul className="mk-symbol-list">
                {symbols.map((x) => (
                  <li key={x.id}>
                    <img src={x.image} alt="" />
                    <span>{x.name}</span>
                    <button type="button" className="mk-btn is-text" onClick={async () => { const to = window.prompt('Rename the symbol', x.name); if (!to?.trim()) return; try { const r = await api.fileRoom.renameSymbol(x.id, to.trim()); setSymbols((cur) => cur.map((y) => (y.id === x.id ? r : y))); } catch (e) { toast('⚠ ' + ((e as Error).message || 'Not renamed')); } }}>Rename</button>
                    <button type="button" className="mk-btn is-text is-danger" onClick={async () => { if (!window.confirm(`Delete “${x.name}”? Ones already placed stay as a labelled box.`)) return; try { await api.fileRoom.removeSymbol(x.id); setSymbols((cur) => cur.filter((y) => y.id !== x.id)); } catch (e) { toast('⚠ ' + ((e as Error).message || 'Not deleted')); } }}>Delete</button>
                  </li>
                ))}
              </ul>
            )}
            {ask.kind === 'text' && <textarea autoFocus rows={3} value={ask.value} onChange={(e) => setAsk({ ...ask, value: e.target.value })} placeholder="e.g. Verify beam size with structural" />}
            {ask.kind === 'pin' && <>
              <textarea autoFocus rows={2} value={ask.value} onChange={(e) => setAsk({ ...ask, value: e.target.value })} placeholder="A note (optional) — e.g. Crack at the footing, NE corner" aria-label="Pin note" />
              <p className="mk-muted">Next, add site photos to the pin, or make an RFI or task from it.</p>
            </>}
            {ask.kind === 'scale' && <>
              <p className="mk-muted">Draw over a dimension you know (a dimension string or a scale bar), then type its real length. Every length and area on this page measures from it.</p>
              <div style={{ display: 'flex', gap: 8 }}>
                <input autoFocus value={ask.value} onChange={(e) => setAsk({ ...ask, value: e.target.value })} placeholder={ask.unit === 'ft' ? `12'-6"` : '3.81'} aria-label="Real length" />
                <select value={ask.unit} onChange={(e) => setAsk({ ...ask, unit: e.target.value as 'ft' | 'm' })} aria-label="Unit"><option value="ft">feet / inches</option><option value="m">metres</option></select>
              </div>
            </>}
            {ask.kind === 'link' && <>
              <div className="mk-seg mk-link-to" role="radiogroup" aria-label="Link to">
                <button type="button" role="radio" aria-checked={ask.to === 'page'} className={ask.to === 'page' ? 'is-on' : ''} onClick={() => setAsk({ ...ask, to: 'page' })}>A page of this drawing</button>
                <button type="button" role="radio" aria-checked={ask.to === 'file'} className={ask.to === 'file' ? 'is-on' : ''} onClick={() => setAsk({ ...ask, to: 'file' })}>Another file</button>
              </div>
              {ask.to === 'page' ? (
                <label className="mk-move">Page
                  <select autoFocus value={ask.page} onChange={(e) => setAsk({ ...ask, page: e.target.value })} aria-label="Page to link to">
                    {Array.from({ length: pages || 1 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{sheet(n) ? `${sheet(n)} · p. ${n}` : `Page ${n}`}</option>)}
                  </select>
                </label>
              ) : <>
                <select value={ask.fileId} onChange={(e) => setAsk({ ...ask, fileId: e.target.value, filePage: '' })} aria-label="File to link to">
                  <option value="">{otherFiles.length ? 'Pick a file in this project…' : 'No other files in this project yet'}</option>
                  {otherFiles.map((f) => <option key={f.id} value={f.id}>{(f.folderPath?.length ? f.folderPath.join(' / ') + ' / ' : '') + f.name}</option>)}
                </select>
                {(() => { const f = otherFiles.find((x) => x.id === ask.fileId); return f && isPdfFile(f) ? (
                  <label className="mk-move">Open at page <input type="number" min={1} value={ask.filePage} onChange={(e) => setAsk({ ...ask, filePage: e.target.value })} placeholder="1" aria-label="Page of that file" style={{ width: 90 }} /></label>
                ) : null; })()}
                {projectId && (
                  <label className={'mk-btn is-text mk-photo-add' + (busy ? ' is-busy' : '')}>
                    {busy ? 'Uploading…' : '+ Upload a file (e.g. an inspection card)'}
                    <input type="file" disabled={busy} onChange={(e) => { void uploadTarget(e.target.files); e.target.value = ''; }} hidden />
                  </label>
                )}
              </>}
            </>}
            {(ask.kind === 'rfi' || ask.kind === 'task' || ask.kind === 'co' || ask.kind === 'record') && <>
              {ask.kind === 'record' && (
                <select value={ask.topic} onChange={(e) => setAsk({ ...ask, topic: e.target.value })} aria-label="Kind of record">
                  {FOR_RECORD_TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              )}
              <input autoFocus value={ask.value} onChange={(e) => setAsk({ ...ask, value: e.target.value })} placeholder={{ rfi: 'RFI subject', task: 'Task subject', co: 'Change order title', record: 'What to keep on record' }[ask.kind]} aria-label="Subject" />
              <p className="mk-muted">{{
                rfi: 'A draft RFI is made with this drawing and page linked; finish it in the RFI log.',
                task: 'A Special Actions Log task is made with a link back to this spot on the drawing.',
                co: 'A draft change order is made with a link back to this spot; price it and send it from Change Orders. The project’s financials need setting up first.',
                record: 'A FOR RECORD item is made with a link back to this spot on the drawing.',
              }[ask.kind]}</p>
            </>}
            <div className="mk-ask-row">
              <button type="button" className="mk-btn is-text" onClick={() => setAsk(null)}>{ask.kind === 'symbols' ? 'Done' : 'Cancel'}</button>
              {ask.kind !== 'symbols' && <button type="submit" className="mk-btn is-text is-dark" disabled={busy}>{ask.kind === 'text' ? 'Add' : ask.kind === 'pin' ? 'Drop pin' : ask.kind === 'link' ? 'Make link' : ask.kind === 'scale' ? 'Set scale' : 'Create'}</button>}
            </div>
          </form>
        </div>
      )}
    </div>,
    document.body,
  );
}

/** A pin's photos: thumbnails (loaded signed in), add from the camera or files, open full size. */
function PinPhotos({ markup, canAdd, busy, onAdd, onRemove, onOpen }: {
  markup: Markup; canAdd: boolean; busy: boolean;
  onAdd: (files: FileList | null) => void; onRemove?: (fileId: string) => void; onOpen: (p: { url: string; name: string; fileId?: string }) => void;
}) {
  const photos = markup.data.photos || [];
  const [urls, setUrls] = useState<Record<string, string>>({});
  const ids = photos.map((p) => p.fileId).join(',');
  useEffect(() => {
    let live = true;
    const made: string[] = [];
    for (const p of photos) {
      api.fileRoom.bytes(p.fileId).then((b) => {
        const u = URL.createObjectURL(new Blob([b]));
        made.push(u);
        if (live) setUrls((prev) => ({ ...prev, [p.fileId]: u })); else URL.revokeObjectURL(u);
      }).catch(() => undefined);
    }
    return () => { live = false; made.forEach((u) => URL.revokeObjectURL(u)); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);
  return (
    <div className="mk-photos">
      {photos.length > 0 && (
        <div className="mk-photo-grid">
          {photos.map((p) => (
            <figure key={p.fileId}>
              <button type="button" onClick={() => urls[p.fileId] && onOpen({ url: urls[p.fileId], name: p.name, fileId: p.fileId })} title={p.name} aria-label={`Open ${p.name}`}>
                {urls[p.fileId] ? <img src={urls[p.fileId]} alt={p.name} /> : <span>…</span>}
              </button>
              {onRemove && <button type="button" className="mk-photo-x" onClick={() => onRemove(p.fileId)} aria-label={`Take ${p.name} off the pin`}>✕</button>}
            </figure>
          ))}
        </div>
      )}
      {canAdd && (
        <label className={'mk-btn is-text mk-photo-add' + (busy ? ' is-busy' : '')}>
          {busy ? 'Adding…' : photos.length ? '+ More photos' : '+ Add site photos'}
          <input type="file" accept="image/*" multiple disabled={busy} onChange={(e) => { onAdd(e.target.files); e.target.value = ''; }} hidden />
        </label>
      )}
      {!photos.length && !canAdd && <p className="mk-muted">No photos on this pin.</p>}
    </div>
  );
}

/** A string's width in page points at a font size, measured like the PDF's Helvetica (near enough for wrapping). */
let measureCtx: CanvasRenderingContext2D | null = null;
function textWidth(fs: number) {
  measureCtx ??= document.createElement('canvas').getContext('2d');
  return (s: string) => {
    if (!measureCtx) return s.length * fs * 0.5;
    measureCtx.font = `${fs}px Helvetica, Arial, sans-serif`;
    return measureCtx.measureText(s).width;
  };
}

/** How wide a text markup wraps: its box, or (older text without one) what's left of the page to its right. */
function textWrapW(d: MarkupData, size: { w: number; h: number }) {
  if (d.boxW) return d.boxW * size.w;
  return Math.max(60, (1 - (d.points[0]?.[0] ?? 0)) * size.w - 6);
}

/** How one markup looks, in page points (size = the page as shown, in points). */
function shapeOf(m: { kind: MarkupKind; data: MarkupData }, size: { w: number; h: number }, scale: number, ghost = false, sheets?: Record<string, string>, symbol?: MarkupSymbol) {
  // A markup's note is kept in the side panel and the list, never written on the sheet (Nov 3 sync).
  return bareShape(m, size, scale, ghost, sheets, symbol);
}

function bareShape(m: { kind: MarkupKind; data: MarkupData }, size: { w: number; h: number }, scale: number, ghost = false, sheets?: Record<string, string>, symbol?: MarkupSymbol) {
  const P = (p: Pt): Pt => [p[0] * size.w, p[1] * size.h];
  const pts = m.data.points.map(P);
  const stroke = m.data.color;
  const sw = m.data.width;
  const common = { fill: 'none', stroke, strokeWidth: sw, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, opacity: ghost ? 0.7 : 1 };
  const poly = (list: Pt[]) => list.map((p) => p.join(',')).join(' ');
  const filled = m.data.fill ? { fill: stroke, fillOpacity: 0.25 } : {};
  const tag = (text: string, p: Pt, color = stroke) => {
    const l = labelLayout(text, p, size, scale, textWidth);
    return <text x={l.x} y={l.y} fontSize={l.fs} fill={color} stroke="#fff" strokeWidth={3 / (scale || 1)} paintOrder="stroke" fontFamily="Helvetica, Arial, sans-serif">
      {l.lines.map((line, i) => <tspan key={i} x={l.x} dy={i ? l.fs * 1.2 : 0}>{line}</tspan>)}
    </text>;
  };
  switch (m.kind) {
    case 'symbol': {
      // A library symbol in its box; pointing at it shows its name (Oct 31).
      const [a, b] = [pts[0], pts[1] || pts[0]];
      const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]);
      const name = symbol?.name || m.data.label || 'Symbol';
      return <g className="mk-symbol"><title>{name}</title>{symbol
        ? <image href={symbol.image} x={x} y={y} width={w} height={h} preserveAspectRatio="xMidYMid meet" opacity={ghost ? 0.7 : 1} />
        : <><rect x={x} y={y} width={w} height={h} fill="none" stroke="#6B7280" strokeDasharray="3 2" /><text x={x + 2} y={y + 9} fontSize={8} fill="#4B5563" fontFamily="Helvetica, Arial, sans-serif">{name}</text></>}
        <rect x={x} y={y} width={w} height={h} fill="transparent" /></g>;
    }
    case 'pen': case 'polyline': return <polyline points={poly(pts)} {...common} />;
    case 'measure_path': {
      const n = pts.length - 1;
      const mid: Pt = [(pts[n - 1][0] + pts[n][0]) / 2, (pts[n - 1][1] + pts[n][1]) / 2];
      return <g><polyline points={poly(pts)} {...common} />{pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={2.5} fill={stroke} />)}{m.data.label && tag(m.data.label, mid)}</g>;
    }
    case 'triangle': return <polygon points={poly(trianglePts(m.data.points[0], m.data.points[1] || m.data.points[0]).map(P))} {...common} {...filled} />;
    case 'polygon': return <polygon points={poly(pts)} {...common} {...filled} />;
    case 'highlight': return <polyline points={poly(pts)} {...common} opacity={0.35} strokeLinecap="butt" />;
    case 'line': return <line x1={pts[0][0]} y1={pts[0][1]} x2={pts[1][0]} y2={pts[1][1]} {...common} />;
    case 'arrow': {
      const [l, r] = arrowHead(pts[0], pts[1], Math.max(8, sw * 4));
      return <g {...common}><line x1={pts[0][0]} y1={pts[0][1]} x2={pts[1][0]} y2={pts[1][1]} /><polyline points={poly([l, pts[1], r])} /></g>;
    }
    case 'stamp': {
      // Strokes laid into its box (page-relative), so it scales with the drawing.
      const lines = stampStrokes(m.data.icon || 'check', m.data.points[0], m.data.points[1] || m.data.points[0]);
      return <g {...common} strokeWidth={Math.max(1.5, sw)}>{lines.map((l, i) => <polyline key={i} points={poly(l.map(P))} />)}</g>;
    }
    case 'rect': return <rect x={Math.min(pts[0][0], pts[1][0])} y={Math.min(pts[0][1], pts[1][1])} width={Math.abs(pts[1][0] - pts[0][0])} height={Math.abs(pts[1][1] - pts[0][1])} {...common} {...filled} />;
    case 'ellipse': return <ellipse cx={(pts[0][0] + pts[1][0]) / 2} cy={(pts[0][1] + pts[1][1]) / 2} rx={Math.abs(pts[1][0] - pts[0][0]) / 2} ry={Math.abs(pts[1][1] - pts[0][1]) / 2} {...common} {...filled} />;
    case 'cloud': return <path d={cloudPath(pts[0], pts[1], Math.max(10, Math.min(size.w, size.h) / 60))} {...common} />;
    case 'scale': case 'measure_len': {
      const mid: Pt = [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2];
      const text = m.kind === 'scale' ? (m.data.real ? `Scale: ${m.data.real} ${m.data.unit}` : 'Scale') : m.data.label || '';
      return <g><line x1={pts[0][0]} y1={pts[0][1]} x2={pts[1][0]} y2={pts[1][1]} {...common} strokeDasharray={m.kind === 'scale' ? '6 4' : undefined} />{pts.slice(0, 2).map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={2.5} fill={stroke} />)}{text && tag(text, mid)}</g>;
    }
    case 'measure_area': {
      const c: Pt = [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
      return <g><polygon points={poly(pts)} {...common} fill={stroke} fillOpacity={0.12} />{m.data.label && tag(m.data.label, c)}</g>;
    }
    case 'pin': {
      // A map pin whose tip is the spot; it keeps its size on screen at any zoom.
      const [x, y] = pts[0];
      const k = 1 / scale;
      const n = m.data.photos?.length || 0;
      return <g transform={`translate(${x} ${y}) scale(${k})`}>
        <path d="M0 0 L-7 -12 A9 9 0 1 1 7 -12 Z" fill={stroke} stroke="#fff" strokeWidth={1.5} opacity={ghost ? 0.7 : 1} />
        <circle cx={0} cy={-18} r={3.5} fill="#fff" />
        {n > 0 && <g transform="translate(9 -28)"><circle r={7} fill="#111827" stroke="#fff" strokeWidth={1.2} /><text y={3.5} textAnchor="middle" fontSize={9} fontWeight={700} fill="#fff" fontFamily="Helvetica, Arial, sans-serif">{n}</text></g>}
      </g>;
    }
    case 'link': {
      const [a, b] = pts;
      const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]);
      return <g className="mk-link-shape">
        <rect x={x} y={y} width={Math.abs(b[0] - a[0])} height={Math.abs(b[1] - a[1])} fill={stroke} fillOpacity={0.06} stroke={stroke} strokeWidth={sw} strokeDasharray="5 3" />
        <text x={x} y={y - 4} fontSize={10 / scale} fill={stroke} stroke="#fff" strokeWidth={3 / scale} paintOrder="stroke" fontFamily="Helvetica, Arial, sans-serif" fontWeight={700}>{linkLabel(m.data.target, (n) => sheets?.[String(n)])}</text>
      </g>;
    }
    case 'text': {
      const fs = m.data.size || 12;
      // A sized box wraps its text (Oct 31), the same way the downloaded PDF does.
      const lines = wrapLines(m.data.text || '', textWrapW(m.data, size), textWidth(fs));
      return <text x={pts[0][0]} y={pts[0][1] + fs} fontSize={fs} fill={stroke} fontFamily="Helvetica, Arial, sans-serif" style={{ whiteSpace: 'pre' }}>
        {lines.map((line, i) => <tspan key={i} x={pts[0][0]} dy={i ? fs * 1.2 : 0}>{line}</tspan>)}
      </text>;
    }
  }
  return null;
}

/** One markup on the page; redrawn only when it (or the zoom) changes. */
const MarkupShape = memo(function MarkupShape({ m, w, h, scale, sheets, symbol }: { m: Markup; w: number; h: number; scale: number; sheets?: Record<string, string>; symbol?: MarkupSymbol }) {
  return shapeOf(m, { w, h }, scale, false, sheets, symbol);
});

/** Nov 22 (Edward p5-8): what can be done with a review layer, for its owner or for i-1 / i-2. */
/** A small drop-down of actions (Nov 28 deck: markup actions sit under More, like a task's). */
function MkMenu({ label, items }: { label: string; items: { label: string; hint?: string; danger?: boolean; disabled?: boolean; onClick: () => void }[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', off);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('keydown', esc); };
  }, [open]);
  if (!items.length) return null;
  return (
    <div className="mk-menu" ref={box}>
      <button type="button" className="mk-btn is-text" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{label} ▾</button>
      {open && (
        <div className="mk-menu-list" role="menu">
          {items.map((it) => (
            <button key={it.label} type="button" role="menuitem" disabled={it.disabled} title={it.hint} className={it.danger ? 'is-danger' : undefined} onClick={() => { setOpen(false); it.onClick(); }}>{it.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}

/** A markup's trail (Nov 28 deck, slide 27): dated notes, photos, files and sketches in the order they came in. */
function MarkupTrail({ markup, adding, onAdding, onAddNote, onOpen, onOpenFile }: {
  markup: Markup; adding: string | null; onAdding: (v: string | null) => void; onAddNote: (text: string) => void;
  onOpen: (p: { url: string; name: string; fileId?: string }) => void; onOpenFile?: (fileId: string) => void;
}) {
  const trail = markup.data.trail || [];
  const [urls, setUrls] = useState<Record<string, string>>({});
  const pics = trail.filter((t) => t.fileId && (t.kind === 'photo' || t.kind === 'sketch'));
  const ids = pics.map((p) => p.fileId).join(',');
  useEffect(() => {
    let live = true;
    const made: string[] = [];
    for (const p of pics) {
      api.fileRoom.bytes(p.fileId!).then((b) => {
        const u = URL.createObjectURL(new Blob([b]));
        made.push(u);
        if (live) setUrls((prev) => ({ ...prev, [p.fileId!]: u })); else URL.revokeObjectURL(u);
      }).catch(() => undefined);
    }
    return () => { live = false; made.forEach((u) => URL.revokeObjectURL(u)); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);
  const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  if (!trail.length && adding === null) return null;
  return (
    <div className="mk-trail">
      <h5>Notes &amp; updates</h5>
      <ol>
        {trail.map((t) => (
          <li key={t.id}>
            <small>{when(t.at)}{t.by ? ` · ${t.by}` : ''}{t.kind !== 'note' ? ` · ${t.kind}` : ''}</small>
            {t.text && <p>{t.text}</p>}
            {t.fileId && (t.kind === 'photo' || t.kind === 'sketch') && (
              <button type="button" className="mk-trail-pic" onClick={() => urls[t.fileId!] && onOpen({ url: urls[t.fileId!], name: t.name || t.kind, fileId: t.fileId })} aria-label={`Open ${t.name || t.kind} bigger`}>
                {urls[t.fileId] ? <img src={urls[t.fileId]} alt={t.name || t.kind} /> : <span>…</span>}
              </button>
            )}
            {t.fileId && t.kind === 'file' && (onOpenFile ? <button type="button" className="mk-btn is-text" onClick={() => onOpenFile(t.fileId!)}>📎 {t.name || 'File'}</button> : <span>📎 {t.name || 'File'}</span>)}
          </li>
        ))}
      </ol>
      {adding !== null && (
        <div className="mk-trail-add">
          <textarea autoFocus rows={3} value={adding} onChange={(e) => onAdding(e.target.value)} placeholder="What happened, what was decided — dated and signed for you" aria-label="New note"
            onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && adding.trim()) onAddNote(adding); }} />
          <div><button type="button" className="mk-btn is-text is-dark" disabled={!adding.trim()} onClick={() => onAddNote(adding)}>Add note</button><button type="button" className="mk-btn is-text" onClick={() => onAdding(null)}>Cancel</button></div>
        </div>
      )}
    </div>
  );
}

function LayerStateMenu({ state, lead, owner, onPick }: { state: LayerState; lead: boolean; owner: boolean; onPick: (act: string) => void }) {
  const opts: [string, string][] = [];
  if ((owner || lead) && ['private', 'hold', 'rejected'].includes(state)) opts.push(['routed', lead && !owner ? 'Route for approval (on their behalf)' : 'Request to publish (route)']);
  if (owner && !lead && state === 'routed') opts.push(['private', 'Take back (private)']);
  if (lead) {
    if (state !== 'approved') opts.push(['approved:internal', 'Approve — our team sees it'], ['approved:everyone', 'Approve — everyone on the project']);
    if (state !== 'hold') opts.push(['hold', 'Hold']);
    if (state !== 'rejected') opts.push(['rejected', 'Reject (back to its owner)']);
    if (state !== 'modified') opts.push(['modify', 'Modify as a copy (Modified Approved)']);
    if (state === 'approved' || state === 'modified') opts.push(['private', 'Back to private']);
  }
  if (!opts.length) return null;
  return (
    <select aria-label="Layer state" value="" onChange={(e) => { if (e.target.value) onPick(e.target.value); }} title="Route, approve or reject this layer"
      style={{ maxWidth: 26, padding: 0, border: 0, background: 'transparent', cursor: 'pointer', fontSize: 13 }}>
      <option value="">⋯</option>
      {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}
