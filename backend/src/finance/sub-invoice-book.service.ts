import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { In, Repository } from 'typeorm';
import {
  CommitmentEntity, CommitmentLineEntity, ContractorEntity, CostEntryEntity, LienReleaseEntity, ProjectEntity, ProjectPhaseEntity, ProjectTaskEntity,
  SubInvoiceEntity, SubInvoiceFileEntity, UserEntity,
} from '../database/entities';
import { readState, signState } from '../auth/crypto.util';
import { GoogleService } from '../google/google.service';
import { SettingsService } from '../settings/settings.service';
import { emailShell, escapeHtml, loadEmailBrand } from '../email/shell';
import { newId, todayISO } from '../manpower/workforce.util';
import type { Actor } from '../manpower/manpower-access.service';
import { FinancialsService } from './financials.service';
import { fromCents, sumCents, toCents } from './money';
import {
  STATUS_LABEL, blockFor, byNumber, isFlowStatus, isLiveCost, lineStatusFor, linesBlock, locked, nextStatus, parseCents, planMigration, remainingOn, suggestionBlock, usd,
  METHOD_LABEL, type BudgetLine, type FlowAction, type FlowStatus, type HistoryEntry, type LineNote, type Party, type PlannedInvoice,
} from './sub-invoice-flow';
import { DEFAULT_RETENTION_PCT, RELEASE_LABEL, invoiceFigures, isReleaseKind, payBlock, unconditionalWaiting, type ReleaseLike } from './sub-invoices';
import { invoicePdf, type InvoiceDoc } from './sub-invoice.pdf';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const now = () => new Date().toISOString();
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
/** The client's link lasts 14 days, and dies sooner if the invoice is sent again. */
export const LINK_DAYS = 14;
const LINK_MS = LINK_DAYS * 24 * 60 * 60_000;
export const PAYMENT_METHODS = ['check', 'ach', 'wire', 'card', 'cash', 'other'] as const;
const PROOF_TYPES = /^(application\/pdf|image\/(png|jpe?g|gif|webp|heic|heif))$/i;
const PROOF_MAX = 10 * 1024 * 1024;

/** Who is asking: the sub in their portal, the client through their link, or staff in the app. */
export type Who =
  | { party: 'contractor'; contractor: ContractorEntity; userId: string; name: string }
  | { party: 'client'; name: string; email: string | null }
  | { party: 'staff'; actor: Actor };

const whoName = (w: Who) => (w.party === 'contractor' ? w.name : w.party === 'client' ? w.name : w.actor.name);

interface LineIn { id?: string; commitmentLineId?: string; description?: string; amount?: unknown }
interface DraftIn { commitmentId?: string; number?: string; issueDate?: string; dueDate?: string; notes?: string; lines?: LineIn[] }

/**
 * One invoice per sub bill (Dec 29). The invoice is the sub_invoices row; its
 * lines are cost records (batchId = the invoice), so every existing total keeps
 * counting each line once. Draft lines count in nothing until it is sent.
 */
/** The release check is the bookkeeper's job; outside the office, say who it's waiting on. */
function blockWording(why: string | null, party: Party): string | null {
  if (!why || party === 'staff') return why;
  return /mark its type/.test(why) ? 'The sub’s lien release is in — Origami still has to check it.' : why;
}

@Injectable()
export class SubInvoiceBookService {
  private readonly log = new Logger('SubInvoices');

  constructor(
    @InjectRepository(SubInvoiceEntity) private readonly invoices: Repository<SubInvoiceEntity>,
    @InjectRepository(SubInvoiceFileEntity) private readonly files: Repository<SubInvoiceFileEntity>,
    @InjectRepository(CostEntryEntity) private readonly entries: Repository<CostEntryEntity>,
    @InjectRepository(CommitmentEntity) private readonly commitments: Repository<CommitmentEntity>,
    @InjectRepository(CommitmentLineEntity) private readonly cLines: Repository<CommitmentLineEntity>,
    @InjectRepository(ContractorEntity) private readonly contractors: Repository<ContractorEntity>,
    @InjectRepository(ProjectEntity) private readonly projects: Repository<ProjectEntity>,
    @InjectRepository(ProjectPhaseEntity) private readonly phases: Repository<ProjectPhaseEntity>,
    @InjectRepository(ProjectTaskEntity) private readonly tasks: Repository<ProjectTaskEntity>,
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    @InjectRepository(LienReleaseEntity) private readonly releases: Repository<LienReleaseEntity>,
    private readonly fin: FinancialsService,
    private readonly settings: SettingsService,
    @Optional() private readonly google?: GoogleService,
  ) {}

  // ------------------------------------------------------------------ reading

  private async load(id: string) {
    const inv = await this.invoices.findOneBy({ id: String(id || '') });
    if (!inv || !isFlowStatus(inv.status)) throw new NotFoundException('Invoice not found.');
    return inv;
  }
  private linesOf(inv: SubInvoiceEntity) {
    return this.entries.find({ where: { batchId: inv.id } }).then((xs) => xs.filter((e) => e.status !== 'void').sort((a, b) => a.id.localeCompare(b.id)));
  }
  /** Is this cost record a line of a one-invoice bill? Then it moves only with its invoice. */
  async invoiceOf(e: CostEntryEntity) {
    if (!e.batchId) return null;
    const inv = await this.invoices.findOneBy({ id: e.batchId });
    return inv && isFlowStatus(inv.status) ? inv : null;
  }

  /** The one-number invoices among these batch ids, for labelling cost records. */
  async headersFor(ids: string[]) {
    const out = new Map<string, { id: string; number: string | null; status: string }>();
    const uniq = [...new Set(ids)];
    for (let i = 0; i < uniq.length; i += 500) {
      for (const inv of await this.invoices.find({ where: { id: In(uniq.slice(i, i + 500)) } })) if (isFlowStatus(inv.status)) out.set(inv.id, { id: inv.id, number: inv.reference, status: inv.status! });
    }
    return out;
  }

  /** Each line of the subcontract for this invoice: budget, billed on other invoices, held by other drafts. */
  private async budget(c: CommitmentEntity, exceptInvoiceId?: string): Promise<(BudgetLine & { line: CommitmentLineEntity })[]> {
    const [ls, es] = await Promise.all([this.cLines.find({ where: { commitmentId: c.id } }), this.entries.find({ where: { commitmentId: c.id } })]);
    const others = es.filter((e) => e.status !== 'void' && (!exceptInvoiceId || e.batchId !== exceptInvoiceId));
    const on = (l: CommitmentLineEntity, e: CostEntryEntity) => (e.commitmentLineId ? e.commitmentLineId === l.id : l.taskId ? e.taskId === l.taskId : l.phaseId ? e.phaseId === l.phaseId : false);
    return ls.sort((a, b) => a.lineOrder - b.lineOrder).map((l) => ({
      id: l.id, description: l.description, amountC: toCents(l.amount), line: l,
      billedC: sumCents(others.filter((e) => isLiveCost(e.status) && on(l, e)).map((e) => toCents(e.amount))),
      heldC: sumCents(others.filter((e) => e.status === 'draft' && on(l, e)).map((e) => toCents(e.amount))),
    }));
  }

  private async names(projectId: number) {
    const [phases, tasks] = await Promise.all([this.phases.find({ where: { projectId } }), this.tasks.find({ where: { projectId } })]);
    return { phase: new Map(phases.map((p) => [p.id, p.name])), task: new Map(tasks.map((t) => [t.id, t.title])) };
  }

  /** Everything one invoice shows, for whoever is looking. */
  async view(inv: SubInvoiceEntity, party: Party) {
    const status = inv.status as FlowStatus;
    const [c, lines, k, project, rs] = await Promise.all([
      this.commitments.findOneBy({ id: inv.commitmentId }), this.linesOf(inv), this.contractors.findOneBy({ id: inv.contractorId }),
      this.projects.findOneBy({ id: inv.projectId }), this.releases.find({ where: { invoiceId: inv.id } }),
    ]);
    if (!c) throw new NotFoundException('Subcontract not found.');
    const budget = await this.budget(c, inv.id);
    const nm = await this.names(inv.projectId);
    const committedC = sumCents(budget.map((b) => b.amountC));
    const totalC = sumCents(lines.map((e) => toCents(e.amount)));
    const fig = invoiceFigures(lines.map((e) => toCents(e.amount)), inv.retentionPct);
    const allLive = await this.entries.find({ where: { commitmentId: c.id } });
    const billedOtherC = sumCents(allLive.filter((e) => isLiveCost(e.status) && e.batchId !== inv.id).map((e) => toCents(e.amount)));
    const notes = inv.lineNotes || {};
    const can = (a: FlowAction) => !blockFor(a, status, party);
    const proof = inv.proofFileId ? await this.files.findOne({ where: { id: inv.proofFileId }, select: { id: true, name: true, mimeType: true, size: true, uploadedAt: true, uploadedBy: true } }) : null;
    const order = (e: CostEntryEntity) => { const i = budget.findIndex((b) => b.id === e.commitmentLineId); return i < 0 ? 999 : i; };
    const lineView = [...lines].sort((a, b) => order(a) - order(b)).map((e) => {
      const b = budget.find((x) => x.id === e.commitmentLineId);
      const thread = notes[e.id] || [];
      const lastSuggestion = [...thread].reverse().find((n) => n.suggestedC != null);
      return {
        id: e.id, commitmentLineId: e.commitmentLineId,
        milestone: (b?.line.phaseId && nm.phase.get(b.line.phaseId)) || b?.description || '',
        subMilestone: (b?.line.taskId && nm.task.get(b.line.taskId)) || '',
        description: e.description, amount: e.amount,
        budget: b ? fromCents(b.amountC) : null, previouslyBilled: b ? fromCents(b.billedC) : null,
        remaining: b ? fromCents(remainingOn(b)) : null,
        suggested: lastSuggestion && lastSuggestion.suggestedC !== toCents(e.amount) ? fromCents(lastSuggestion.suggestedC!) : null,
        notes: thread.map((n) => ({ ...n, suggested: n.suggestedC == null ? null : fromCents(n.suggestedC) })),
      };
    });
    const mine = rs as ReleaseLike[];
    return {
      id: inv.id, number: inv.reference, status, statusLabel: STATUS_LABEL[status], locked: locked(status),
      projectId: inv.projectId, projectName: project?.name || `Project ${inv.projectId}`,
      commitmentId: c.id, commitmentNumber: c.number, commitmentTitle: c.title, approverName: c.approverName, approverEmail: party === 'contractor' ? null : c.approverEmail,
      contractorId: inv.contractorId, vendorName: k?.companyName || c.vendorName,
      issueDate: inv.issueDate, dueDate: inv.dueDate, notes: inv.notes, returnComment: status === 'changes_requested' ? inv.returnComment : null,
      lines: lineView,
      total: fromCents(totalC), retentionPct: fig.pct, retention: fromCents(fig.retentionC), net: fromCents(fig.netC),
      contract: { committed: fromCents(committedC), billedBefore: fromCents(billedOtherC), remainingAfter: fromCents(Math.max(committedC - billedOtherC - totalC, 0)) },
      milestones: budget.map((b) => ({ id: b.id, milestone: (b.line.phaseId && nm.phase.get(b.line.phaseId)) || b.description, subMilestone: (b.line.taskId && nm.task.get(b.line.taskId)) || '', description: b.description, budget: fromCents(b.amountC), previouslyBilled: fromCents(b.billedC + b.heldC), remaining: fromCents(remainingOn(b)) })),
      payment: inv.paymentDate ? { date: inv.paymentDate, method: inv.paymentMethod, reference: inv.paymentRef, proof: proof ? { id: proof.id, name: proof.name, mimeType: proof.mimeType, size: proof.size } : null } : null,
      releases: rs.map((r) => ({ id: r.id, kind: r.kind, label: r.kind && isReleaseKind(r.kind) ? RELEASE_LABEL[r.kind] : 'Type not marked yet', name: r.file?.name, checked: !!r.checkedAt })),
      payBlock: status === 'approved' ? blockWording(payBlock(mine), party) : null,
      waitingUnconditional: unconditionalWaiting(status === 'paid', mine),
      history: inv.history || [],
      migrated: !!inv.migratedFrom,
      linkExpiresAt: inv.linkSentAt && inv.linkNonce ? new Date(Date.parse(inv.linkSentAt) + LINK_MS).toISOString() : null,
      can: { edit: can('edit'), send: can('send'), approve: can('approve'), return: can('return'), recordPayment: can('record_payment'), confirmPaid: can('confirm_paid') },
    };
  }

  /** The project's invoices: number, total, status and due date, each with its lines. Staff only. */
  async forProject(projectId: number, actor: Actor) {
    const r = await this.fin.rights(actor);
    if (!r.viewProfitability && !r.manageCosts && !r.approveCosts) await this.fin.need(actor, 'viewProfitability');
    const rows = (await this.invoices.find({ where: { projectId } })).filter((i) => isFlowStatus(i.status));
    const out = [];
    for (const inv of rows) out.push(await this.view(inv, 'staff'));
    out.sort((a, b) => a.commitmentNumber.localeCompare(b.commitmentNumber) || byNumber(String(b.number), String(a.number)));
    return { invoices: out, canApprove: r.approveCosts, canMigrate: r.approveCosts };
  }

  async one(id: string, who: Who) {
    const inv = await this.load(id);
    await this.assertMayRead(inv, who);
    return this.view(inv, who.party);
  }

  private async assertMayRead(inv: SubInvoiceEntity, who: Who) {
    if (who.party === 'contractor' && inv.contractorId !== who.contractor.id) throw new NotFoundException('Invoice not found.');
    if (who.party === 'staff') {
      const r = await this.fin.rights(who.actor);
      if (!r.viewProfitability && !r.manageCosts && !r.approveCosts) throw new ForbiddenException('Your role can’t see sub invoices.');
    }
  }

  /** The contractor's invoices (portal). */
  async forContractor(contractor: ContractorEntity) {
    const rows = (await this.invoices.find({ where: { contractorId: contractor.id } })).filter((i) => isFlowStatus(i.status));
    const out = [];
    for (const inv of rows) out.push(await this.view(inv, 'contractor'));
    return out.sort((a, b) => String(b.issueDate || '').localeCompare(String(a.issueDate || '')) || byNumber(String(b.number), String(a.number)));
  }

  /** What a new invoice on this subcontract can bill, line by line (portal). */
  async newInvoiceFor(contractor: ContractorEntity, commitmentId: string) {
    const c = await this.contractorCommitment(contractor, commitmentId);
    const budget = await this.budget(c);
    const nm = await this.names(c.projectId);
    return {
      commitmentId: c.id, commitmentNumber: c.number, commitmentTitle: c.title, approverName: c.approverName,
      milestones: budget.map((b) => ({ id: b.id, milestone: (b.line.phaseId && nm.phase.get(b.line.phaseId)) || b.description, subMilestone: (b.line.taskId && nm.task.get(b.line.taskId)) || '', description: b.description, budget: fromCents(b.amountC), previouslyBilled: fromCents(b.billedC + b.heldC), remaining: fromCents(remainingOn(b)) })),
    };
  }

  private async contractorCommitment(contractor: ContractorEntity, commitmentId: string) {
    const c = await this.commitments.findOneBy({ id: String(commitmentId || '') });
    if (!c || c.contractorId !== contractor.id) throw new NotFoundException('Subcontract not found.');
    if (c.status !== 'approved') throw new BadRequestException(`${c.number} is ${c.status} — it can’t take new invoices.`);
    return c;
  }

  // ------------------------------------------------------------------ the contractor writes it

  private async numberTaken(c: CommitmentEntity, number: string, exceptId?: string) {
    const n = number.trim().toLowerCase();
    const invs = (await this.invoices.find({ where: { commitmentId: c.id } })).filter((i) => i.id !== exceptId && isFlowStatus(i.status));
    if (invs.some((i) => String(i.reference || '').trim().toLowerCase() === n)) return true;
    // Older loose records with the same number count too, until they are moved.
    const loose = (await this.entries.find({ where: { commitmentId: c.id } })).filter((e) => e.status !== 'void' && e.batchId !== exceptId && !invs.some((i) => i.id === e.batchId));
    return loose.some((e) => String(e.reference || '').trim().toLowerCase() === n);
  }

  /** Read the lines as typed: exact cents, on lines of this subcontract, within what's left. */
  private async readLines(c: CommitmentEntity, lines: LineIn[] | undefined, exceptInvoiceId?: string) {
    const budget = await this.budget(c, exceptInvoiceId);
    const parsed = (lines || []).map((l) => {
      const amountC = parseCents(l.amount);
      if (amountC == null) throw new BadRequestException(`Give each line’s amount in dollars and cents (e.g. 1,250.00).`);
      return { id: l.id ? String(l.id) : undefined, commitmentLineId: String(l.commitmentLineId || ''), description: String(l.description || '').trim().slice(0, 2000), amountC };
    }).filter((l) => l.commitmentLineId || l.amountC);
    const why = linesBlock(budget, parsed);
    if (why) throw new BadRequestException(why);
    return { parsed, budget };
  }

  async createDraft(who: Extract<Who, { party: 'contractor' }>, dto: DraftIn) {
    const c = await this.contractorCommitment(who.contractor, String(dto.commitmentId || ''));
    const number = String(dto.number || '').trim().slice(0, 120);
    if (!number) throw new BadRequestException('Give the invoice number.');
    if (await this.numberTaken(c, number)) throw new ConflictException(`Invoice ${number} is already on ${c.number}. Use another number.`);
    const issueDate = dto.issueDate || todayISO();
    if (!ISO.test(issueDate)) throw new BadRequestException('Give the issue date.');
    const dueDate = dto.dueDate || addDays(issueDate, 30);
    if (!ISO.test(dueDate) || dueDate < issueDate) throw new BadRequestException('The due date must be on or after the issue date.');
    const { parsed, budget } = await this.readLines(c, dto.lines);
    const inv = this.invoices.create({
      id: newId('SI'), projectId: c.projectId, commitmentId: c.id, contractorId: who.contractor.id, reference: number,
      retentionPct: c.retentionPct ?? DEFAULT_RETENTION_PCT, createdAt: now(), updatedAt: null, status: 'draft',
      issueDate, dueDate, notes: String(dto.notes || '').trim().slice(0, 4000) || null, returnComment: null,
      paymentDate: null, paymentMethod: null, paymentRef: null, proofFileId: null, linkNonce: null, linkSentAt: null, lockedAt: null,
      history: [this.entry(who, 'Created the draft')], lineNotes: {}, migratedFrom: null,
    });
    await this.invoices.save(inv);
    await this.writeLines(inv, c, who.contractor, parsed, budget);
    return this.view(inv, 'contractor');
  }

  async updateDraft(who: Extract<Who, { party: 'contractor' }>, id: string, dto: DraftIn) {
    const inv = await this.load(id);
    await this.assertMayRead(inv, who);
    this.step(inv, 'edit', who);
    const c = (await this.commitments.findOneBy({ id: inv.commitmentId }))!;
    if (dto.number !== undefined) {
      const number = String(dto.number || '').trim().slice(0, 120);
      if (!number) throw new BadRequestException('Give the invoice number.');
      if (await this.numberTaken(c, number, inv.id)) throw new ConflictException(`Invoice ${number} is already on ${c.number}. Use another number.`);
      inv.reference = number;
    }
    if (dto.issueDate !== undefined) { if (!ISO.test(dto.issueDate || '')) throw new BadRequestException('Give the issue date.'); inv.issueDate = dto.issueDate!; }
    if (dto.dueDate !== undefined) { if (!ISO.test(dto.dueDate || '')) throw new BadRequestException('Give the due date.'); inv.dueDate = dto.dueDate!; }
    if (inv.dueDate && inv.issueDate && inv.dueDate < inv.issueDate) throw new BadRequestException('The due date must be on or after the issue date.');
    if (dto.notes !== undefined) inv.notes = String(dto.notes || '').trim().slice(0, 4000) || null;
    if (dto.lines) {
      const { parsed, budget } = await this.readLines(c, dto.lines, inv.id);
      await this.writeLines(inv, c, who.contractor, parsed, budget);
    } else {
      // Keep the lines' invoice number in step.
      const ls = await this.linesOf(inv);
      for (const e of ls) e.reference = inv.reference!;
      await this.entries.save(ls);
    }
    inv.updatedAt = now();
    inv.history = [...(inv.history || []), this.entry(who, 'Edited the draft')];
    await this.invoices.save(inv);
    return this.view(inv, 'contractor');
  }

  /** Replace the draft's lines, keeping the ones (and their comments) still there. */
  private async writeLines(inv: SubInvoiceEntity, c: CommitmentEntity, k: ContractorEntity, parsed: { id?: string; commitmentLineId: string; description: string; amountC: number }[], budget: (BudgetLine & { line: CommitmentLineEntity })[]) {
    const have = await this.linesOf(inv);
    const keep = new Set(parsed.map((p) => p.id).filter(Boolean));
    const gone = have.filter((e) => !keep.has(e.id));
    if (gone.length) await this.entries.remove(gone);
    const rows = parsed.map((p) => {
      const b = budget.find((x) => x.id === p.commitmentLineId)!;
      const e = have.find((x) => x.id === p.id) || this.entries.create({ id: newId('CE'), createdAt: now(), createdBy: `${k.companyName} (portal)`, attachments: [] });
      return Object.assign(e, {
        projectId: c.projectId, date: inv.issueDate, dueDate: inv.dueDate, type: 'subcontract_invoice', contractorId: k.id, vendorName: k.companyName,
        reference: inv.reference, commitmentId: c.id, commitmentLineId: b.id, csiCodeId: b.line.csiCodeId, phaseId: b.line.phaseId, taskId: b.line.taskId,
        description: p.description || b.description, amount: fromCents(p.amountC), status: lineStatusFor(inv.status as FlowStatus),
        source: 'portal', batchId: inv.id, updatedAt: now(),
      } as Partial<CostEntryEntity>);
    });
    await this.entries.save(rows, { chunk: 40 });
    const notes = inv.lineNotes || {};
    for (const g of gone) delete notes[g.id];
    inv.lineNotes = notes;
  }

  /** Take one suggested amount (or all of them) from the latest "Return for changes". */
  async acceptSuggestion(who: Extract<Who, { party: 'contractor' }>, id: string, lineId: string | 'all') {
    const inv = await this.load(id);
    await this.assertMayRead(inv, who);
    this.step(inv, 'edit', who);
    const v = await this.view(inv, 'contractor');
    const pick = v.lines.filter((l) => l.suggested != null && (lineId === 'all' || l.id === lineId));
    if (!pick.length) throw new BadRequestException('There’s no suggested amount to accept.');
    const c = (await this.commitments.findOneBy({ id: inv.commitmentId }))!;
    const lines = v.lines.map((l) => ({ id: l.id, commitmentLineId: l.commitmentLineId!, description: l.description, amount: pick.find((p) => p.id === l.id) ? String(l.suggested) : String(l.amount) }));
    const { parsed, budget } = await this.readLines(c, lines, inv.id);
    await this.writeLines(inv, c, who.contractor, parsed, budget);
    const notes = inv.lineNotes || {};
    for (const p of pick) (notes[p.id] = notes[p.id] || []).push({ at: now(), by: who.name, party: 'contractor', text: `Accepted the suggested amount ${usd(toCents(p.suggested!))}.`, suggestedC: null });
    inv.lineNotes = { ...notes };
    inv.history = [...(inv.history || []), this.entry(who, pick.length > 1 ? `Accepted ${pick.length} suggested amounts` : `Accepted the suggested amount on “${pick[0].milestone || pick[0].description}”`)];
    inv.updatedAt = now();
    await this.invoices.save(inv);
    return this.view(inv, 'contractor');
  }

  /** A comment on one line: the contractor's reply while changing it, or the client's while reviewing. */
  async lineComment(who: Who, id: string, lineId: string, text: string) {
    const inv = await this.load(id);
    await this.assertMayRead(inv, who);
    const t = String(text || '').trim().slice(0, 2000);
    if (!t) throw new BadRequestException('Write the comment.');
    const status = inv.status as FlowStatus;
    const ok = who.party === 'contractor' ? !blockFor('edit', status, 'contractor') : !blockFor('return', status, who.party);
    if (!ok) throw new BadRequestException(`It’s ${STATUS_LABEL[status].toLowerCase()} — comments on lines are closed.`);
    const ls = await this.linesOf(inv);
    if (!ls.some((e) => e.id === lineId)) throw new NotFoundException('Line not found.');
    const notes = inv.lineNotes || {};
    (notes[lineId] = notes[lineId] || []).push({ at: now(), by: whoName(who), party: who.party, text: t, suggestedC: null });
    inv.lineNotes = { ...notes };
    inv.updatedAt = now();
    await this.invoices.save(inv);
    return this.view(inv, who.party);
  }

  async remove(who: Extract<Who, { party: 'contractor' }>, id: string) {
    const inv = await this.load(id);
    await this.assertMayRead(inv, who);
    if (inv.status !== 'draft' || inv.linkSentAt || inv.migratedFrom) throw new BadRequestException('Only a draft that was never sent can be deleted.');
    await this.entries.remove(await this.linesOf(inv));
    await this.invoices.remove(inv);
    return { ok: true };
  }

  /** Send (or resend) it for approval: lines count as billed, the client gets a fresh link and older links stop working. */
  async send(who: Extract<Who, { party: 'contractor' }>, id: string, comment?: string) {
    const inv = await this.load(id);
    await this.assertMayRead(inv, who);
    const before = inv.status as FlowStatus;
    this.step(inv, 'send', who);
    const c = (await this.commitments.findOneBy({ id: inv.commitmentId }))!;
    if (c.status !== 'approved') throw new BadRequestException(`${c.number} is ${c.status} — it can’t take invoices.`);
    const ls = await this.linesOf(inv);
    // The budget may have moved since the draft was written.
    await this.readLines(c, ls.map((e) => ({ id: e.id, commitmentLineId: e.commitmentLineId || '', description: e.description, amount: String(e.amount) })), inv.id);
    inv.status = 'sent';
    inv.linkNonce = randomBytes(12).toString('hex');
    inv.linkSentAt = now();
    inv.returnComment = null;
    const note = String(comment || '').trim().slice(0, 2000) || null;
    inv.history = [...(inv.history || []), this.entry(who, before === 'changes_requested' ? 'Resent for approval' : 'Sent for approval', note, sumCents(ls.map((e) => toCents(e.amount))))];
    await this.saveWithLines(inv, ls);
    await this.fin.log(null, { projectId: inv.projectId, entityType: 'cost', entityId: inv.id, action: 'sub_invoice_sent', changes: { status: { from: before, to: 'sent' } }, reason: note || undefined }, { name: who.name, id: who.userId });
    const link = await this.link(inv);
    void this.mailClient(inv, c, link, before === 'changes_requested', note);
    return { ...(await this.view(inv, 'contractor')), clientLink: c.approverEmail ? null : link };
  }

  async confirmPaid(who: Extract<Who, { party: 'contractor' }>, id: string) {
    const inv = await this.load(id);
    await this.assertMayRead(inv, who);
    this.step(inv, 'confirm_paid', who);
    const ls = await this.linesOf(inv);
    inv.status = 'paid';
    inv.history = [...(inv.history || []), this.entry(who, 'Confirmed the payment arrived')];
    for (const e of ls) Object.assign(e, { paidDate: inv.paymentDate, paymentRef: [inv.paymentMethod, inv.paymentRef].filter(Boolean).join(' ').slice(0, 250) || null });
    await this.saveWithLines(inv, ls);
    await this.fin.log(null, { projectId: inv.projectId, entityType: 'cost', entityId: inv.id, action: 'sub_invoice_paid', changes: { status: { from: 'payment_sent', to: 'paid' } } }, { name: who.name, id: who.userId });
    return this.view(inv, 'contractor');
  }

  // ------------------------------------------------------------------ the client (or staff) decides

  /** Staff act as the client only with the right to approve costs, and never on their own company's invoice. */
  private async assertStaffMay(who: Who, inv: SubInvoiceEntity) {
    if (who.party !== 'staff') return;
    await this.fin.need(who.actor, 'approveCosts');
    const k = await this.contractors.findOneBy({ id: inv.contractorId });
    if (k?.userId && who.actor.id && k.userId === who.actor.id) throw new ForbiddenException('You can’t approve your own invoice.');
  }

  async approve(who: Who, id: string, comment?: string) {
    const inv = await this.load(id);
    await this.assertMayRead(inv, who);
    await this.assertStaffMay(who, inv);
    this.step(inv, 'approve', who);
    const ls = await this.linesOf(inv);
    const at = now();
    inv.status = 'approved';
    inv.lockedAt = at;
    const note = String(comment || '').trim().slice(0, 2000) || null;
    inv.history = [...(inv.history || []), this.entry(who, 'Approved', note, sumCents(ls.map((e) => toCents(e.amount))))];
    for (const e of ls) Object.assign(e, { approvedAt: at, approvedBy: whoName(who) });
    await this.saveWithLines(inv, ls);
    await this.logAs(who, inv, 'sub_invoice_approved', 'sent', 'approved', note);
    void this.mailContractor(inv, 'approved', note);
    return this.view(inv, who.party);
  }

  /** Return for changes: a general comment (required), and per line an optional comment and suggested amount. */
  async returnForChanges(who: Who, id: string, dto: { comment?: string; lines?: { lineId?: string; text?: string; suggestedAmount?: unknown }[] }) {
    const inv = await this.load(id);
    await this.assertMayRead(inv, who);
    await this.assertStaffMay(who, inv);
    this.step(inv, 'return', who);
    const comment = String(dto.comment || '').trim().slice(0, 4000);
    if (!comment) throw new BadRequestException('Say what needs to change — the subcontractor sees this comment.');
    const ls = await this.linesOf(inv);
    const c = (await this.commitments.findOneBy({ id: inv.commitmentId }))!;
    const budget = await this.budget(c, inv.id);
    const notes = inv.lineNotes || {};
    const at = now();
    for (const l of dto.lines || []) {
      const e = ls.find((x) => x.id === l.lineId);
      if (!e) throw new BadRequestException('A comment is on a line that isn’t on this invoice.');
      const text = String(l.text || '').trim().slice(0, 2000);
      const hasSuggestion = l.suggestedAmount != null && String(l.suggestedAmount).trim() !== '';
      let suggestedC: number | null = null;
      if (hasSuggestion) {
        suggestedC = parseCents(l.suggestedAmount);
        const b = budget.find((x) => x.id === e.commitmentLineId);
        if (suggestedC == null) throw new BadRequestException('Give suggested amounts in dollars and cents.');
        if (b) { const why = suggestionBlock(b, suggestedC); if (why) throw new BadRequestException(why); }
      }
      if (!text && suggestedC == null) continue;
      (notes[e.id] = notes[e.id] || []).push({ at, by: whoName(who), party: who.party, text: text || `Suggested ${usd(suggestedC!)}.`, suggestedC });
    }
    inv.lineNotes = { ...notes };
    inv.status = 'changes_requested';
    inv.returnComment = comment;
    inv.history = [...(inv.history || []), this.entry(who, 'Returned for changes', comment)];
    await this.saveWithLines(inv, ls);
    await this.logAs(who, inv, 'sub_invoice_returned', 'sent', 'changes_requested', comment);
    void this.mailContractor(inv, 'changes_requested', comment);
    return this.view(inv, who.party);
  }

  /** Record the payment: date, method, reference and proof (PDF or image), only with a checked conditional lien release. */
  async recordPayment(who: Who, id: string, dto: { date?: string; method?: string; reference?: string }, file: { originalname: string; mimetype: string; size: number; buffer: Buffer } | undefined) {
    const inv = await this.load(id);
    await this.assertMayRead(inv, who);
    await this.assertStaffMay(who, inv);
    this.step(inv, 'record_payment', who);
    const date = String(dto.date || '').trim();
    if (!ISO.test(date)) throw new BadRequestException('Give the payment date.');
    const method = String(dto.method || '').trim().toLowerCase();
    if (!(PAYMENT_METHODS as readonly string[]).includes(method)) throw new BadRequestException('Pick how it was paid.');
    const reference = String(dto.reference || '').trim().slice(0, 200);
    if (!reference) throw new BadRequestException('Give the payment reference (check number or transfer reference).');
    if (!file?.buffer?.length) throw new BadRequestException('Attach the proof of payment (PDF or image).');
    if (!PROOF_TYPES.test(file.mimetype || '')) throw new BadRequestException('Proof of payment must be a PDF or an image.');
    if (file.size > PROOF_MAX) throw new BadRequestException('Proof of payment must be under 10 MB.');
    const rs = await this.releases.find({ where: { invoiceId: inv.id } });
    const why = blockWording(payBlock(rs as ReleaseLike[]), who.party);
    if (why) throw new BadRequestException(`It can’t be paid yet: ${why}`);
    const f = await this.files.save(this.files.create({ id: newId('SF'), invoiceId: inv.id, kind: 'proof_of_payment', name: String(file.originalname || 'proof').slice(0, 250), mimeType: file.mimetype, size: file.size, data: file.buffer, uploadedBy: whoName(who), uploadedAt: now() }));
    Object.assign(inv, { status: 'payment_sent', paymentDate: date, paymentMethod: method, paymentRef: reference, proofFileId: f.id });
    inv.history = [...(inv.history || []), this.entry(who, `Recorded the payment (${METHOD_LABEL[method] || method}, ref ${reference}, ${date})`)];
    await this.saveWithLines(inv, await this.linesOf(inv));
    await this.logAs(who, inv, 'sub_invoice_payment_sent', 'approved', 'payment_sent', reference);
    void this.mailContractor(inv, 'payment_sent', null);
    return this.view(inv, who.party);
  }

  async proof(id: string, who: Who) {
    const inv = await this.load(id);
    await this.assertMayRead(inv, who);
    if (!inv.proofFileId) throw new NotFoundException('No proof of payment yet.');
    const f = await this.files.createQueryBuilder('f').addSelect('f.data').where('f.id = :id', { id: inv.proofFileId }).getOne();
    if (!f) throw new NotFoundException('No proof of payment yet.');
    return f;
  }

  async pdf(id: string, who: Who) {
    const inv = await this.load(id);
    await this.assertMayRead(inv, who);
    const v = await this.view(inv, who.party === 'contractor' ? 'contractor' : 'staff');
    const brand = await loadEmailBrand(this.settings);
    const c = (await this.commitments.findOneBy({ id: inv.commitmentId }))!;
    const toC = (x: number | null | undefined) => toCents(x ?? 0);
    const doc: InvoiceDoc = {
      company: brand.companyName, number: String(v.number), statusLabel: v.statusLabel, project: v.projectName, subcontract: `${v.commitmentNumber} — ${v.commitmentTitle}`,
      vendor: v.vendorName, billTo: c.approverName || null, issueDate: v.issueDate, dueDate: v.dueDate, notes: v.notes,
      lines: v.lines.map((l) => ({ milestone: l.milestone, subMilestone: l.subMilestone, description: l.description, budgetC: toC(l.budget), previousC: toC(l.previouslyBilled), amountC: toC(Number(l.amount)) })),
      totalC: toC(v.total), retentionPct: v.retentionPct, retentionC: toC(v.retention), netC: toC(v.net),
      contract: { committedC: toC(v.contract.committed), billedToDateC: toC(v.contract.billedBefore) + toC(v.total), remainingC: toC(v.contract.remainingAfter) },
      payment: v.payment ? { date: v.payment.date, method: v.payment.method, ref: v.payment.reference } : null,
      history: v.history,
    };
    return { pdf: await invoicePdf(doc), filename: `${String(v.number).replace(/[^\w.#-]+/g, '_')}-${v.commitmentNumber}.pdf` };
  }

  // ------------------------------------------------------------------ the client's link

  async link(inv: SubInvoiceEntity) {
    const token = signState({ mode: 'sub-invoice', id: inv.id, n: inv.linkNonce }, await this.settings.jwtSecret());
    return `${(await this.settings.baseUrl()) || ''}/sub-invoice?token=${encodeURIComponent(token)}`;
  }

  /** A link opens one invoice, for 14 days, until the invoice is sent again. */
  async fromLink(token: string): Promise<{ inv: SubInvoiceEntity; who: Who }> {
    const st = readState(String(token || ''), await this.settings.jwtSecret(), LINK_MS);
    const dead = new ForbiddenException('This link has expired or was replaced by a newer one. Ask the subcontractor or your project contact to send it again.');
    if (!st || st.mode !== 'sub-invoice' || !st.id || !st.n) throw dead;
    const inv = await this.invoices.findOneBy({ id: String(st.id) });
    if (!inv || !isFlowStatus(inv.status) || inv.linkNonce !== st.n) throw dead;
    const c = await this.commitments.findOneBy({ id: inv.commitmentId });
    return { inv, who: { party: 'client', name: c?.approverName || c?.approverEmail || 'Client', email: c?.approverEmail || null } };
  }

  // ------------------------------------------------------------------ staff settings

  /** Who approves and pays a subcontract's invoices. Staff set it; it can't be the sub's own address. */
  async setApprover(commitmentId: string, dto: { name?: string; email?: string }, actor: Actor) {
    await this.fin.need(actor, 'approveCosts');
    const c = await this.commitments.findOneBy({ id: commitmentId });
    if (!c) throw new NotFoundException('Subcontract not found.');
    const email = String(dto.email || '').trim().toLowerCase();
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new BadRequestException('Give a valid email address.');
    const k = c.contractorId ? await this.contractors.findOneBy({ id: c.contractorId }) : null;
    const subUser = k?.userId ? await this.users.findOneBy({ id: k.userId }) : null;
    if (email && [k?.email, subUser?.email].filter(Boolean).some((x) => String(x).toLowerCase() === email)) throw new BadRequestException('That’s the subcontractor’s own address — they can’t approve their own invoices.');
    c.approverName = String(dto.name || '').trim().slice(0, 200) || null;
    c.approverEmail = email || null;
    await this.commitments.save(c);
    await this.fin.log(null, { projectId: c.projectId, entityType: 'commitment', entityId: c.id, action: 'invoice_approver_set', changes: { approver: { from: null, to: email || null } } }, actor);
    return { approverName: c.approverName, approverEmail: c.approverEmail };
  }

  /** Staff: send the client's link again (or show it to copy). Old links stop working. */
  async resendLink(id: string, actor: Actor) {
    await this.fin.need(actor, 'approveCosts');
    const inv = await this.load(id);
    if (!['sent', 'approved'].includes(String(inv.status))) throw new BadRequestException('The client’s link is for an invoice sent for approval or approved.');
    inv.linkNonce = randomBytes(12).toString('hex');
    inv.linkSentAt = now();
    inv.history = [...(inv.history || []), { at: now(), by: actor.name, party: 'staff', action: 'Sent the client a new link' }];
    await this.invoices.save(inv);
    const c = (await this.commitments.findOneBy({ id: inv.commitmentId }))!;
    const link = await this.link(inv);
    void this.mailClient(inv, c, link, true, null);
    return { link, sentTo: c.approverEmail };
  }

  // ------------------------------------------------------------------ moving the older loose records

  /** Preview (dry run): how a subcontract's loose cost records would group into invoices, and the totals. */
  async migrationPreview(commitmentId: string, actor: Actor) {
    await this.fin.need(actor, 'approveCosts');
    const c = await this.commitments.findOneBy({ id: commitmentId });
    if (!c) throw new NotFoundException('Subcontract not found.');
    const { plan, loose } = await this.plan(c);
    const committedC = sumCents((await this.cLines.find({ where: { commitmentId: c.id } })).map((l) => toCents(l.amount)));
    const existing = (await this.invoices.find({ where: { commitmentId: c.id } })).filter((i) => isFlowStatus(i.status));
    const existingC = sumCents((await this.entries.find({ where: { commitmentId: c.id } })).filter((e) => e.status !== 'void' && existing.some((i) => i.id === e.batchId)).map((e) => toCents(e.amount)));
    const invoicedC = sumCents(plan.invoices.map((i) => i.totalC)) + existingC;
    return {
      commitmentId: c.id, commitmentNumber: c.number, vendorName: c.vendorName,
      invoices: plan.invoices.map((i) => ({ number: i.number, lines: i.lineIds.length, total: fromCents(i.totalC), status: i.status, statusLabel: STATUS_LABEL[i.status], issueDate: i.issueDate, dueDate: i.dueDate, paidDate: i.paidDate, paymentRef: i.paymentRef, numberTaken: existing.some((x) => String(x.reference || '').trim().toLowerCase() === i.number.toLowerCase()) })),
      skipped: plan.skipped.map((s) => ({ ...s, description: loose.find((e) => e.id === s.id)?.description || '' })),
      totals: { committed: fromCents(committedC), invoiced: fromCents(invoicedC), paid: fromCents(sumCents(plan.invoices.filter((i) => i.status === 'paid').map((i) => i.totalC))), draft: fromCents(sumCents(plan.invoices.filter((i) => i.status === 'draft').map((i) => i.totalC))), notYetInvoiced: fromCents(Math.max(committedC - invoicedC, 0)), alreadyInvoices: existing.length },
      undoable: existing.filter((i) => i.migratedFrom).length,
    };
  }

  private async plan(c: CommitmentEntity) {
    const all = await this.entries.find({ where: { commitmentId: c.id } });
    const flowIds = new Set((await this.invoices.find({ where: { commitmentId: c.id } })).filter((i) => isFlowStatus(i.status)).map((i) => i.id));
    const loose = all.filter((e) => !e.batchId || !flowIds.has(e.batchId));
    const plan = planMigration(loose.map((e) => ({ id: e.id, commitmentId: e.commitmentId, reference: e.reference, date: e.date, dueDate: e.dueDate, amountC: toCents(e.amount), status: e.status, paidDate: e.paidDate, paymentRef: e.paymentRef, batchId: e.batchId, description: e.description })));
    return { plan, loose };
  }

  /** Apply: one invoice per number, keeping dates, statuses, payments and attachments; records what each line was so it can be undone. */
  async migrationApply(commitmentId: string, actor: Actor) {
    await this.fin.need(actor, 'approveCosts');
    const c = await this.commitments.findOneBy({ id: commitmentId });
    if (!c) throw new NotFoundException('Subcontract not found.');
    if (!c.contractorId) throw new BadRequestException(`${c.number} has no subcontractor on it.`);
    const { plan, loose } = await this.plan(c);
    if (!plan.invoices.length) throw new BadRequestException('There’s nothing to move on this subcontract.');
    const existing = (await this.invoices.find({ where: { commitmentId: c.id } })).filter((i) => isFlowStatus(i.status));
    const clash = plan.invoices.find((p) => existing.some((x) => String(x.reference || '').trim().toLowerCase() === p.number.toLowerCase()));
    if (clash) throw new ConflictException(`${clash.number} is already an invoice on ${c.number}.`);
    const budget = await this.budget(c);
    const at = now();
    const made: string[] = [];
    await this.invoices.manager.transaction(async (m) => {
      for (const p of plan.invoices) {
        const lines = loose.filter((e) => p.lineIds.includes(e.id));
        const oldHeaders = [...new Set(lines.map((e) => e.batchId).filter(Boolean))] as string[];
        const old = oldHeaders.length === 1 ? await m.getRepository(SubInvoiceEntity).findOneBy({ id: oldHeaders[0] }) : null;
        const inv = m.getRepository(SubInvoiceEntity).create({
          id: newId('SI'), projectId: c.projectId, commitmentId: c.id, contractorId: c.contractorId, reference: p.number,
          retentionPct: old?.retentionPct ?? c.retentionPct ?? DEFAULT_RETENTION_PCT, createdAt: at, updatedAt: null, status: p.status,
          issueDate: p.issueDate, dueDate: p.dueDate || addDays(p.issueDate, 30), notes: null, returnComment: null,
          paymentDate: p.paidDate, paymentMethod: null, paymentRef: p.paymentRef, proofFileId: null, linkNonce: null, linkSentAt: null,
          lockedAt: p.status === 'draft' ? null : at,
          history: [{ at, by: actor.name, party: 'staff', action: `Made from ${lines.length} cost record${lines.length === 1 ? '' : 's'} (${STATUS_LABEL[p.status]})`, amountC: p.totalC }],
          lineNotes: {}, migratedFrom: { at, by: actor.name, lines: lines.map((e) => ({ id: e.id, status: e.status, batchId: e.batchId || null, source: e.source || null, commitmentLineId: e.commitmentLineId || null })) },
        });
        await m.getRepository(SubInvoiceEntity).save(inv);
        // Lien releases on an older portal batch follow its lines.
        if (oldHeaders.length) await m.getRepository(LienReleaseEntity).update({ invoiceId: In(oldHeaders) }, { invoiceId: inv.id });
        for (const e of lines) {
          const on = budget.find((b) => (b.line.taskId ? e.taskId === b.line.taskId : b.line.phaseId ? e.phaseId === b.line.phaseId : false));
          Object.assign(e, { batchId: inv.id, commitmentLineId: e.commitmentLineId || on?.id || null, status: p.status === 'draft' ? 'draft' : e.status, updatedAt: at, updatedBy: actor.name });
        }
        await m.getRepository(CostEntryEntity).save(lines);
        made.push(inv.id);
      }
    });
    await this.fin.log(null, { projectId: c.projectId, entityType: 'commitment', entityId: c.id, action: 'sub_invoices_migrated', changes: { invoices: { from: null, to: plan.invoices.map((i) => i.number).join(', ') } } }, actor);
    return { made: made.length, preview: await this.migrationPreview(c.id, actor) };
  }

  /** Undo: put every moved record back the way it was, and remove the invoices made from them (only while nothing new happened on them). */
  async migrationUndo(commitmentId: string, actor: Actor, dryRun = false) {
    await this.fin.need(actor, 'approveCosts');
    const c = await this.commitments.findOneBy({ id: commitmentId });
    if (!c) throw new NotFoundException('Subcontract not found.');
    const made = (await this.invoices.find({ where: { commitmentId: c.id } })).filter((i) => i.migratedFrom);
    if (!made.length) throw new BadRequestException('Nothing on this subcontract was moved.');
    const touched = made.filter((i) => (i.history || []).length > 1);
    if (touched.length) throw new BadRequestException(`${touched.map((i) => i.reference).join(', ')} changed after the move (sent, approved or paid since) — undo isn’t safe now.`);
    if (dryRun) return { invoices: made.map((i) => ({ number: i.reference, lines: i.migratedFrom!.lines.length })) };
    await this.invoices.manager.transaction(async (m) => {
      for (const inv of made) {
        const was = inv.migratedFrom!.lines;
        const rows = await m.getRepository(CostEntryEntity).find({ where: { id: In(was.map((w) => w.id)) } });
        for (const e of rows) {
          const w = was.find((x) => x.id === e.id)!;
          Object.assign(e, { status: w.status, batchId: w.batchId, source: w.source, commitmentLineId: w.commitmentLineId ?? null, updatedAt: now(), updatedBy: actor.name });
        }
        await m.getRepository(CostEntryEntity).save(rows);
        const oldBatch = was.map((w) => w.batchId).find(Boolean);
        if (oldBatch) await m.getRepository(LienReleaseEntity).update({ invoiceId: inv.id }, { invoiceId: oldBatch });
        await m.getRepository(SubInvoiceEntity).remove(inv);
      }
    });
    await this.fin.log(null, { projectId: c.projectId, entityType: 'commitment', entityId: c.id, action: 'sub_invoices_migration_undone', changes: { invoices: { from: made.map((i) => i.reference).join(', '), to: null } } }, actor);
    return { undone: made.length, preview: await this.migrationPreview(c.id, actor) };
  }

  /** The subcontracts on a project that have loose sub bills to move. */
  async migrationCandidates(projectId: number, actor: Actor) {
    await this.fin.need(actor, 'approveCosts');
    const cms = (await this.commitments.find({ where: { projectId } })).filter((c) => c.status !== 'draft' && c.status !== 'void');
    const out = [];
    for (const c of cms) {
      const { plan } = await this.plan(c);
      const undoable = (await this.invoices.find({ where: { commitmentId: c.id } })).filter((i) => i.migratedFrom).length;
      if (plan.invoices.length || undoable) out.push({ commitmentId: c.id, number: c.number, vendorName: c.vendorName, toMove: plan.invoices.length, undoable });
    }
    return out;
  }

  // ------------------------------------------------------------------ helpers

  private step(inv: SubInvoiceEntity, action: FlowAction, who: Who) {
    const why = blockFor(action, inv.status as FlowStatus, who.party);
    if (why) throw new BadRequestException(why);
    return nextStatus(action, inv.status as FlowStatus);
  }

  private entry(who: Who, action: string, comment?: string | null, amountC?: number | null): HistoryEntry {
    return { at: now(), by: whoName(who), party: who.party, action, comment: comment || null, amountC: amountC ?? null };
  }

  private async saveWithLines(inv: SubInvoiceEntity, ls: CostEntryEntity[]) {
    inv.updatedAt = now();
    const st = lineStatusFor(inv.status as FlowStatus);
    for (const e of ls) Object.assign(e, { status: st, updatedAt: inv.updatedAt });
    await this.invoices.manager.transaction(async (m) => {
      await m.getRepository(SubInvoiceEntity).save(inv);
      if (ls.length) await m.getRepository(CostEntryEntity).save(ls, { chunk: 40 });
    });
  }

  private async logAs(who: Who, inv: SubInvoiceEntity, action: string, from: string, to: string, reason: string | null) {
    const actor: Actor = who.party === 'staff' ? who.actor : { name: `${whoName(who)} (client link)` };
    await this.fin.log(null, { projectId: inv.projectId, entityType: 'cost', entityId: inv.id, action, changes: { status: { from, to } }, reason: reason || undefined }, actor);
  }

  private async mailClient(inv: SubInvoiceEntity, c: CommitmentEntity, link: string, resent: boolean, note: string | null) {
    try {
      if (!this.google || !c.approverEmail) { this.log.log(`Invoice ${inv.reference} (${inv.id}) sent; no approver email on ${c.number}, so no email.`); return; }
      const brand = await loadEmailBrand(this.settings);
      const k = await this.contractors.findOneBy({ id: inv.contractorId });
      const ls = await this.linesOf(inv);
      const total = usd(sumCents(ls.map((e) => toCents(e.amount))));
      const n = escapeHtml(String(inv.reference));
      await this.google.sendMail({
        to: c.approverEmail,
        subject: `${resent ? 'Resent' : 'For approval'}: ${inv.reference} from ${k?.companyName || c.vendorName} (${total})`,
        html: emailShell({
          brand, eyebrow: 'Subcontractor invoice', title: `${n} ${resent ? 'was resent' : 'is waiting'} for your approval`,
          body: `<p style="margin:0 0 10px;font-size:14px;line-height:1.65;color:#43514D;"><b>${escapeHtml(k?.companyName || c.vendorName)}</b> sent invoice ${n} on ${escapeHtml(c.number)} for <b>${escapeHtml(total)}</b> (${ls.length} line${ls.length === 1 ? '' : 's'}).</p>`
            + (note ? `<p style="margin:0 0 10px;font-size:14px;line-height:1.65;color:#43514D;"><i>“${escapeHtml(note)}”</i></p>` : '')
            + `<p style="margin:0;font-size:13px;line-height:1.65;color:#43514D;">Open it to see every line, then approve it or return it for changes. The link opens this invoice only and works for ${LINK_DAYS} days.</p>`,
          cta: { label: 'Review the invoice', url: link },
          footer: `You're receiving this because you approve subcontractor invoices on ${escapeHtml(c.number)} for ${escapeHtml(brand.companyName)}.`,
        }),
      });
    } catch (e) { this.log.warn(`Could not email the approver about ${inv.id}: ${(e as Error).message}`); }
  }

  private async mailContractor(inv: SubInvoiceEntity, what: 'approved' | 'changes_requested' | 'payment_sent', note: string | null) {
    try {
      if (!this.google) return;
      const k = await this.contractors.findOneBy({ id: inv.contractorId });
      const user = k?.userId ? await this.users.findOneBy({ id: k.userId }) : null;
      const to = user?.status !== 'suspended' ? user?.email || k?.email : null;
      if (!to) return;
      const brand = await loadEmailBrand(this.settings);
      const base = await this.settings.baseUrl();
      const n = escapeHtml(String(inv.reference));
      const words = {
        approved: { subject: `Approved: ${inv.reference}`, title: `${n} is approved`, body: `Your invoice ${n} was approved and is waiting for payment.` },
        changes_requested: { subject: `Returned for changes: ${inv.reference}`, title: `${n} was returned for changes`, body: `Your invoice ${n} was returned for changes: <i>“${escapeHtml(note || '')}”</i>. Open it in the portal to see the comments on each line, accept suggested amounts or reply, and resend it.` },
        payment_sent: { subject: `Payment sent: ${inv.reference}`, title: `Payment sent for ${n}`, body: `Payment for ${n} was sent (${escapeHtml(METHOD_LABEL[inv.paymentMethod || ''] || inv.paymentMethod || '')} ${escapeHtml(inv.paymentRef || '')}, ${escapeHtml(inv.paymentDate || '')}). Proof of payment is on the invoice. When it arrives, confirm it in the portal.` },
      }[what];
      await this.google.sendMail({
        to, subject: words.subject,
        html: emailShell({ brand, eyebrow: 'Subcontractor portal', title: words.title, body: `<p style="margin:0;font-size:14px;line-height:1.65;color:#43514D;">${words.body}</p>`, cta: base ? { label: 'Open the invoice', url: `${base}/portal/invoices` } : undefined, footer: `You're receiving this because you invoice ${escapeHtml(brand.companyName)} through the subcontractor portal.` }),
      });
    } catch (e) { this.log.warn(`Could not email the subcontractor about ${inv.id}: ${(e as Error).message}`); }
  }
}

export type SubInvoiceView = Awaited<ReturnType<SubInvoiceBookService['view']>>;
export type { PlannedInvoice };
