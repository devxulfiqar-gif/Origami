import { describe, expect, it } from 'vitest';
import { allocateTotal, cashFlow, progressDates, splitEven } from './cashFlow';

describe('cash flow model (Nov 28 deck)', () => {
  it('splits cents evenly and exactly', () => {
    expect(splitEven(1000, 3)).toEqual([333, 333, 334]);
  });
  it('bills progress on the right dates', () => {
    expect(progressDates('2027-01-01', 21, 'weekly')).toEqual(['2027-01-08', '2027-01-15', '2027-01-22']);
    expect(progressDates('2027-01-20', 30, 'monthly')).toEqual(['2027-01-31', '2027-02-19']);
    expect(progressDates('2027-01-01', 40, 'four')).toEqual(['2027-01-11', '2027-01-21', '2027-01-31', '2027-02-10']);
    expect(progressDates('2027-01-01', 10, 'startEnd')).toEqual(['2027-01-11']);
  });
  it('mobilization from the first lines, line start for materials, the rest by progress; it all adds up', () => {
    const r = cashFlow([
      { id: 'a', label: 'Foundation', amount: 100000, start: '2027-01-01', days: 14 },
      { id: 'b', label: 'Framing', amount: 200000, start: '2027-01-15', days: 14 },
    ], { mobilizationPct: 10, lineStartPct: 20, progress: 'weekly' });
    expect(r.total).toBe(300000);
    expect(r.invoices.reduce((a, i) => a + i.amount, 0)).toBe(300000);
    const first = r.invoices[0];
    expect(first.date).toBe('2027-01-01');
    // 10% of 300,000 mobilization + 20% of Foundation at its start.
    expect(first.amount).toBe(30000 + 20000);
    expect(r.months[r.months.length - 1].cumulative).toBe(300000);
  });
  it('holds retainage and releases it at the end; undated lines span the job', () => {
    const r = cashFlow([
      { id: 'a', label: 'Site', amount: 50000, start: '2027-03-01', days: 10 },
      { id: 'b', label: 'Permits', amount: 10000 },
    ], { progress: 'startEnd', retainagePct: 10 });
    expect(r.assumed).toEqual(['Permits']);
    const last = r.invoices[r.invoices.length - 1];
    expect(last.parts.some((p) => p.kind === 'retainage' && p.amount === 6000)).toBe(true);
    expect(r.invoices.reduce((a, i) => a + i.amount, 0)).toBe(60000);
  });
  it('shares the contract total over the lines by price', () => {
    const m = allocateTotal([{ id: 'a', price: 100 }, { id: 'b', price: 300 }, { id: 'c', price: 0 }], 1000);
    expect([m.get('a'), m.get('b'), m.get('c')]).toEqual([250, 750, undefined]);
  });
});
