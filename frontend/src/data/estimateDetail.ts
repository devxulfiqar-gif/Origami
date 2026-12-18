/**
 * Detail calculator for an estimate line (Nov 28 deck, slides 36-38). Pure, no
 * imports: frontend/src/data/estimateDetail.ts must stay an exact copy (a test checks).
 * When a line has rows here, their total is its Sub cost.
 *
 * Labor:    quantity × crew size × average pay × time (converted to the pay's unit), plus burden %.
 * Material: the measurement (length, area or volume from L × W × D, or a plugged quantity)
 *           × count × $ per unit.
 * Money here is dollars; totals are rounded to cents.
 */

export const LABOR_UNITS = ['persons', 'team2', 'team3', 'team4', 'team5', 'team10'] as const;
export type LaborUnit = (typeof LABOR_UNITS)[number];
export const LABOR_UNIT_LABEL: Record<LaborUnit, string> = { persons: 'Persons', team2: '2-person teams', team3: '3-person teams', team4: '4-person teams', team5: '5-person teams', team10: '10-person teams' };
const CREW: Record<LaborUnit, number> = { persons: 1, team2: 2, team3: 3, team4: 4, team5: 5, team10: 10 };

export const PAY_UNITS = ['day', 'hr', 'wk'] as const;
export type PayUnit = (typeof PAY_UNITS)[number];
export const PAY_UNIT_LABEL: Record<PayUnit, string> = { day: '$/day', hr: '$/hr', wk: '$/wk' };
export const TIME_UNITS = ['days', 'hrs', 'wks'] as const;
export type TimeUnit = (typeof TIME_UNITS)[number];
export const TIME_UNIT_LABEL: Record<TimeUnit, string> = { days: 'Days', hrs: 'Hours', wks: 'Weeks' };
/** Hours in each: an 8-hour day, a 40-hour (5-day) week. */
const HOURS: Record<string, number> = { day: 8, hr: 1, wk: 40, days: 8, hrs: 1, wks: 40 };

export const MEASURE_TYPES = ['length', 'area', 'volume', 'lump', 'packaged'] as const;
export type MeasureType = (typeof MEASURE_TYPES)[number];
export const MEASURE_LABEL: Record<MeasureType, string> = { length: 'Length', area: 'Area', volume: 'Volume', lump: 'Lump', packaged: 'Packaged' };
/** The units a total is priced in, by measurement type (the first is the default). */
export const MEASURE_UNITS: Record<MeasureType, string[]> = {
  length: ['LF', 'ft', 'yd', 'in'],
  area: ['SF', 'SY'],
  volume: ['CY', 'CF'],
  lump: ['LS'],
  packaged: ['box', 'gal', 'bag', 'roll', 'sheet', 'each'],
};

export interface LaborRow { id: string; label?: string; qty?: number | null; unit?: LaborUnit; pay?: number | null; payUnit?: PayUnit; time?: number | null; timeUnit?: TimeUnit; burdenPct?: number | null }
export interface MaterialRow { id: string; label?: string; type?: MeasureType; unit?: string; l?: number | null; w?: number | null; d?: number | null; measure?: number | null; count?: number | null; price?: number | null }
export interface DetailCalc { labor?: LaborRow[]; material?: MaterialRow[] }

const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const r2 = (x: number) => Math.round(x * 100) / 100;

export function laborRow(row: LaborRow) {
  const crew = CREW[row.unit || 'persons'] ?? 1;
  const payHours = HOURS[row.payUnit || 'day'] ?? 8;
  const timeHours = HOURS[row.timeUnit || 'days'] ?? 8;
  const subtotal = r2(n(row.qty) * crew * n(row.pay) * ((n(row.time) * timeHours) / payHours));
  const burden = r2(subtotal * (n(row.burdenPct) / 100));
  return { subtotal, burden, total: r2(subtotal + burden) };
}

/** Feet in one of a length unit (dimensions are typed in the total's base length). */
const SIDE: Record<string, number> = { LF: 1, ft: 1, yd: 3, in: 1 / 12, SF: 1, SY: 3, CF: 1, CY: 3 };

export function materialRow(row: MaterialRow) {
  const type = row.type || 'lump';
  let measure = n(row.measure);
  if (type === 'length' && row.l != null) measure = n(row.l);
  if (type === 'area' && row.l != null && row.w != null) measure = n(row.l) * n(row.w);
  if (type === 'volume' && row.l != null && row.w != null && row.d != null) measure = n(row.l) * n(row.w) * n(row.d);
  // L / W / D are in feet; an area in square yards or a volume in cubic yards is converted.
  const unit = row.unit || MEASURE_UNITS[type][0];
  const side = SIDE[unit] ?? 1;
  const dims = (type === 'area' && row.l != null && row.w != null) ? 2 : (type === 'volume' && row.l != null && row.w != null && row.d != null) ? 3 : (type === 'length' && row.l != null) ? 1 : 0;
  if (dims) measure = measure / Math.pow(side, dims);
  const count = row.count == null || (row.count as unknown) === '' ? 1 : n(row.count);
  const quantity = Math.round(measure * count * 10000) / 10000;
  return { measure: Math.round(measure * 10000) / 10000, quantity, total: r2(quantity * n(row.price)) };
}

export function detailTotals(c?: DetailCalc | null) {
  const labor = (c?.labor || []).map(laborRow);
  const material = (c?.material || []).map(materialRow);
  const laborTotal = r2(labor.reduce((a, x) => a + x.total, 0));
  const materialTotal = r2(material.reduce((a, x) => a + x.total, 0));
  return { labor, material, laborTotal, materialTotal, total: r2(laborTotal + materialTotal) };
}

export const detailUsed = (c?: DetailCalc | null) => !!(c && ((c.labor && c.labor.length) || (c.material && c.material.length)));

/** As stored: known fields only, numbers as numbers, at most 100 rows of each. */
export function cleanDetailCalc(v: unknown): DetailCalc | null {
  if (!v || typeof v !== 'object') return null;
  const src = v as DetailCalc;
  const num = (x: unknown) => (x === null || x === undefined || x === '' ? null : Number.isFinite(Number(x)) && Math.abs(Number(x)) < 1e9 ? Number(x) : null);
  const str = (x: unknown, max: number) => (typeof x === 'string' ? x.slice(0, max) : undefined);
  const id = (x: unknown, i: number) => (typeof x === 'string' && x ? x.slice(0, 40) : 'r' + i);
  const labor = (Array.isArray(src.labor) ? src.labor : []).slice(0, 100).map((r, i): LaborRow => ({
    id: id(r?.id, i), label: str(r?.label, 200), qty: num(r?.qty), unit: LABOR_UNITS.includes(r?.unit as LaborUnit) ? r.unit : 'persons',
    pay: num(r?.pay), payUnit: PAY_UNITS.includes(r?.payUnit as PayUnit) ? r.payUnit : 'day', time: num(r?.time), timeUnit: TIME_UNITS.includes(r?.timeUnit as TimeUnit) ? r.timeUnit : 'days', burdenPct: num(r?.burdenPct),
  }));
  const material = (Array.isArray(src.material) ? src.material : []).slice(0, 100).map((r, i): MaterialRow => {
    const type = MEASURE_TYPES.includes(r?.type as MeasureType) ? (r.type as MeasureType) : 'lump';
    return { id: id(r?.id, i), label: str(r?.label, 200), type, unit: MEASURE_UNITS[type].includes(String(r?.unit)) ? String(r?.unit) : MEASURE_UNITS[type][0], l: num(r?.l), w: num(r?.w), d: num(r?.d), measure: num(r?.measure), count: num(r?.count), price: num(r?.price) };
  });
  return labor.length || material.length ? { labor, material } : null;
}
