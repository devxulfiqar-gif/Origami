import { readFileSync } from 'fs';
import { join } from 'path';
import { cleanDetailCalc, detailTotals, laborRow, materialRow } from './estimate.detail';
import { computeEstimate } from './estimate.calc';

describe('Estimate Detail calculator (Nov 28 deck)', () => {
  it('labor: 10 persons × $45/day × 5 days = $2,250, plus 25% burden', () => {
    expect(laborRow({ id: 'a', qty: 10, unit: 'persons', pay: 45, payUnit: 'day', time: 5, timeUnit: 'days', burdenPct: 25 })).toEqual({ subtotal: 2250, burden: 562.5, total: 2812.5 });
  });
  it('labor converts time to the pay unit and counts crew size', () => {
    expect(laborRow({ id: 'b', qty: 1, unit: 'persons', pay: 30, payUnit: 'hr', time: 5, timeUnit: 'hrs' }).subtotal).toBe(150);
    expect(laborRow({ id: 'c', qty: 2, unit: 'team3', pay: 30, payUnit: 'hr', time: 1, timeUnit: 'days' }).subtotal).toBe(1440);
    expect(laborRow({ id: 'd', qty: 1, unit: 'persons', pay: 1000, payUnit: 'wk', time: 2, timeUnit: 'days' }).subtotal).toBe(400);
  });
  it('material: L × W × D by type, a plugged measurement for lump / packaged, × count × $/unit', () => {
    expect(materialRow({ id: 'm', type: 'packaged', unit: 'box', measure: 1, count: 10, price: 5 }).total).toBe(50);
    expect(materialRow({ id: 'm', type: 'area', unit: 'SF', l: 2, w: 3, count: 2, price: 5 })).toEqual({ measure: 6, quantity: 12, total: 60 });
    expect(materialRow({ id: 'm', type: 'volume', unit: 'CY', l: 27, w: 1, d: 1, price: 100 }).total).toBe(100);
  });
  it('adds up and is the line total; junk is cleaned away', () => {
    const c = cleanDetailCalc({ labor: [{ id: 'a', qty: '10', pay: 45, time: 5, burdenPct: 25, unit: 'robots' }], material: [{ type: 'lump', measure: 2, price: 100 }], extra: 1 });
    expect(c!.labor![0].unit).toBe('persons');
    expect(detailTotals(c).total).toBe(2812.5 + 200);
    expect(cleanDetailCalc({ labor: [], material: [] })).toBeNull();
  });
  it('the browser copy is the same file', () => {
    const a = readFileSync(join(__dirname, 'estimate.detail.ts'), 'utf8');
    const b = readFileSync(join(__dirname, '../../../frontend/src/data/estimateDetail.ts'), 'utf8');
    expect(b).toBe(a);
  });
  it('General Liability as $ per sq ft replaces the rate when both are set', () => {
    const base = { scopes: [{ id: 's' }], lines: [{ id: 'l', scopeId: 's', cost: 1000 }], gr: [] };
    const r = computeEstimate({ ...base, settings: { grPct: 0, profitPct: 0, contingencyPct: 0, glPct: 1, sqft: 2000, glPerSqft: 0.5 } });
    expect(r.totals.gl).toBe(100000);
    const r2 = computeEstimate({ ...base, settings: { grPct: 0, profitPct: 0, contingencyPct: 0, glPct: 1, sqft: 2000 } });
    expect(r2.totals.gl).toBe(1000);
  });
});
