import { PhasesService } from '../project-tasks/phases.service';
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnApplicationBootstrap, Optional } from '@nestjs/common';
import { NEEDS_INTAKE, missingIntake } from './lead-intake';
import { cleanDeadReason, cleanLossReason, DEAD_STAGES, deadReasonLabels, deadReasonSummary, isDueForArchive, type DeadReason } from './dead-leads';
import { leadStreetAddress } from '../leads/lead-address';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { NotifyHub } from '../notifications/notify-hub.service';
import { DealEntity, LeadEntity } from '../database/entities';
import { ProjectsService } from '../projects/projects.service';
import { TasksService } from '../tasks/tasks.service';
import { ProjectTasksService } from '../project-tasks/project-tasks.service';
import { STAGES, RETIRED_STAGE_KEYS, stageBlockedFor, deliveryCode } from '../seed-data/pipeline';

/** How many chases before the lead is handed on rather than chased again. */
export const MAX_FOLLOW_UPS = 3;

export interface FollowUpInput {
  /**
   * 'out' is us chasing them, 'in' is them getting in touch. Only outbound
   * attempts count towards the limit -- a client ringing back is the outcome
   * the chasing was for, not a use of one of the tries.
   */
  direction?: 'out' | 'in';
  method: string;
  outcome: string;
  note?: string;
  /** Who was chased: the lead, or one of their referrals. */
  target?: string;
  contactName?: string;
  /** When it actually happened, if logged later (Dec 3, Astrid). Defaults to now; never in the future. */
  at?: string;
  /** On the last attempt, the person the lead is handed to. */
  assignToId?: string;
  assignToName?: string;
}

/** Who performed an action, for the audit trail. */
export interface DealActor { name: string; id?: string }

@Injectable()
export class PipelineService implements OnApplicationBootstrap {
  private readonly log = new Logger('PipelineService');

  constructor(
    @InjectRepository(DealEntity) private readonly repo: Repository<DealEntity>,
    @InjectRepository(LeadEntity) private readonly leads: Repository<LeadEntity>,
    private readonly projects: ProjectsService,
    @Optional() private readonly tasks?: TasksService,
    @Optional() private readonly boardTasks?: ProjectTasksService,
    @Optional() private readonly hub?: NotifyHub,
    @Optional() private readonly phases?: PhasesService,
  ) {}

  /** A lead's name for a notification (it lives on the lead record). */
  private async leadName(id: string, fallback?: string) {
    const lead = await this.leads.findOneBy({ id }).catch(() => null);
    return String((lead as any)?.leadName || (lead as any)?.name || fallback || id);
  }

  /** "Lead status changes": everyone who follows the CRM hears it their way (daily digest by default). */
  private leadMoved(id: string, what: (name: string) => string, actor?: DealActor, fallbackName?: string) {
    if (!this.hub) return;
    void this.leadName(id, fallbackName)
      .then((name) => this.hub!.broadcast('lead_status', { title: what(name), path: `/pipeline?open=${encodeURIComponent(id)}`, actorId: actor?.id }))
      .catch((e) => this.log.warn(`Lead status notice for ${id}: ${(e as Error).message}`));
  }

  /**
   * Stage indices moved when the hold and cold stages were inserted, so any
   * deal still holding an index from the old order is repaired against its
   * stage key — the key is the real identity, the index only orders the board.
   */
  async onApplicationBootstrap() {
    // Dead leads leave the board 7 business days after landing there; checked now and every 6 hours.
    void this.archiveDeadLeads();
    const sweep = setInterval(() => { void this.archiveDeadLeads(); }, 6 * 60 * 60_000);
    sweep.unref?.();
    try {
      const deals = await this.repo.find();
      const stale = deals.filter((d) => {
        const idx = STAGES.findIndex((s) => s.key === d.stage);
        return idx >= 0 && d.stageIdx !== idx;
      });
      if (stale.length) {
        for (const deal of stale) deal.stageIdx = STAGES.findIndex((s) => s.key === deal.stage);
        await this.repo.save(stale);
        this.log.log(`Repaired stageIdx on ${stale.length} deal(s)`);
      }
      await this.rehomeRetiredStages(deals);

      // Deals predating the response clock get one derived from daysInStage,
      // so an old card is not treated as having just arrived.
      const undated = deals.filter((d) => !d.stageEnteredAt);
      if (undated.length) {
        const now = Date.now();
        for (const deal of undated) {
          const days = Number(deal.daysInStage) || 0;
          deal.stageEnteredAt = new Date(now - days * 86400000).toISOString();
        }
        await this.repo.save(undated);
        this.log.log(`Backfilled stageEnteredAt on ${undated.length} deal(s)`);
      }

      // Top up rather than seed-once: every lead that's cleared Project Fit
      // Review still needs its place on the Projects page even if it was
      // approved before this feature existed. A converted or archived deal
      // is left alone -- it either already has its real project, or was
      // never meant to show up there. A lead still short of Project Fit
      // Review approval is left alone too -- see updateStage.
      const projectFitIdx = STAGES.findIndex((s) => s.key === 'project_fit');
      const existingLeadIds = new Set((await this.projects.findAll()).map((p) => p.leadId).filter(Boolean));
      const missing = deals.filter((d) => {
        const stage = STAGES.find((s) => s.key === d.stage);
        return !d.archived && !d.convertedProjectId && !existingLeadIds.has(d.id)
          && stage && !stage.isHold && !stage.isClosed && stage.idx > projectFitIdx;
      });
      if (missing.length) {
        const missingLeads = await this.leads.findBy({ id: In(missing.map((d) => d.id)) });
        const byId = new Map(missingLeads.map((l) => [l.id, l]));
        for (const deal of missing) {
          try {
            await this.projects.ensureForLead(this.overlayLead(deal, byId.get(deal.id)));
          } catch (err) {
            this.log.warn(`Could not create the Kickoff-stage project for ${deal.id}: ${(err as Error).message}`);
          }
        }
        this.log.log(`Created ${missing.length} Leads-stage project(s) for existing leads`);
      }
    } catch (err) {
      this.log.warn('Stage index repair failed: ' + (err as Error).message);
    }
  }

  /**
   * Move deals off a stage that no longer exists.
   *
   * Forward, not back: the step was removed because it is not needed, so the
   * lead has effectively passed it — sending it backwards would undo progress
   * that actually happened. Stages the lead's delivery method rules out are
   * stepped over, and the move is written to the audit trail so nobody is left
   * wondering why a card jumped.
   */
  private async rehomeRetiredStages(deals: DealEntity[]) {
    const stranded = deals.filter((d) => RETIRED_STAGE_KEYS.includes(d.stage));
    if (!stranded.length) return;

    const order = STAGES.filter((s) => !s.isHold && !s.isClosed);
    for (const deal of stranded) {
      const lead = await this.leads.findOneBy({ id: deal.id });
      const target = order.find((s, i) => i >= 0 && s.idx >= 0 && !RETIRED_STAGE_KEYS.includes(s.key)
        && s.idx >= deal.stageIdx && !stageBlockedFor(lead?.contractType, s.key));
      if (!target) continue;

      deal.stage = target.key;
      deal.stageIdx = target.idx;
      deal.timeline = [
        ...((deal.timeline as unknown[]) || []),
        this.event(`Stage removed from the funnel — moved to ${target.name}`, { name: 'System' }),
      ];
      await this.repo.save(deal);
      this.log.log(`Moved ${deal.id} off a retired stage to ${target.key}`);
    }
  }

  /**
   * The lead's contract amount (from its proposal) -- shown on the card and
   * carried into its project's contract amount, so nobody types it twice.
   * Returns the tidied figure ("$780,000"), or null if nothing changed.
   */
  async setContractValue(dealId: string, amount: string) {
    const raw = String(amount || '').trim();
    if (!raw) return null;
    const n = Number(raw.replace(/[^0-9.]/g, ''));
    const value = Number.isFinite(n) && n > 0 ? '$' + Math.round(n).toLocaleString('en-US') : raw;
    const deal = await this.repo.findOneBy({ id: dealId });
    if (!deal) return null;
    if (deal.value !== value) {
      deal.value = value;
      await this.repo.save(deal);
    }
    const project = await this.projects.findByLeadId(dealId);
    if (project && project.contractAmt !== value) await this.projects.update(String(project.id), { contractAmt: value });
    return value;
  }

  getStages() {
    return STAGES; // stage definitions are static config, not row data
  }

  /**
   * name/client/phone/email don't live on DealEntity at all -- the lead is
   * the sole source of truth for them, so every deal returned by this
   * service carries them merged in from its matching lead at read time. A
   * deal with no matching lead (shouldn't happen for a pipeline-created
   * deal, since leads.create() always runs first) gets blank strings rather
   * than an error, so a card never disappears over it.
   */
  private overlayLead(deal: DealEntity, lead?: LeadEntity | null): DealEntity & { name: string; client: string; phone: string; email: string; location: string } {
    return {
      ...deal,
      name: lead?.leadName || '',
      client: (lead?.businessName || '').trim() || lead?.leadName || '',
      location: leadStreetAddress(lead),
      phone: lead?.phone || '',
      email: lead?.email || '',
    };
  }

  /** Archived deals are off the board unless they are explicitly asked for. */
  async findAll(includeArchived = false) {
    const deals = await this.repo.find();
    const visible = includeArchived ? deals : deals.filter((d) => !d.archived);
    const leads = await this.leads.findBy({ id: In(visible.map((d) => d.id)) });
    const byId = new Map(leads.map((l) => [l.id, l]));
    return visible.map((d) => this.overlayLead(d, byId.get(d.id)));
  }

  async findOne(id: string) {
    const deal = await this.repo.findOneBy({ id });
    if (!deal) throw new NotFoundException(`Deal ${id} not found`);
    return this.overlayLead(deal, await this.leads.findOneBy({ id }));
  }

  async create(dto: any, opts: { quiet?: boolean } = {}) {
    // save() upserts by primary key -- a client-minted id that collided with
    // an existing deal used to merge silently onto it instead of failing, so
    // guard explicitly rather than relying on ids never colliding.
    if (dto?.id && (await this.repo.findOneBy({ id: dto.id }))) {
      throw new ConflictException(`A deal with id ${dto.id} already exists`);
    }
    const deal = await this.repo.save(this.repo.create(dto as Partial<DealEntity>));
    // "Incoming lead": a text or an email straight away for whoever wants one.
    // Dec 3 (Edward): the new-lead form saves as you type, so it asks for a
    // quiet create and announces the lead once Done is pressed (announce()).
    if (!opts.quiet) void this.announce(deal.id, dto);
    // A Kickoff-stage placeholder project is created once the lead clears
    // Project Fit Review (see updateStage), not the moment it's created --
    // a brand-new, unreviewed lead shouldn't already have a project entry.
    return this.overlayLead(deal, await this.leads.findOneBy({ id: deal.id }));
  }

  /** The "Incoming lead" notice, with the lead as it stands now (its full name, phone, email and source). */
  async announce(id: string, fallback?: { name?: string; source?: string; phone?: string; email?: string }) {
    if (!this.hub) return { sent: false };
    try {
      const lead: any = (await this.leads.findOneBy({ id })) || {};
      const name = await this.leadName(id, fallback?.name);
      const source = lead.leadSource || fallback?.source;
      const phone = lead.phone || fallback?.phone;
      const email = lead.email || fallback?.email;
      await this.hub.broadcast('lead_new', {
        title: `New lead: ${name}`, body: [source && `Source: ${source}`, phone, email].filter(Boolean).join(' · ') || undefined,
        path: `/pipeline?open=${encodeURIComponent(id)}`,
      });
      return { sent: true };
    } catch (e) {
      this.log.warn(`New lead notice for ${id}: ${(e as Error).message}`);
      return { sent: false };
    }
  }

  async updateStage(id: string, stage: string, actor?: DealActor) {
    // Keep stageIdx in sync with the canonical stage order so the progress bar
    // and "Advance" logic stay correct after a reload; log the move to timeline.
    const idx = STAGES.findIndex((s) => s.key === stage);
    const target = idx >= 0 ? STAGES[idx] : undefined;
    const stageName = target?.name ?? stage;

    const deal = await this.findOne(id);

    // Some stages do not apply to a delivery method — a Build Only lead has
    // nothing to review at design fit or zoning. Enforced here rather than only
    // in the UI, so the rule holds however the move is made.
    const lead = await this.leads.findOneBy({ id });
    // Leaving New Lead for the active funnel needs the intake complete: every field answered or N/A (Oct 27 backlog).
    if (deal.stage === 'new_lead' && NEEDS_INTAKE.includes(stage)) {
      const missing = missingIntake(lead as unknown as Record<string, unknown>);
      if (missing.length) throw new BadRequestException(`Finish the New Lead intake first — ${missing.length} field${missing.length === 1 ? '' : 's'} still need an answer or N/A: ${missing.slice(0, 6).map((f) => f.label).join(', ')}${missing.length > 6 ? '…' : ''}.`);
    }
    if (stageBlockedFor(lead?.contractType, stage)) {
      throw new BadRequestException(
        `${stageName} does not apply to a ${deliveryCode(lead?.contractType)} lead.`,
      );
    }

    deal.stage = stage;
    if (idx >= 0) deal.stageIdx = idx;
    // Restart the response clock: the target is time in *this* stage.
    deal.stageEnteredAt = new Date().toISOString();
    deal.daysInStage = 0;
    // "Accepted" (the blinking flag a signature sets) only means anything
    // while the deal is actually sitting in Client Review -- moving it
    // anywhere else, for any reason, clears it rather than leaving a stale
    // card blinking forever.
    if (deal.status === 'accepted' && stage !== 'client_approval') deal.status = 'in_progress';

    // A hold stage parks the lead until a date, so it can be brought back.
    if (target?.isHold && target.holdMonths) {
      deal.holdUntil = addMonths(new Date(), target.holdMonths).toISOString().slice(0, 10);
    } else {
      deal.holdUntil = '';
    }

    // A rejection outcome only means anything while the deal is actually
    // sitting on Cancelled/Rejected or Referred/Monitoring -- moving it back
    // into the active pipeline (e.g. brought back after being reconsidered)
    // clears it, rather than leaving a stale "We Declined"/"Referred to..."
    // badge on a lead that's back in play.
    // Back in play: a loss reason no longer applies either.
    if (!DEAD_STAGES.includes(stage) && deal.lossReason) deal.lossReason = '';
    if (!DEAD_STAGES.includes(stage) && deal.deadReason) deal.deadReason = null;
    if (stage !== 'rejected' && stage !== 'referred_monitoring' && deal.rejectionType) {
      deal.rejectionType = '';
      deal.rejectionReason = '';
      deal.referredToName = '';
      deal.referredToCompany = '';
      deal.referredToContact = '';
    }

    // The follow-up person belongs to a hold, the monitor to a referral: leaving clears them.
    if (!target?.isHold) { deal.followUpById = ''; deal.followUpByName = ''; deal.followUpTaskId = ''; }
    if (stage !== 'referred_monitoring') { deal.monitorId = ''; deal.monitorName = ''; }
    const detail = deal.holdUntil ? `Moved to ${stageName} — follow up ${deal.holdUntil}` : `Moved to ${stageName}`;
    deal.timeline = [...((deal.timeline as unknown[]) || []), this.event(detail, actor)];
    const saved = await this.repo.save(deal);

    // A Kickoff-stage placeholder project appears once the lead actually
    // clears Project Fit Review (approved into an active stage past it) --
    // not the moment the lead is created. ensureForLead no-ops if one
    // already exists, so this is safe to call on every qualifying move.
    const projectFitIdx = STAGES.findIndex((s) => s.key === 'project_fit');
    if (target && !target.isHold && !target.isClosed && idx > projectFitIdx) {
      try {
        await this.projects.ensureForLead(this.overlayLead(saved, lead));
      } catch (err) {
        this.log.warn(`Could not create the Kickoff-stage project for ${id}: ${(err as Error).message}`);
      }
    }
    this.leadMoved(id, (name) => `${name} moved to ${stageName}`, actor);
    return saved;
  }

  /** Take a deal off the board without destroying its history. */
  async setArchived(id: string, archived: boolean, actor?: DealActor) {
    const deal = await this.findOne(id);
    deal.archived = archived;
    deal.archivedAt = archived ? new Date().toISOString() : '';
    deal.timeline = [...((deal.timeline as unknown[]) || []), this.event(archived ? 'Archived' : 'Restored from archive', actor)];
    this.leadMoved(id, (name) => `${name} ${archived ? 'archived' : 'restored from the archive'}`, actor);
    return this.repo.save(deal);
  }

  /**
   * Projects converted before the team carried over (Nov 13): the CRM team
   * each would get. Read-only; applyTeamBackfill copies it and fills their
   * open, unassigned role tasks.
   */
  async teamBackfillPlan() {
    const deals = (await this.repo.find()).filter((d) => d.convertedProjectId && d.roles && Object.values(d.roles).some((v) => String(v || '').trim()));
    const out: { projectId: number; projectName: string; dealName: string; roles: Record<string, string> }[] = [];
    for (const d of deals) {
      const p = await this.projects.findOne(String(d.convertedProjectId)).catch(() => null) as any;
      if (!p || (p.roles && Object.keys(p.roles).length)) continue;
      out.push({ projectId: p.id, projectName: p.name, dealName: String((d as any).name || (d as any).title || d.id), roles: Object.fromEntries(Object.entries(d.roles).filter(([, v]) => String(v || '').trim())) as Record<string, string> });
    }
    return out;
  }

  async applyTeamBackfill(confirm: boolean) {
    const plan = await this.teamBackfillPlan();
    if (!confirm) return { applied: false, plan };
    let filled = 0;
    for (const p of plan) {
      await this.projects.update(String(p.projectId), { roles: p.roles } as any);
      filled += (await this.phases?.fillTeam(p.projectId)) || 0;
    }
    return { applied: true, changed: plan.length, filled };
  }

  /** The internal team on this pursuit. */
  async setRoles(id: string, roles: Record<string, string>, actor?: DealActor) {
    const deal = await this.findOne(id);
    const before = deal.roles || {};
    deal.roles = { ...before, ...roles };
    const changed = Object.keys(roles).filter((k) => (before[k] || '') !== (roles[k] || ''));
    if (changed.length) {
      deal.timeline = [
        ...((deal.timeline as unknown[]) || []),
        this.event(`Role assignments updated: ${changed.join(', ')}`, actor),
      ];
    }
    const saved = await this.repo.save(deal);
    // Nov 19: the lead's unassigned stage tasks follow the people now in those roles.
    if (changed.length) await this.tasks?.followLeadRoles(id, deal.roles || {}).catch(() => 0);
    return saved;
  }

  /**
   * Record why a deal was rejected at Project Fit Review, and -- for a
   * referral -- who it was handed off to. Distinct from `updateStage`, whose
   * timeline entry only ever says "Moved to <stage>" with no room for a
   * reason or referral contact.
   */
  async setRejection(id: string, rejection: {
    rejectionType: 'internal' | 'client' | 'referred';
    rejectionReason?: string;
    lossReason?: string;
    referredToName?: string;
    referredToCompany?: string;
    referredToContact?: string;
  }, actor?: DealActor) {
    const deal = await this.findOne(id);
    deal.rejectionType = rejection.rejectionType;
    // The full why (Cancelled / Pass reasons and notes) now comes on its own (PUT :id/dead-reason);
    // a note or one-word reason sent here is still kept.
    if (rejection.rejectionReason !== undefined) deal.rejectionReason = rejection.rejectionReason || '';
    if (rejection.rejectionType === 'client' && rejection.lossReason !== undefined) {
      const loss = cleanLossReason(rejection.lossReason);
      if (!loss) throw new BadRequestException('Say why the client passed: value proposition, experience, trust, quality, timeline or other.');
      if (loss === 'Other' && !String(deal.rejectionReason || '').trim()) throw new BadRequestException('Add a note for "Other".');
      deal.lossReason = loss;
    }
    deal.referredToName = rejection.referredToName || '';
    deal.referredToCompany = rejection.referredToCompany || '';
    deal.referredToContact = rejection.referredToContact || '';

    const detail = rejection.rejectionType === 'referred'
      ? `Referred to ${[rejection.referredToName, rejection.referredToCompany].filter(Boolean).join(', ') || 'an external contact'}${rejection.referredToContact ? ` (${rejection.referredToContact})` : ''}`
      : rejection.rejectionType === 'client'
        ? `Cancelled${rejection.lossReason ? ` — ${deal.lossReason}` : ''}${rejection.rejectionReason ? `: ${rejection.rejectionReason}` : ''}`
        : `We passed${rejection.rejectionReason ? `: ${rejection.rejectionReason}` : ''}`;
    deal.timeline = [...((deal.timeline as unknown[]) || []), this.event(detail, actor)];
    this.leadMoved(id, (name) => `${name}: ${detail}`, actor);
    return this.repo.save(deal);
  }

  /** Why a lead went Cold / Lost (or was lost on Cancelled / Pass): a reason, and a note for "Other". */
  async setLoss(id: string, body: { lossReason?: string; note?: string }, actor?: DealActor) {
    const deal = await this.findOne(id);
    const loss = cleanLossReason(body?.lossReason);
    if (!loss) throw new BadRequestException('Pick why it was lost: value proposition, experience, trust, quality, timeline or other.');
    const note = String(body?.note || '').trim();
    if (loss === 'Other' && !note) throw new BadRequestException('Add a note for "Other".');
    deal.lossReason = loss;
    deal.rejectionReason = note;
    const detail = `Lost — ${loss}${note ? `: ${note}` : ''}`;
    deal.timeline = [...((deal.timeline as unknown[]) || []), this.event(detail, actor)];
    this.leadMoved(id, (name) => `${name}: ${detail}`, actor);
    return this.repo.save(deal);
  }

  /**
   * Why a lead died, in full (Oct 26 review notes): Cold (ours / theirs, with the
   * last conversation date), Lost, Cancelled or Pass, one or more reasons, notes.
   * Lost for Reputation also makes a task to follow up the review, for the lead's owner.
   */
  async setDeadReason(id: string, body: unknown, actor?: DealActor) {
    const deal = await this.findOne(id);
    const clean = cleanDeadReason(body);
    if (!clean.ok) throw new BadRequestException(clean.message);
    const r: DeadReason = { ...clean.value, at: new Date().toISOString(), by: actor?.name || '' };
    deal.deadReason = r;
    deal.lossReason = deadReasonLabels(r.kind, r.reasons).join(', ').slice(0, 250);
    deal.rejectionReason = r.note || '';
    const detail = deadReasonSummary(r) + (r.lastContactAt ? ` (last conversation ${r.lastContactAt})` : '') + (r.reviewWhere ? ` (review found: ${r.reviewWhere})` : '');
    deal.timeline = [...((deal.timeline as unknown[]) || []), this.event(detail, actor)];
    this.leadMoved(id, (name) => `${name}: ${detail}`, actor);
    const saved = await this.repo.save(deal);
    if (r.reviewWhere && this.tasks) {
      const name = await this.leadName(id, (deal as any).name);
      await this.tasks.create({
        topicType: 'Task', priority: 'High', leadId: id, tab: 'internal', status: 'To Do',
        subject: `Follow up a bad review — ${name}`,
        description: `${name} was lost on reputation. The review was found at: ${r.reviewWhere}. Find it, read it and decide how to respond.`,
        assignedTo: (deal as any).assignee || actor?.name || '',
      }, { name: actor?.name || 'System', id: actor?.id } as any).catch((e: Error) => this.log.warn(`Review follow-up task not made: ${e.message}`));
    }
    return saved;
  }

  /**
   * Who looks after a parked lead (Oct 26 review notes): on hold, the person who
   * picks it back up -- they get a task due on the hold date; referred out, the
   * Monitor who keeps an eye on it and adds updates.
   */
  async setWatcher(id: string, body: { role?: string; id?: string; name?: string }, actor?: DealActor) {
    const deal = await this.findOne(id);
    const role = body?.role === 'monitor' ? 'monitor' : body?.role === 'follow_up' ? 'follow_up' : '';
    const name = String(body?.name || '').trim().slice(0, 200);
    const personId = String(body?.id || '').trim().slice(0, 100);
    if (!role) throw new BadRequestException('Say whether this is the follow-up person or the monitor.');
    if (!name) throw new BadRequestException('Pick a person.');
    const leadName = await this.leadName(id, (deal as any).name);
    if (role === 'follow_up') {
      if (!deal.holdUntil) throw new BadRequestException('Only a lead on hold has someone to follow up.');
      deal.followUpById = personId;
      deal.followUpByName = name;
      if (this.tasks) {
        const task: any = deal.followUpTaskId
          ? await this.tasks.update(deal.followUpTaskId, { assignedTo: name, assignedToId: personId, dueDate: deal.holdUntil } as any, { name: actor?.name || 'System', id: actor?.id } as any).catch(() => null)
          : null;
        if (!task) {
          const made: any = await this.tasks.create({
            topicType: 'Task', priority: 'Medium', leadId: id, tab: 'internal', status: 'To Do',
            subject: `Pick back up — ${leadName}`,
            description: `${leadName} was put on hold until ${deal.holdUntil}. Get back in touch and move it back into the pipeline, or on.`,
            assignedTo: name, assignedToId: personId, dueDate: deal.holdUntil,
          }, { name: actor?.name || 'System', id: actor?.id } as any).catch((e: Error) => { this.log.warn(`Follow-up task not made: ${e.message}`); return null; });
          if (made?.id) deal.followUpTaskId = made.id;
        }
      }
    } else {
      if (deal.stage !== 'referred_monitoring') throw new BadRequestException('Only a referred lead has a monitor.');
      deal.monitorId = personId;
      deal.monitorName = name;
    }
    const detail = role === 'follow_up' ? `${name} follows up on ${deal.holdUntil}` : `${name} monitors the referral`;
    deal.timeline = [...((deal.timeline as unknown[]) || []), this.event(detail, actor)];
    return this.repo.save(deal);
  }

  /** Cold / Lost and Cancelled / Pass leads 7 business days on: archived (restorable), with a timeline line saying so. */
  async archiveDeadLeads(now: Date = new Date()): Promise<number> {
    try {
      const dead = await this.repo.find({ where: { stage: In(DEAD_STAGES) } });
      const due = dead.filter((d) => isDueForArchive(d, now));
      for (const d of due) {
        d.archived = true;
        d.archivedAt = now.toISOString();
        d.timeline = [...((d.timeline as unknown[]) || []), this.event('Archived automatically — 7 business days after it closed', { name: 'System' })];
      }
      if (due.length) { await this.repo.save(due); this.log.log(`Archived ${due.length} dead lead(s)`); }
      return due.length;
    } catch (e) {
      this.log.warn('Dead lead archive failed: ' + (e as Error).message);
      return 0;
    }
  }

  /**
   * Record a chase on a lead.
   *
   * The coordinator gets a fixed number of attempts; the last one hands the
   * lead to a manager rather than being another call into the void. Everything
   * is audited, because "we tried three times" only means something if the
   * attempts are on the record.
   */
  async logFollowUp(id: string, input: FollowUpInput, actor?: DealActor) {
    const deal = await this.findOne(id);
    const existing = ((deal.followUps as any[]) || []);
    // Only chases are capped; an inbound contact can always be recorded.
    if (input.direction !== 'in' && existing.filter((e) => e.direction !== 'in').length >= MAX_FOLLOW_UPS) {
      throw new BadRequestException(`All ${MAX_FOLLOW_UPS} attempts have been logged for ${deal.name}.`);
    }

    const now = new Date();
    let when = now;
    if (input.at) {
      const d = new Date(input.at);
      if (Number.isNaN(d.getTime())) throw new BadRequestException('That date isn’t valid.');
      if (d.getTime() > now.getTime() + 5 * 60_000) throw new BadRequestException('A contact can’t be logged in the future.');
      if (d.getTime() < now.getTime() - 365 * 86_400_000) throw new BadRequestException('That date is more than a year ago.');
      when = d;
    }
    const backdated = now.getTime() - when.getTime() > 60 * 60_000;
    const inbound = input.direction === 'in';
    const outboundSoFar = existing.filter((e) => e.direction !== 'in').length;
    const attempt = inbound ? 0 : outboundSoFar + 1;
    const isLast = !inbound && attempt >= MAX_FOLLOW_UPS;
    const who = input.contactName?.trim() || (input.target === 'referral' ? 'a referral' : deal.client || deal.name);

    const entry = {
      direction: inbound ? 'in' : 'out',
      attempt,
      method: input.method,
      outcome: input.outcome,
      note: (input.note || '').trim(),
      target: input.target || 'lead',
      contactName: input.contactName?.trim() || '',
      at: when.toISOString(),
      ...(backdated ? { loggedAt: now.toISOString() } : {}),
      by: actor?.name || 'Unknown',
      byId: actor?.id || '',
      assignedTo: isLast ? (input.assignToName || '') : '',
      assignedToId: isLast ? (input.assignToId || '') : '',
    };
    deal.followUps = [...existing, entry];

    // The last chase hands the lead on, so it stops sitting with the person
    // who has already failed to reach them three times.
    if (isLast && input.assignToName) {
      deal.assignee = input.assignToName;
      deal.assigneeInit = initialsOf(input.assignToName);
      deal.assignedRole = 'PM';
      deal.status = 'awaiting_pm';
    }

    const on = backdated ? ` — on ${when.toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : '';
    const detail = (inbound
      ? `They got in touch — ${input.method}, ${input.outcome} (${who})`
      : `Attempt ${attempt} of ${MAX_FOLLOW_UPS} — ${input.method}, ${input.outcome} (${who})`) + on;
    deal.timeline = [
      ...((deal.timeline as unknown[]) || []),
      this.event(detail, actor, 'pc'),
      ...(isLast && input.assignToName
        ? [this.event(`Handed to ${input.assignToName} after ${MAX_FOLLOW_UPS} attempts`, actor, 'pm')]
        : []),
    ];

    return this.repo.save(deal);
  }

  /**
   * Add, change or remove a stage note.
   *
   * Every version is written to the trail as its own entry, so editing a note
   * adds a row rather than quietly rewriting history -- what the note used to
   * say is often the thing worth knowing.
   */
  async setNotes(
    id: string,
    notes: unknown[],
    change: { action: string; stageName?: string; text?: string },
    actor?: DealActor,
  ) {
    const deal = await this.findOne(id);
    deal.stageNotes = notes || [];
    const where = change.stageName ? ` (${change.stageName})` : '';
    const body = change.text ? `: ${change.text}` : '';
    deal.timeline = [
      ...((deal.timeline as unknown[]) || []),
      this.event(`${change.action}${where}${body}`, actor, 'pc'),
    ];
    return this.repo.save(deal);
  }

  /** Append a note or any other audited action to the trail. */
  /** Something the client did (opened the proposal...): on the timeline, and a notice to the team. */
  async clientEvent(id: string, what: (name: string) => string) {
    try {
      const deal = await this.findOne(id);
      const text = what(deal.name);
      deal.timeline = [...((deal.timeline as unknown[]) || []), this.event(text, { name: 'Client' })];
      await this.repo.save(deal);
      this.leadMoved(id, () => text, undefined, deal.name);
    } catch (e) {
      this.log.warn(`Client event for ${id}: ${(e as Error).message}`);
    }
  }

  async addEvent(id: string, action: string, actor?: DealActor, type: 'auto' | 'pc' | 'pm' = 'auto') {
    const deal = await this.findOne(id);
    deal.timeline = [...((deal.timeline as unknown[]) || []), this.event(action, actor, type)];
    return this.repo.save(deal);
  }

  /**
   * One audit entry. `role` carries the person who acted rather than the
   * literal "System" it used to hold — the point of a trail is who did it.
   */
  private event(action: string, actor?: DealActor, type: 'auto' | 'pc' | 'pm' = 'auto') {
    const date = new Date().toLocaleString('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
    // `date` is formatted in the server's zone (UTC on Azure); `at` is the real
    // moment, which the app shows in each viewer's own time and sorts by.
    return { date, at: new Date().toISOString(), action, role: actor?.name || 'System', type, by: actor?.id || '' };
  }

  /**
   * Turn an approved lead into a project.
   *
   * Everything captured during intake travels with it, and the deal is
   * archived rather than deleted -- the board stops carrying the card, but its
   * audit trail survives and stays reachable from the project via `leadId`.
   */
  async convertToProject(id: string, opts: { stage?: string; name?: string; contractAmt?: string }, actor?: DealActor) {
    const deal = await this.findOne(id);
    if (deal.convertedProjectId) {
      throw new BadRequestException(`${deal.name} was already converted to project ${deal.convertedProjectId}.`);
    }

    // The lead shares the deal's id -- that is how intake and board are linked.
    const lead = await this.leads.findOneBy({ id });

    const location = [lead?.projectCity, lead?.countyLocation].filter(Boolean).join(', ')
      || [lead?.projectStreetAddress, lead?.projectStreetName].filter(Boolean).join(' ');

    const fields = {
      name: opts.name?.trim() || deal.name,
      stage: opts.stage || 'Design',
      contractAmt: opts.contractAmt?.trim() || deal.value || '$0',
      location,
      typeOfWork: lead?.potentialProjectType || '',
      contractType: lead?.contractType || '',
      scope: lead?.projectVision || deal.notes || '',
      estStart: lead?.desiredStart || '',
      referral: lead?.leadSource || deal.source || '',
      contactedBy: deal.assignee || '',
      website: lead?.website || '',
      leadId: id,
      // The internal team carries over: tasks given to a role fill in from it (Nov 13).
      roles: deal.roles && Object.keys(deal.roles).length ? deal.roles : null,
      priority: 'Medium',
      progress: 0,
    };
    // The lead already has a "Leads"-stage placeholder project from the
    // moment it was created (see PipelineService.create) -- carry it forward
    // into the real stage rather than creating a second row for the same
    // lead.
    const placeholder = await this.projects.findByLeadId(id);
    const project = placeholder
      ? await this.projects.update(String(placeholder.id), fields)
      : await this.projects.create(fields);

    deal.convertedProjectId = Number(project.id);
    await this.phases?.fillTeam(Number(project.id)).catch(() => 0);
    deal.archived = true;
    deal.archivedAt = new Date().toISOString();
    deal.timeline = [
      ...((deal.timeline as unknown[]) || []),
      this.event(`Converted to project #${project.id} (${project.stage}) — card archived`, actor),
    ];
    await this.repo.save(deal);

    // Work done for the lead carries on in the project (still linked to the lead).
    try {
      await this.tasks?.adoptLead(id, project.name);
      await this.boardTasks?.adoptLead(id, Number(project.id));
    } catch (err) {
      this.log.warn(`Could not move ${deal.name}'s tasks onto project ${project.id}: ${(err as Error).message}`);
    }

    this.leadMoved(id, (name) => `${name} became a project`, actor, deal.name);
    return { project, deal };
  }

  // Idempotent: succeeds even if the deal is already gone.
  async remove(id: string) {
    const deal = await this.repo.findOneBy({ id });
    if (deal) await this.repo.remove(deal);
    return { id, deleted: true };
  }
}

/** Initials for the little avatar on a card. */
function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
}

/** Month arithmetic that clamps rather than rolling over (31 Jan + 1mo = 28 Feb). */
function addMonths(from: Date, months: number) {
  const day = from.getDate();
  const out = new Date(from.getTime());
  out.setDate(1);
  out.setMonth(out.getMonth() + months);
  const lastDay = new Date(out.getFullYear(), out.getMonth() + 1, 0).getDate();
  out.setDate(Math.min(day, lastDay));
  return out;
}
