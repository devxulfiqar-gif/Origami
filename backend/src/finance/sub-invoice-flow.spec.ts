import { blockFor, contractTotals, isLiveCost, lineStatusFor, linesBlock, locked, nextStatus, parseCents, planMigration, suggestionBlock, type BudgetLine, type FlowAction, type FlowStatus, type OldCost, type Party } from './sub-invoice-flow';

describe('sub invoice workflow', () => {
  const walk = (steps: [FlowAction, Party][]) => {
    let s: FlowStatus = 'draft';
    for (const [a, p] of steps) {
      const why = blockFor(a, s, p);
      if (why) throw new Error(why);
      s = nextStatus(a, s);
    }
    return s;
  };

  it('runs draft → sent → approved → payment sent → paid', () => {
    expect(walk([['send', 'contractor'], ['approve', 'client'], ['record_payment', 'client'], ['confirm_paid', 'contractor']])).toBe('paid');
  });

  it('goes round "Return for changes" and back as many times as needed', () => {
    expect(walk([['send', 'contractor'], ['return', 'staff'], ['edit', 'contractor'], ['send', 'contractor'], ['return', 'client'], ['send', 'contractor'], ['approve', 'staff']])).toBe('approved');
  });

  it('never lets the contractor approve, return or pay their own invoice', () => {
    for (const a of ['approve', 'return', 'record_payment'] as FlowAction[]) expect(blockFor(a, a === 'record_payment' ? 'approved' : 'sent', 'contractor')).toMatch(/can’t/);
  });

  it('keeps the client and staff from editing, sending or confirming receipt', () => {
    for (const p of ['client', 'staff'] as Party[]) {
      expect(blockFor('edit', 'draft', p)).toMatch(/Only the subcontractor/);
      expect(blockFor('send', 'draft', p)).toMatch(/Only the subcontractor/);
      expect(blockFor('confirm_paid', 'payment_sent', p)).toMatch(/Only the subcontractor/);
    }
  });

  it('refuses steps out of order', () => {
    expect(blockFor('approve', 'draft', 'client')).toMatch(/draft/);
    expect(blockFor('record_payment', 'sent', 'client')).toMatch(/sent for approval/);
    expect(blockFor('confirm_paid', 'approved', 'contractor')).toMatch(/approved/);
    expect(blockFor('edit', 'approved', 'contractor')).toMatch(/approved/);
    expect(blockFor('return', 'approved', 'staff')).toMatch(/approved/);
  });

  it('locks lines from approval, and drafts count in no total', () => {
    expect(['draft', 'sent', 'changes_requested'].map((s) => locked(s as FlowStatus))).toEqual([false, false, false]);
    expect(['approved', 'payment_sent', 'paid'].map((s) => locked(s as FlowStatus))).toEqual([true, true, true]);
    expect(lineStatusFor('changes_requested')).toBe('draft');
    expect(lineStatusFor('sent')).toBe('recorded');
    expect(lineStatusFor('payment_sent')).toBe('approved');
    expect(isLiveCost('draft')).toBe(false);
    expect(isLiveCost('void')).toBe(false);
    expect(isLiveCost('recorded')).toBe(true);
  });
});

describe('exact money', () => {
  it('reads typed amounts without floating point', () => {
    expect(parseCents('1,876.05')).toBe(187605);
    expect(parseCents('$500')).toBe(50000);
    expect(parseCents('277.5')).toBe(27750);
    expect(parseCents(0.1 + 0.2)).toBe(null); // 0.30000000000000004 has more than 2 decimals
    expect(parseCents(277.5)).toBe(27750);
    expect(parseCents('1.005')).toBe(null);
    expect(parseCents('abc')).toBe(null);
    expect(parseCents('')).toBe(null);
  });

  it('adds many lines to the cent', () => {
    const xs = Array.from({ length: 10 }, () => parseCents('0.10')!);
    expect(xs.reduce((a, b) => a + b, 0)).toBe(100);
  });
});

describe('over-billing', () => {
  const b: BudgetLine[] = [
    { id: 'L1', description: 'Automation', amountC: 100000, billedC: 60000, heldC: 10000 },
    { id: 'L2', description: 'Dashboard', amountC: 50000, billedC: 0, heldC: 0 },
  ];
  it('allows up to what is left, line by line', () => {
    expect(linesBlock(b, [{ commitmentLineId: 'L1', amountC: 30000 }, { commitmentLineId: 'L2', amountC: 50000 }])).toBeNull();
  });
  it('blocks a cent over what is left, counting other drafts', () => {
    expect(linesBlock(b, [{ commitmentLineId: 'L1', amountC: 30001 }])).toMatch(/Automation: only \$300\.00 is left/);
  });
  it('adds two lines on the same milestone before checking', () => {
    expect(linesBlock(b, [{ commitmentLineId: 'L2', amountC: 30000 }, { commitmentLineId: 'L2', amountC: 20001 }])).toMatch(/Dashboard/);
  });
  it('refuses zero, negative and unknown lines', () => {
    expect(linesBlock(b, [])).toMatch(/at least one/);
    expect(linesBlock(b, [{ commitmentLineId: 'L2', amountC: 0 }])).toMatch(/above/);
    expect(linesBlock(b, [{ commitmentLineId: 'L2', amountC: -5 }])).toMatch(/above/);
    expect(linesBlock(b, [{ commitmentLineId: 'X', amountC: 5 }])).toMatch(/isn’t on this subcontract/);
  });
  it('keeps a suggested amount within what is left', () => {
    expect(suggestionBlock(b[0], 30000)).toBeNull();
    expect(suggestionBlock(b[0], 30001)).toMatch(/only/);
    expect(suggestionBlock(b[0], 0)).toMatch(/above/);
  });
});

describe('moving the SC-001 records', () => {
  // The real shape: invoice #1..#6, line counts and totals as on the Costs list.
  const spec: [string, string[], string][] = [
    ['Invoice #1', ['500.00'], 'paid'],
    ['Invoice #2', ['300.00', '289.50', '300.00'], 'paid'],
    ['Invoice #3', ['245.25', '245.25', '245.25', '245.25'], 'paid'],
    ['Invoice #4', ['156.15', '156.15', '156.15', '156.15', '156.15', '156.15', '156.20', '156.15', '156.15', '156.15'], 'paid'],
    ['Invoice #5', ['199.27', '199.27', '199.27', '199.27', '199.27', '199.27', '199.27', '199.27', '199.27', '199.27', '199.20'], 'paid'],
    ['Invoice #6', ['277.50', '228.00', '228.00', '228.00', '228.00', '228.00', '228.00', '230.55'], 'recorded'],
  ];
  const costs: OldCost[] = spec.flatMap(([n, amts, st], i) => amts.map((a, j) => ({
    id: `CE${i}${String(j).padStart(2, '0')}`, commitmentId: 'SC1', reference: n, date: i === 5 ? '2026-12-30' : '2026-09-24', amountC: parseCents(a)!, status: st,
    paidDate: st === 'paid' ? '2026-10-01' : null, paymentRef: st === 'paid' ? `CHK${i}` : null,
  })));
  costs.push({ id: 'CEVOID', commitmentId: 'SC1', reference: 'Invoice #6', date: '2026-12-30', amountC: 99900, status: 'void' });

  const plan = planMigration(costs);

  it('makes one invoice per number with the right lines and totals', () => {
    expect(plan.invoices.map((i) => [i.number, i.lineIds.length, i.totalC, i.status])).toEqual([
      ['Invoice #1', 1, 50000, 'paid'],
      ['Invoice #2', 3, 88950, 'paid'],
      ['Invoice #3', 4, 98100, 'paid'],
      ['Invoice #4', 10, 156155, 'paid'],
      ['Invoice #5', 11, 219190, 'paid'],
      ['Invoice #6', 8, 187605, 'draft'],
    ]);
  });

  it('keeps dates and payment details, and leaves void records alone', () => {
    expect(plan.invoices[0]).toMatchObject({ issueDate: '2026-09-24', paidDate: '2026-10-01', paymentRef: 'CHK0' });
    expect(plan.invoices[5]).toMatchObject({ issueDate: '2026-12-30', paidDate: null });
    expect(plan.skipped).toEqual([{ id: 'CEVOID', why: 'void' }]);
  });

  it('adds up to $8,000.00 invoiced of $12,000.00, $4,000.00 not yet invoiced', () => {
    const t = contractTotals(1200000, plan.invoices);
    expect(t).toMatchObject({ invoicedC: 800000, notYetInvoicedC: 400000, draftC: 187605, billedC: 612395, paidC: 612395 });
  });

  it('only Approved when every line was approved or paid', () => {
    const p = planMigration([
      { id: 'a', commitmentId: 'S', reference: 'X', date: '2026-01-01', amountC: 1, status: 'paid' },
      { id: 'b', commitmentId: 'S', reference: 'x', date: '2026-01-02', amountC: 1, status: 'approved' },
    ]);
    expect(p.invoices).toHaveLength(1);
    expect(p.invoices[0].status).toBe('approved');
  });
});
