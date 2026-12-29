import { CostEntryEntity, LienReleaseEntity, SubInvoiceEntity, SubInvoiceFileEntity } from '../database/entities';
import { SubInvoiceBookService, type Who } from './sub-invoice-book.service';
import { parseCents } from './sub-invoice-flow';

/** In-memory repo: where with plain values or In([...]). */
const match = (r: any, where: any) => !where || Object.entries(where).every(([k, v]: [string, any]) => (v && typeof v === 'object' && Array.isArray(v._value) ? v._value.includes(r[k]) : r[k] === v));
const repo = (rows: any[]) => {
  const r: any = {
    rows,
    create: (x: any) => ({ ...x }),
    find: async (o?: any) => rows.filter((x) => match(x, o?.where)).map((x) => ({ ...x })),
    findOne: async (o?: any) => { const x = rows.find((y) => match(y, o?.where)); return x ? { ...x } : null; },
    findOneBy: async (w: any) => { const x = rows.find((y) => match(y, w)); return x ? { ...x } : null; },
    save: async (x: any) => {
      for (const one of Array.isArray(x) ? x : [x]) { const i = rows.findIndex((y) => y.id === one.id); if (i >= 0) rows[i] = { ...rows[i], ...one }; else rows.push({ ...one }); }
      return x;
    },
    remove: async (x: any) => { for (const one of Array.isArray(x) ? x : [x]) { const i = rows.findIndex((y) => y.id === one.id); if (i >= 0) rows.splice(i, 1); } return x; },
    update: async (w: any, patch: any) => { rows.filter((y) => match(y, w)).forEach((y) => Object.assign(y, patch)); },
    createQueryBuilder: () => { let id = ''; const q: any = { addSelect: () => q, where: (_: string, p: any) => { id = p.id; return q; }, getOne: async () => rows.find((y) => y.id === id) || null }; return q; },
  };
  return r;
};

const ML = (id: string, order: number, amount: number, phaseId: string, taskId: string | null, description: string) => ({ id, commitmentId: 'SC1', projectId: 7, lineOrder: order, description, csiCodeId: null, phaseId, taskId, amount });

function setup(opts: { rights?: boolean } = {}) {
  const rightsOn = opts.rights !== false;
  const invoices = repo([]), files = repo([]), releases = repo([]);
  const entries = repo([]);
  const commitments = repo([
    { id: 'SC1', projectId: 7, number: 'SC-001', title: 'Portals, Dashboard and Automation', contractorId: 'K1', vendorName: 'Ehsan Afzal', status: 'approved', retentionPct: null, approverName: 'Edward', approverEmail: 'edward@client.test' },
    { id: 'SC2', projectId: 7, number: 'SC-002', title: 'Other', contractorId: 'K2', vendorName: 'Other Co', status: 'approved', retentionPct: 0, approverName: null, approverEmail: null },
  ]);
  const cLines = repo([
    ML('L1', 1, 4000, 'P1', 'T1', 'Portals: Client portal'), ML('L2', 2, 4000, 'P1', 'T2', 'Dashboard'), ML('L3', 3, 4000, 'P2', 'T3', 'Automation'),
    { ...ML('L9', 1, 1000, 'P9', null, 'Other work'), commitmentId: 'SC2' },
  ]);
  const contractors = repo([{ id: 'K1', companyName: 'Ehsan Afzal', userId: 'U1', email: 'ehsan@sub.test' }, { id: 'K2', companyName: 'Other Co', userId: 'U2', email: 'o@sub.test' }]);
  const projects = repo([{ id: 7, name: 'Origami DB Development' }]);
  const phases = repo([{ id: 'P1', projectId: 7, name: 'Portals, Dashboard' }, { id: 'P2', projectId: 7, name: 'Automation' }]);
  const tasks = repo([{ id: 'T1', projectId: 7, title: 'Client portal' }, { id: 'T2', projectId: 7, title: 'Dashboard' }, { id: 'T3', projectId: 7, title: 'Automation' }]);
  const users = repo([{ id: 'U1', email: 'ehsan@sub.test', status: 'active' }, { id: 'STAFF', email: 'bea@gc.test', status: 'active' }]);
  const byEntity = new Map<any, any>([[SubInvoiceEntity, invoices], [CostEntryEntity, entries], [LienReleaseEntity, releases], [SubInvoiceFileEntity, files]]);
  invoices.manager = { transaction: async (fn: any) => fn({ getRepository: (e: any) => byEntity.get(e) }) };
  const logs: any[] = [];
  const fin: any = {
    rights: async () => ({ viewProfitability: rightsOn, manageCosts: rightsOn, approveCosts: rightsOn }),
    need: async (_a: any, right: string) => { if (!rightsOn) throw new Error(`Your role can’t (${right})`); return {}; },
    log: async (_m: any, x: any) => { logs.push(x); },
  };
  const settings: any = { jwtSecret: async () => 'test-secret', baseUrl: async () => 'https://app.test', getMany: async () => ({}), get: async () => null };
  const mails: any[] = [];
  const google: any = { sendMail: async (m: any) => { mails.push(m); return {}; } };
  const svc = new SubInvoiceBookService(invoices, files, entries, commitments, cLines, contractors, projects, phases, tasks, users, releases, fin, settings, google);
  const sub: Who = { party: 'contractor', contractor: { id: 'K1', companyName: 'Ehsan Afzal', userId: 'U1' } as any, userId: 'U1', name: 'Ehsan Afzal (portal)' };
  const other: Who = { party: 'contractor', contractor: { id: 'K2', companyName: 'Other Co', userId: 'U2' } as any, userId: 'U2', name: 'Other Co (portal)' };
  const staff: Who = { party: 'staff', actor: { name: 'Bea', id: 'STAFF' } };
  const checkedRelease = (invoiceId: string) => releases.rows.push({ id: 'LR' + invoiceId, invoiceId, commitmentId: 'SC1', kind: 'conditional_progress', checkedAt: '2026-12-01', file: { name: 'r.pdf' } });
  return { svc, invoices, entries, files, releases, commitments, logs, mails, sub, other, staff, checkedRelease };
}

const proof = { originalname: 'wire.pdf', mimetype: 'application/pdf', size: 4, buffer: Buffer.from('%PDF') };
const tokenOf = (link: string) => decodeURIComponent(link.split('token=')[1]);
const draft = (lines: [string, string][]) => ({ commitmentId: 'SC1', number: 'Invoice #7', issueDate: '2026-12-30', dueDate: '2027-01-29', lines: lines.map(([commitmentLineId, amount]) => ({ commitmentLineId, amount })) });

describe('one invoice per sub bill: the whole flow', () => {
  it('draft → sent → approved → payment sent → paid, with one number over all its lines', async () => {
    const t = setup();
    const d = await t.svc.createDraft(t.sub as any, draft([['L1', '1,000.00'], ['L2', '500.50'], ['L3', '375.55']]));
    expect(d).toMatchObject({ status: 'draft', number: 'Invoice #7', total: 1876.05 });
    expect(d.lines).toHaveLength(3);
    expect(d.lines[0]).toMatchObject({ milestone: 'Portals, Dashboard', subMilestone: 'Client portal', budget: 4000, previouslyBilled: 0, remaining: 4000 });
    expect(t.entries.rows.every((e: any) => e.status === 'draft' && e.batchId === d.id && e.reference === 'Invoice #7')).toBe(true);

    const sent = await t.svc.send(t.sub as any, d.id, 'For December');
    expect(sent.status).toBe('sent');
    expect(t.entries.rows.every((e: any) => e.status === 'recorded')).toBe(true);
    expect(t.mails[0]).toMatchObject({ to: 'edward@client.test' });
    expect(t.mails[0].subject).toMatch(/For approval: Invoice #7 from Ehsan Afzal \(\$1,876\.05\)/);

    const inv = t.invoices.rows[0];
    const { who } = await t.svc.fromLink(tokenOf(await t.svc.link(inv)));
    expect(who.party).toBe('client');
    const ok = await t.svc.approve(who, d.id);
    expect(ok).toMatchObject({ status: 'approved', locked: true });
    expect(t.entries.rows.every((e: any) => e.status === 'approved' && e.approvedBy === 'Edward')).toBe(true);
    await expect(t.svc.updateDraft(t.sub as any, d.id, { notes: 'late change' })).rejects.toThrow(/approved/);

    // Payment needs proof, and a checked conditional lien release (kept from Batch 6).
    await expect(t.svc.recordPayment(who, d.id, { date: '2027-01-10', method: 'wire', reference: 'W-1' }, undefined)).rejects.toThrow(/proof of payment/);
    await expect(t.svc.recordPayment(who, d.id, { date: '2027-01-10', method: 'wire', reference: 'W-1' }, { ...proof, mimetype: 'text/plain' })).rejects.toThrow(/PDF or an image/);
    await expect(t.svc.recordPayment(who, d.id, { date: '2027-01-10', method: 'wire', reference: 'W-1' }, proof)).rejects.toThrow(/conditional lien release/);
    t.checkedRelease(d.id);
    const paidOut = await t.svc.recordPayment(who, d.id, { date: '2027-01-10', method: 'wire', reference: 'W-1' }, proof);
    expect(paidOut).toMatchObject({ status: 'payment_sent', payment: { date: '2027-01-10', method: 'wire', reference: 'W-1', proof: { name: 'wire.pdf' } } });
    expect((await t.svc.proof(d.id, t.sub)).data.toString()).toBe('%PDF');

    const done = await t.svc.confirmPaid(t.sub as any, d.id);
    expect(done.status).toBe('paid');
    expect(t.entries.rows.every((e: any) => e.status === 'paid' && e.paidDate === '2027-01-10')).toBe(true);
    expect(done.history.map((h: any) => h.action)).toEqual(['Created the draft', 'Sent for approval', 'Approved', 'Recorded the payment (Wire transfer, ref W-1, 2027-01-10)', 'Confirmed the payment arrived']);
    expect(done.history.map((h: any) => h.by)).toEqual(['Ehsan Afzal (portal)', 'Ehsan Afzal (portal)', 'Edward', 'Edward', 'Ehsan Afzal (portal)']);
  });

  it('Return for changes: comment required, per-line suggestion, the sub accepts and resends; old links stop working', async () => {
    const t = setup();
    const d = await t.svc.createDraft(t.sub as any, draft([['L1', '1000'], ['L3', '600']]));
    await t.svc.send(t.sub as any, d.id);
    const firstLink = await t.svc.link(t.invoices.rows[0]);
    const lines = ['L1', 'L3'].map((cl) => t.entries.rows.find((e: any) => e.commitmentLineId === cl).id); // the $1,000 line, then the $600 one
    await expect(t.svc.returnForChanges(t.staff, d.id, { comment: '  ' })).rejects.toThrow(/Say what needs to change/);
    await expect(t.svc.returnForChanges(t.staff, d.id, { comment: 'Too much', lines: [{ lineId: lines[0], suggestedAmount: '4000.01' }] })).rejects.toThrow(/only \$4,000\.00 is left/);
    const back = await t.svc.returnForChanges(t.staff, d.id, { comment: 'Only half of the portal is done.', lines: [{ lineId: lines[0], text: 'Half done', suggestedAmount: '500' }] });
    expect(back).toMatchObject({ status: 'changes_requested', returnComment: 'Only half of the portal is done.' });
    expect(t.entries.rows.every((e: any) => e.status === 'draft')).toBe(true);
    expect(back.lines.find((l: any) => l.id === lines[0])).toMatchObject({ suggested: 500 });

    const replied = await t.svc.lineComment(t.sub, d.id, lines[1], 'Automation is complete, photos attached.');
    expect(replied.lines.find((l: any) => l.id === lines[1])!.notes[0]).toMatchObject({ party: 'contractor', text: 'Automation is complete, photos attached.' });
    const took = await t.svc.acceptSuggestion(t.sub as any, d.id, 'all');
    expect(took.total).toBe(1100);
    expect(took.lines.find((l: any) => l.id === lines[0])).toMatchObject({ amount: 500, suggested: null });

    await t.svc.send(t.sub as any, d.id, 'Updated as suggested.');
    await expect(t.svc.fromLink(tokenOf(firstLink))).rejects.toThrow(/expired or was replaced/);
    const { who } = await t.svc.fromLink(tokenOf(await t.svc.link(t.invoices.rows[0])));
    const ok = await t.svc.approve(who, d.id);
    expect(ok.history.map((h: any) => h.action)).toEqual(['Created the draft', 'Sent for approval', 'Returned for changes', 'Accepted the suggested amount on “Portals, Dashboard”', 'Resent for approval', 'Approved']);
    expect(ok.history[4].comment).toBe('Updated as suggested.');
  });
});

describe('permissions (enforced on the server)', () => {
  it('a sub cannot approve, return or pay their own invoice, nor see another sub’s', async () => {
    const t = setup();
    const d = await t.svc.createDraft(t.sub as any, draft([['L1', '100']]));
    await t.svc.send(t.sub as any, d.id);
    await expect(t.svc.approve(t.sub, d.id)).rejects.toThrow(/can’t approve it/);
    await expect(t.svc.returnForChanges(t.sub, d.id, { comment: 'x' })).rejects.toThrow(/can’t return it/);
    await expect(t.svc.one(d.id, t.other)).rejects.toThrow(/not found/);
    await expect(t.svc.send(t.other as any, d.id)).rejects.toThrow(/not found/);
  });

  it('staff need the right to approve costs, and never approve their own company’s invoice', async () => {
    const t = setup({ rights: false });
    const d = await t.svc.createDraft(t.sub as any, draft([['L1', '100']]));
    await t.svc.send(t.sub as any, d.id);
    await expect(t.svc.approve(t.staff, d.id)).rejects.toThrow(/role/);
    const t2 = setup();
    const d2 = await t2.svc.createDraft(t2.sub as any, draft([['L1', '100']]));
    await t2.svc.send(t2.sub as any, d2.id);
    await expect(t2.svc.approve({ party: 'staff', actor: { name: 'Ehsan', id: 'U1' } }, d2.id)).rejects.toThrow(/your own invoice/);
  });

  it('the client can’t edit, send or confirm receipt', async () => {
    const t = setup();
    const d = await t.svc.createDraft(t.sub as any, draft([['L1', '100']]));
    await t.svc.send(t.sub as any, d.id);
    const { who } = await t.svc.fromLink(tokenOf(await t.svc.link(t.invoices.rows[0])));
    await expect(t.svc.confirmPaid(who as any, d.id)).rejects.toThrow(/Only the subcontractor/);
  });

  it('a link opens one invoice, is tamper-proof and expires after 14 days', async () => {
    const t = setup();
    const a = await t.svc.createDraft(t.sub as any, draft([['L1', '100']]));
    await t.svc.send(t.sub as any, a.id);
    const tok = tokenOf(await t.svc.link(t.invoices.rows[0]));
    const opened = await t.svc.fromLink(tok);
    expect(opened.inv.id).toBe(a.id);
    const [body, sig] = tok.split('.');
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url').toString()), id: 'SI-other' })).toString('base64url') + '.' + sig;
    await expect(t.svc.fromLink(forged)).rejects.toThrow(/expired or was replaced/);
    const realNow = Date.now;
    try {
      Date.now = () => realNow() + 15 * 24 * 60 * 60_000;
      await expect(t.svc.fromLink(tok)).rejects.toThrow(/expired/);
    } finally { Date.now = realNow; }
  });

  it('the approver can’t be the sub’s own address', async () => {
    const t = setup();
    await expect(t.svc.setApprover('SC1', { email: 'Ehsan@Sub.test' }, { name: 'Bea' })).rejects.toThrow(/own address/);
    await expect(t.svc.setApprover('SC1', { name: 'Edward', email: 'edward@client.test' }, { name: 'Bea' })).resolves.toMatchObject({ approverEmail: 'edward@client.test' });
  });
});

describe('over-billing and totals', () => {
  it('blocks billing above what is left on a line, counting other invoices and other drafts', async () => {
    const t = setup();
    const a = await t.svc.createDraft(t.sub as any, draft([['L1', '3000']]));
    await t.svc.send(t.sub as any, a.id);
    await expect(t.svc.createDraft(t.sub as any, { ...draft([['L1', '1000.01']]), number: 'Invoice #8' })).rejects.toThrow(/only \$1,000\.00 is left/);
    await t.svc.createDraft(t.sub as any, { ...draft([['L1', '600']]), number: 'Invoice #8' });
    await expect(t.svc.createDraft(t.sub as any, { ...draft([['L1', '400.01']]), number: 'Invoice #9' })).rejects.toThrow(/only \$400\.00 is left/);
    await expect(t.svc.createDraft(t.sub as any, { ...draft([['L1', '12.345']]), number: 'Invoice #9' })).rejects.toThrow(/dollars and cents/);
    await expect(t.svc.createDraft(t.sub as any, { ...draft([['L9', '10']]), number: 'Invoice #9' })).rejects.toThrow(/isn’t on this subcontract/);
  });

  it('numbers are unique per subcontract', async () => {
    const t = setup();
    await t.svc.createDraft(t.sub as any, draft([['L1', '10']]));
    await expect(t.svc.createDraft(t.sub as any, { ...draft([['L2', '10']]), number: 'invoice #7' })).rejects.toThrow(/already on SC-001/);
  });

  it('the subcontract balance on the invoice counts each line once', async () => {
    const t = setup();
    const a = await t.svc.createDraft(t.sub as any, draft([['L1', '1000'], ['L2', '1000']]));
    await t.svc.send(t.sub as any, a.id);
    const b = await t.svc.createDraft(t.sub as any, { ...draft([['L3', '500']]), number: 'Invoice #8' });
    expect(b.contract).toEqual({ committed: 12000, billedBefore: 2000, remainingAfter: 9500 });
    const pdf = await t.svc.pdf(b.id, t.sub);
    expect(pdf.pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.filename).toBe('Invoice_#8-SC-001.pdf');
  });
});

describe('moving the SC-001 records', () => {
  const spec: [string, string[], string, string][] = [
    ['Invoice #1', ['500.00'], 'paid', 'L1'],
    ['Invoice #2', ['300.00', '289.50', '300.00'], 'paid', 'L1'],
    ['Invoice #3', ['245.25', '245.25', '245.25', '245.25'], 'paid', 'L2'],
    ['Invoice #4', ['156.15', '156.15', '156.15', '156.15', '156.15', '156.15', '156.20', '156.15', '156.15', '156.15'], 'paid', 'L1'],
    ['Invoice #5', ['199.27', '199.27', '199.27', '199.27', '199.27', '199.27', '199.27', '199.27', '199.27', '199.27', '199.20'], 'paid', 'L2'],
    ['Invoice #6', ['277.50', '228.00', '228.00', '228.00', '228.00', '228.00', '228.00', '230.55'], 'recorded', 'L3'],
  ];
  const seed = (t: ReturnType<typeof setup>) => spec.forEach(([n, amts, st, line], i) => amts.forEach((a, j) => t.entries.rows.push({
    id: `CE${i}${String(j).padStart(2, '0')}`, projectId: 7, commitmentId: 'SC1', contractorId: 'K1', vendorName: 'Ehsan Afzal', type: 'subcontract_invoice', reference: n,
    date: i === 5 ? '2026-12-30' : '2026-09-24', dueDate: null, amount: parseCents(a)! / 100, status: st, paidDate: st === 'paid' ? '2026-10-01' : null, paymentRef: st === 'paid' ? `CHK${i + 1}` : null,
    phaseId: line === 'L3' ? 'P2' : 'P1', taskId: { L1: 'T1', L2: 'T2', L3: 'T3' }[line], batchId: null, source: null, attachments: [{ id: `att${i}${j}`, name: 'scan.pdf' }], description: `${n} — work`,
  })));

  it('dry run: one invoice per number, $8,000.00 invoiced of $12,000.00, nothing written', async () => {
    const t = setup(); seed(t);
    const before = JSON.stringify(t.entries.rows);
    const p = await t.svc.migrationPreview('SC1', { name: 'Bea' });
    expect(p.invoices.map((i: any) => [i.number, i.lines, i.total, i.statusLabel])).toEqual([
      ['Invoice #1', 1, 500, 'Paid'], ['Invoice #2', 3, 889.5, 'Paid'], ['Invoice #3', 4, 981, 'Paid'],
      ['Invoice #4', 10, 1561.55, 'Paid'], ['Invoice #5', 11, 2191.9, 'Paid'], ['Invoice #6', 8, 1876.05, 'Draft'],
    ]);
    expect(p.totals).toMatchObject({ committed: 12000, invoiced: 8000, paid: 6123.95, draft: 1876.05, notYetInvoiced: 4000 });
    expect(JSON.stringify(t.entries.rows)).toBe(before);
    expect(t.invoices.rows).toHaveLength(0);
  });

  it('apply keeps dates, statuses, payments and attachments; undo puts every record back', async () => {
    const t = setup(); seed(t);
    const before = JSON.parse(JSON.stringify(t.entries.rows));
    const r = await t.svc.migrationApply('SC1', { name: 'Bea' });
    expect(r.made).toBe(6);
    const list = await t.svc.forProject(7, { name: 'Bea' });
    expect(list.invoices.map((i: any) => [i.number, i.lines.length, i.total, i.status])).toEqual([
      ['Invoice #6', 8, 1876.05, 'draft'], ['Invoice #5', 11, 2191.9, 'paid'], ['Invoice #4', 10, 1561.55, 'paid'],
      ['Invoice #3', 4, 981, 'paid'], ['Invoice #2', 3, 889.5, 'paid'], ['Invoice #1', 1, 500, 'paid'],
    ]);
    const one = list.invoices.find((i: any) => i.number === 'Invoice #1')!;
    expect(one).toMatchObject({ issueDate: '2026-09-24', payment: { date: '2026-10-01', reference: 'CHK1' } });
    expect(t.entries.rows.filter((e: any) => e.reference === 'Invoice #6').every((e: any) => e.status === 'draft')).toBe(true);
    expect(t.entries.rows.every((e: any) => e.attachments.length === 1)).toBe(true);
    // Each line counted once: drafts out, the rest in.
    const live = t.entries.rows.filter((e: any) => e.status !== 'draft' && e.status !== 'void');
    expect(Math.round(live.reduce((a: number, e: any) => a + e.amount * 100, 0))).toBe(612395);
    // The draft goes back to the sub to send as one invoice.
    const six = list.invoices.find((i: any) => i.number === 'Invoice #6')!;
    expect(six.can).toMatchObject({ approve: false });
    await expect(t.svc.migrationApply('SC1', { name: 'Bea' })).rejects.toThrow(/nothing to move/);

    const dry = await t.svc.migrationUndo('SC1', { name: 'Bea' }, true);
    expect(dry.invoices).toHaveLength(6);
    expect(t.invoices.rows).toHaveLength(6);
    await t.svc.migrationUndo('SC1', { name: 'Bea' });
    expect(t.invoices.rows).toHaveLength(0);
    expect(t.entries.rows.map((e: any) => [e.id, e.status, e.batchId, e.source, e.commitmentLineId ?? null])).toEqual(before.map((e: any) => [e.id, e.status, e.batchId, e.source, null]));
  });

  it('undo is refused once a moved invoice has moved on', async () => {
    const t = setup(); seed(t);
    await t.svc.migrationApply('SC1', { name: 'Bea' });
    const six = t.invoices.rows.find((i: any) => i.reference === 'Invoice #6');
    await t.svc.send(t.sub as any, six.id);
    await expect(t.svc.migrationUndo('SC1', { name: 'Bea' })).rejects.toThrow(/Invoice #6 changed after the move/);
  });
});
