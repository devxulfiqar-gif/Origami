/**
 * One invoice per sub bill (Dec 29): the rules, pure so they can be tested
 * without a database. Money is integer cents throughout.
 *
 *   Draft -> Sent for approval -> (Changes requested <-> Resent) -> Approved
 *         -> Payment sent -> Paid
 *
 *   - The contractor (the sub, in their portal) writes, edits and sends the draft,
 *     answers a "Return for changes", and confirms the payment arrived.
 *   - The client (the payer, through a link that opens this one invoice) or
 *     staff with the right to approve costs approve it, return it for changes,
 *     and record the payment with proof. Nobody approves their own invoice.
 *   - The invoice's lines are cost records; while it is a draft (or being
 *     changed) they are 'draft' and count in no total. Once it is approved they
 *     are locked.
 */

export const FLOW = ['draft', 'sent', 'changes_requested', 'approved', 'payment_sent', 'paid'] as const;
export type FlowStatus = (typeof FLOW)[number];
export const STATUS_LABEL: Record<FlowStatus, string> = {
  draft: 'Draft',
  sent: 'Sent for approval',
  changes_requested: 'Changes requested',
  approved: 'Approved',
  payment_sent: 'Payment sent',
  paid: 'Paid',
};
export const isFlowStatus = (s: unknown): s is FlowStatus => (FLOW as readonly string[]).includes(String(s));

export type Party = 'contractor' | 'client' | 'staff';

/** How a payment was sent, as people read it. */
export const METHOD_LABEL: Record<string, string> = { check: 'Check', ach: 'ACH transfer', wire: 'Wire transfer', card: 'Card', cash: 'Cash', other: 'Other' };
export type FlowAction = 'edit' | 'send' | 'approve' | 'return' | 'record_payment' | 'confirm_paid';

const RULES: Record<FlowAction, { from: FlowStatus[]; by: Party[]; to?: FlowStatus; verb: string }> = {
  edit: { from: ['draft', 'changes_requested'], by: ['contractor'], verb: 'edit it' },
  send: { from: ['draft', 'changes_requested'], by: ['contractor'], to: 'sent', verb: 'send it for approval' },
  approve: { from: ['sent'], by: ['client', 'staff'], to: 'approved', verb: 'approve it' },
  return: { from: ['sent'], by: ['client', 'staff'], to: 'changes_requested', verb: 'return it for changes' },
  record_payment: { from: ['approved'], by: ['client', 'staff'], to: 'payment_sent', verb: 'record the payment' },
  confirm_paid: { from: ['payment_sent'], by: ['contractor'], to: 'paid', verb: 'confirm the payment arrived' },
};

/** Why this party can't take this step now (null = they can). */
export function blockFor(action: FlowAction, status: FlowStatus, party: Party): string | null {
  const r = RULES[action];
  if (!r.by.includes(party)) {
    return party === 'contractor' ? 'The subcontractor can’t ' + r.verb + ' — that’s for the client.' : 'Only the subcontractor can ' + r.verb + '.';
  }
  if (!r.from.includes(status)) return `It’s ${STATUS_LABEL[status].toLowerCase()} — you can’t ${r.verb} now.`;
  return null;
}
export const nextStatus = (action: FlowAction, status: FlowStatus): FlowStatus => RULES[action].to || status;

/** Lines lock once the invoice is approved. */
export const locked = (status: FlowStatus) => status === 'approved' || status === 'payment_sent' || status === 'paid';

/** What the invoice's cost records read while it is in this state. */
export function lineStatusFor(status: FlowStatus): 'draft' | 'recorded' | 'approved' | 'paid' {
  if (status === 'draft' || status === 'changes_requested') return 'draft';
  if (status === 'sent') return 'recorded';
  if (status === 'paid') return 'paid';
  return 'approved';
}

/** A cost record that counts in totals: not void, not an unsent draft line. */
export const isLiveCost = (status: string | null | undefined) => status !== 'void' && status !== 'draft';

/**
 * Exact money from what was typed: "1,876.05", "$500", 277.5. Strings are read
 * digit by digit, never through floating point; more than 2 decimals is refused.
 * Returns null when it isn't an amount.
 */
export function parseCents(v: unknown): number | null {
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return null;
    v = String(v);
  }
  const s = String(v ?? '').trim().replace(/^\$/, '').replace(/,/g, '');
  const m = /^(-)?(\d+)(?:\.(\d{0,2}))?$/.exec(s);
  if (!m) return null;
  const cents = Number(m[2]) * 100 + Number((m[3] || '').padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) return null;
  return m[1] ? -cents : cents;
}

export const usd = (c: number) => (c < 0 ? '−' : '') + '$' + (Math.abs(c) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** A subcontract line as one invoice sees it: its budget, what other invoices have billed on it, and what other drafts are holding. */
export interface BudgetLine { id: string; description: string; amountC: number; billedC: number; heldC: number }
export interface DraftLine { commitmentLineId: string; amountC: number; description?: string }

/** Budget, previously billed and remaining for each line, for this invoice. */
export const remainingOn = (b: BudgetLine) => Math.max(b.amountC - b.billedC - b.heldC, 0);

/** Why these lines can't be billed (null = they can): each on a line of the subcontract, positive, and never past what's left on it. */
export function linesBlock(budget: BudgetLine[], lines: DraftLine[]): string | null {
  if (!lines.length) return 'Add at least one line.';
  const per = new Map<string, number>();
  for (const l of lines) {
    const b = budget.find((x) => x.id === l.commitmentLineId);
    if (!b) return 'A line isn’t on this subcontract.';
    if (!Number.isSafeInteger(l.amountC) || l.amountC <= 0) return `${b.description}: give an amount above $0.00.`;
    per.set(b.id, (per.get(b.id) || 0) + l.amountC);
  }
  for (const [id, c] of per) {
    const b = budget.find((x) => x.id === id)!;
    if (c > remainingOn(b)) return `${b.description}: only ${usd(remainingOn(b))} is left to bill on it (budget ${usd(b.amountC)}, already billed ${usd(b.billedC + b.heldC)}).`;
  }
  return null;
}

/** A suggested amount from "Return for changes" can't be above what's left either. */
export function suggestionBlock(b: BudgetLine, suggestedC: number): string | null {
  if (!Number.isSafeInteger(suggestedC) || suggestedC <= 0) return `${b.description}: suggest an amount above $0.00.`;
  if (suggestedC > remainingOn(b)) return `${b.description}: only ${usd(remainingOn(b))} is left to bill on it.`;
  return null;
}

// ------------------------------------------------------------------ moving the old records

export interface OldCost {
  id: string; commitmentId: string | null; reference: string | null; date: string; dueDate?: string | null; amountC: number;
  status: string; paidDate?: string | null; paymentRef?: string | null; batchId?: string | null; description?: string | null;
}
export interface PlannedInvoice {
  commitmentId: string; number: string; lineIds: string[]; totalC: number; status: FlowStatus;
  issueDate: string; dueDate: string | null; paidDate: string | null; paymentRef: string | null; lineStatuses: Record<string, string>;
}

/** Natural order: Invoice #2 before Invoice #10. */
export const byNumber = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });

/**
 * Group a subcontract's loose cost records into one invoice per invoice number.
 * Void records stay as they are. All paid -> Paid; all approved or paid ->
 * Approved; anything not yet approved -> Draft (it goes back to the sub to send).
 */
export function planMigration(costs: OldCost[]): { invoices: PlannedInvoice[]; skipped: { id: string; why: string }[] } {
  const groups = new Map<string, OldCost[]>();
  const skipped: { id: string; why: string }[] = [];
  for (const c of costs) {
    if (!c.commitmentId) { skipped.push({ id: c.id, why: 'not on a subcontract' }); continue; }
    if (c.status === 'void') { skipped.push({ id: c.id, why: 'void' }); continue; }
    const n = String(c.reference || '').trim();
    if (!n) { skipped.push({ id: c.id, why: 'no invoice number' }); continue; }
    const key = `${c.commitmentId}|${n.toLowerCase()}`;
    (groups.get(key) || groups.set(key, []).get(key)!).push(c);
  }
  const invoices = [...groups.values()].map((xs) => {
    xs.sort((a, b) => a.id.localeCompare(b.id));
    const st = xs.every((x) => x.status === 'paid') ? 'paid' : xs.every((x) => x.status === 'paid' || x.status === 'approved') ? 'approved' : 'draft';
    const paid = xs.filter((x) => x.paidDate).sort((a, b) => String(b.paidDate).localeCompare(String(a.paidDate)))[0];
    const dates = xs.map((x) => x.date).filter(Boolean).sort();
    const dues = xs.map((x) => x.dueDate).filter(Boolean).sort() as string[];
    return {
      commitmentId: xs[0].commitmentId!, number: String(xs[0].reference).trim(), lineIds: xs.map((x) => x.id), totalC: xs.reduce((a, x) => a + x.amountC, 0),
      status: st as FlowStatus, issueDate: dates[0], dueDate: dues[0] || null, paidDate: st === 'paid' ? paid?.paidDate || null : null, paymentRef: st === 'paid' ? paid?.paymentRef || null : null,
      lineStatuses: Object.fromEntries(xs.map((x) => [x.id, x.status])),
    };
  }).sort((a, b) => a.commitmentId.localeCompare(b.commitmentId) || byNumber(a.number, b.number));
  return { invoices, skipped };
}

/** Billed (sent onward), drafts, and not yet billed on a subcontract, counting each line once. */
export function contractTotals(committedC: number, invoices: { status: FlowStatus; totalC: number }[]) {
  const invoicedC = invoices.reduce((a, i) => a + i.totalC, 0);
  const draftC = invoices.filter((i) => lineStatusFor(i.status) === 'draft').reduce((a, i) => a + i.totalC, 0);
  const paidC = invoices.filter((i) => i.status === 'paid').reduce((a, i) => a + i.totalC, 0);
  return { committedC, invoicedC, draftC, billedC: invoicedC - draftC, paidC, notYetInvoicedC: Math.max(committedC - invoicedC, 0) };
}

// ------------------------------------------------------------------ the trail

export interface HistoryEntry { at: string; by: string; party: Party; action: string; comment?: string | null; amountC?: number | null }
export interface LineNote { at: string; by: string; party: Party; text: string; suggestedC?: number | null }
