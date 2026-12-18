// CRM & Leads (pipeline) fixtures ported from the Origami v4 prototype (getPipelineData).

/** `at` (ISO) is the real moment; older entries only have `date`, a formatted string. */
export interface TimelineEvent { date: string; at?: string; action: string; role: string; type: 'auto' | 'pc' | 'pm' }

export interface Deal {
  id: string;
  name: string;
  client: string;
  value: string;
  stage: string;
  stageIdx: number;
  assignedRole: string;
  assignee: string;
  assigneeInit: string;
  daysInStage: number;
  nextAction: string;
  nextDue: string;
  source: string;
  status: 'overdue' | 'awaiting_pm' | 'awaiting_client' | 'in_progress' | 'accepted';
  phone: string;
  email: string;
  timeline: TimelineEvent[];
  notes: string;
  /** Set on a hold stage: the date to pick the lead back up. */
  holdUntil?: string;
  /** Off the board, history intact. Only hold and closed stages allow it. */
  archived?: boolean;
  archivedAt?: string;
  /** Set once converted, so the card can leave the board. */
  convertedProjectId?: number | null;
  /** Internal team on this pursuit, keyed by role. */
  roles?: Record<string, string>;
  /** Chases made on this lead. */
  followUps?: unknown[];
  /** When the deal entered its current stage — the response clock. */
  stageEnteredAt?: string;
  /** Set when rejected at Project Fit Review -- which outcome, and (for a
   *  referral) who the lead was handed off to. */
  rejectionType?: 'internal' | 'client' | 'referred';
  rejectionReason?: string;
  /** Why a lost lead was lost (Oct 27 sync): one of LOSS_REASONS; the note is rejectionReason. */
  lossReason?: string;
  /** Why it died, in full (Oct 26 review notes). */
  deadReason?: import('./deadReasons').DeadReason | null;
  /** On hold: who picks it back up. Referred: who monitors it. */
  followUpById?: string;
  followUpByName?: string;
  monitorId?: string;
  monitorName?: string;
  referredToName?: string;
  referredToCompany?: string;
  referredToContact?: string;
}

export interface Stage {
  key: string;
  name: string;
  idx: number;
  owner: string;
  ownerColor: string;
  ownerBg: string;
  /** The stage's own colour, so the board is not two shades of green. */
  color: string;
  colorBg: string;
  isDecision?: boolean;
  isLost?: boolean;
  /** A parking stage that sets a follow-up date. */
  isHold?: boolean;
  holdMonths?: number;
  /** Terminal: off the active funnel, and archivable. */
  isClosed?: boolean;
}

export const STAGES: Stage[] = [
  { key: 'new_lead', name: 'New Lead', idx: 0, owner: 'PC', ownerColor: 'var(--success)', ownerBg: 'var(--c-d2ead3)', color: '#2F6F68', colorBg: '#D6E8E5' },
  { key: 'contact_attempted', name: 'Contact Attempted', idx: 1, owner: 'PC', ownerColor: 'var(--success)', ownerBg: 'var(--c-d2ead3)', color: '#2C7A7B', colorBg: '#D3E9E7' },
  { key: 'initial_questions', name: 'Initial Questions', idx: 2, owner: 'PC', ownerColor: 'var(--success)', ownerBg: 'var(--c-d2ead3)', color: '#2B7A5E', colorBg: '#D2E9DF' },
  { key: 'virtual_ff', name: 'Virtual F2F meeting', idx: 3, owner: 'PC', ownerColor: 'var(--success)', ownerBg: 'var(--c-d2ead3)', color: 'var(--success)', colorBg: 'var(--c-d2ead3)' },
  { key: 'project_fit', name: 'Project Fit Review', idx: 4, owner: 'PM', ownerColor: 'var(--forest)', ownerBg: 'var(--mint)', isDecision: true, color: '#4B7B22', colorBg: '#DEEBCC' },
  { key: 'site_visit', name: 'Schedule Site Visit', idx: 5, owner: 'PC', ownerColor: 'var(--success)', ownerBg: 'var(--c-d2ead3)', color: '#6E7A18', colorBg: '#E6E9C6' },
  { key: 'zoning', name: 'Project Programming', idx: 6, owner: 'PM', ownerColor: 'var(--forest)', ownerBg: 'var(--mint)', color: '#93520F', colorBg: '#F6E0C4' },
  { key: 'proposal', name: 'Proposal Sent', idx: 7, owner: 'PC', ownerColor: 'var(--success)', ownerBg: 'var(--c-d2ead3)', color: '#A34718', colorBg: '#F7DCCC' },
  { key: 'client_approval', name: 'Client Review', idx: 8, owner: 'PM', ownerColor: 'var(--forest)', ownerBg: 'var(--mint)', color: 'var(--success-deep)', colorBg: '#CFE6D6' },
  // Parked leads. Each hold sets a follow-up date so the lead resurfaces
  // instead of going quiet -- see HOLD_MONTHS.
  { key: 'hold_1m', name: 'Hold - 1 Month', idx: 10, owner: 'PC', ownerColor: '#93520F', ownerBg: 'var(--amber-light)', isHold: true, holdMonths: 1, color: '#B07A10', colorBg: '#FBECC4' },
  { key: 'hold_3m', name: 'Hold - 3 Months', idx: 11, owner: 'PC', ownerColor: '#93520F', ownerBg: 'var(--amber-light)', isHold: true, holdMonths: 3, color: '#A96A12', colorBg: '#F9E4C0' },
  { key: 'hold_6m', name: 'Hold - 6 Months', idx: 12, owner: 'PC', ownerColor: '#93520F', ownerBg: 'var(--amber-light)', isHold: true, holdMonths: 6, color: '#A25A14', colorBg: '#F7DCBC' },
  { key: 'hold_12m', name: 'Hold - 12 Months+', idx: 13, owner: 'PC', ownerColor: '#93520F', ownerBg: 'var(--amber-light)', isHold: true, holdMonths: 12, color: '#9B4A16', colorBg: '#F5D4B8' },
  { key: 'cold', name: 'Cold / Lost', idx: 14, owner: 'PC', ownerColor: '#2F6F68', ownerBg: '#D6E8E5', isClosed: true, color: '#4A6C7A', colorBg: '#DCE7EC' },
  { key: 'rejected', name: 'Cancelled / Pass', idx: 15, owner: 'PM', ownerColor: '#8E2E0A', ownerBg: '#F2DFD4', isLost: true, isClosed: true, color: '#8E2E0A', colorBg: '#F2DFD4' },
  // Referred to an external partner, but not a dead lead -- kept off the
  // active funnel like a hold, without a due date attached, until someone
  // closes it out. See REJECTION_STYLE for the matching card badge.
  { key: 'referred_monitoring', name: 'Referred — Monitoring', idx: 16, owner: 'PM', ownerColor: 'var(--forest)', ownerBg: 'var(--mint)', isClosed: true, color: '#3C5C8A', colorBg: '#D8E2F0' },
];

/** The names and owners stages were built with -- renamed stages keep their key (Dec 4). */
export const BASE_STAGE: Record<string, { name: string; owner: 'PC' | 'PM'; ownerColor: string; ownerBg: string }> = Object.fromEntries(STAGES.map((s) => [s.key, { name: s.name, owner: s.owner as 'PC' | 'PM', ownerColor: s.ownerColor, ownerBg: s.ownerBg }]));

export interface WelcomeEmailTemplate { subject: string; intro: string; documentsHeading: string; haveIntro: string; othersHeading: string; othersIntro: string; noneYet: string; definitions: Record<string, string>; moreDocuments: string; closing: string; privacy: string }
export interface PipelineConfig { slaDays: Record<string, number>; stageNames: Record<string, string>; stageOwners: Record<string, 'PC' | 'PM'>; defaultAgenda: string; siteVisitAgenda: string; welcomeEmail: WelcomeEmailTemplate; meetingTexts?: { enabled: boolean; minutes: number } }

/**
 * Dec 4 sync (Edward): stage names and owners set in Settings → CRM stages
 * apply everywhere the stages are shown. Called once the settings load.
 */
export function applyStageConfig(cfg: Pick<PipelineConfig, 'stageNames' | 'stageOwners'> | null | undefined) {
  for (const s of STAGES) {
    const base = BASE_STAGE[s.key];
    s.name = cfg?.stageNames?.[s.key] || base.name;
    const owner = cfg?.stageOwners?.[s.key] || base.owner;
    s.owner = owner;
    s.ownerColor = owner === base.owner ? base.ownerColor : owner === 'PM' ? 'var(--forest)' : 'var(--success)';
    s.ownerBg = owner === base.owner ? base.ownerBg : owner === 'PM' ? 'var(--mint)' : 'var(--c-d2ead3)';
  }
}

export const STAGE_KEYS = ['new_lead', 'contact_attempted', 'initial_questions', 'virtual_ff', 'project_fit', 'site_visit', 'zoning', 'proposal', 'client_approval'];

export const STATUS_STYLES: Record<string, { label: string; bg: string; color: string; dot: string }> = {
  overdue: { label: 'Overdue', bg: '#F2DFD4', color: '#8E2E0A', dot: '#B8410F' },
  awaiting_pm: { label: 'Awaiting PM', bg: 'var(--mint)', color: 'var(--forest)', dot: 'var(--c-245c3a)' },
  awaiting_client: { label: 'Awaiting Client', bg: 'var(--amber-light)', color: '#93520F', dot: '#E39A22' },
  in_progress: { label: 'In Progress', bg: '#D6E8E5', color: '#2F6F68', dot: 'var(--muted)' },
  /** Client just e-signed -- flagged for a person to confirm and convert. */
  accepted: { label: 'Accepted ✓', bg: 'var(--c-d2ead3)', color: 'var(--success-deep)', dot: 'var(--success)' },
};

export const DEALS: Deal[] = [
  { id: 'PL-001', name: 'Palm Jumeirah Villa Renovation', client: 'Al Futtaim Group', value: '$850K', stage: 'zoning', stageIdx: 7, assignedRole: 'PM', assignee: 'Ahmed K.', assigneeInit: 'AK', daysInStage: 3, nextAction: 'Zoning review due', nextDue: 'Jul 26', source: 'Referral', status: 'in_progress', phone: '+971 50 123 4567', email: 'ali@alfuttaim.ae',
    timeline: [
      { date: 'Jul 10', action: 'New lead received via referral', role: 'System', type: 'auto' },
      { date: 'Jul 10', action: 'Assigned to Sara R. (PC)', role: 'PC', type: 'pc' },
      { date: 'Jul 11', action: '1st contact attempted — no answer', role: 'PC', type: 'pc' },
      { date: 'Jul 12', action: '2nd contact attempted — voicemail left', role: 'PC', type: 'pc' },
      { date: 'Jul 13', action: 'Contact made — client interested', role: 'PC', type: 'pc' },
      { date: 'Jul 14', action: 'Initial questions completed — budget $850K, timeline 8 months', role: 'PC', type: 'pc' },
      { date: 'Jul 16', action: 'Site visit scheduled for Jul 18', role: 'PC', type: 'pc' },
      { date: 'Jul 16', action: 'SMS reminder sent to client', role: 'System', type: 'auto' },
      { date: 'Jul 18', action: 'F2F Meet & Greet completed — good fit', role: 'PM', type: 'pm' },
      { date: 'Jul 20', action: 'Zoning Analysis initiated — $500 paid', role: 'PM', type: 'pm' },
      { date: 'Jul 23', action: 'Zoning report under review', role: 'PM', type: 'pm' },
    ],
    notes: 'High-value residential renovation. Client referred by existing client (Downtown Penthouse). Very responsive, clear on budget. Villa is in Palm Jumeirah — zoning should be straightforward.' },
  { id: 'PL-009', name: 'Al Barsha Warehouse Convert', client: 'Nakheel Retail', value: '$540K', stage: 'project_fit', stageIdx: 4, assignedRole: 'PM', assignee: 'Ahmed K.', assigneeInit: 'AK', daysInStage: 2, nextAction: 'PM to approve/reject fit', nextDue: 'Jul 25', source: 'Referral', status: 'awaiting_pm', phone: '+971 50 222 3333', email: 'retail@nakheel.com',
    timeline: [
      { date: 'Jul 16', action: 'Referral received from existing client', role: 'System', type: 'auto' },
      { date: 'Jul 17', action: 'Contact made — warehouse to retail conversion', role: 'PC', type: 'pc' },
      { date: 'Jul 18', action: 'Initial questions — $540K, 10-week timeline, good budget fit', role: 'PC', type: 'pc' },
      { date: 'Jul 21', action: 'Escalated to PM for project fit decision', role: 'System', type: 'auto' },
    ],
    notes: 'Warehouse-to-retail conversion in Al Barsha. Budget is reasonable but scope is complex. PM needs to assess if this fits our current capacity and expertise.' },
  { id: 'PL-002', name: 'DIFC Office Fit-out', client: 'Emirates NBD', value: '$1.2M', stage: 'site_visit', stageIdx: 5, assignedRole: 'PC', assignee: 'Sara R.', assigneeInit: 'SR', daysInStage: 2, nextAction: 'Site visit this Friday', nextDue: 'Jul 25', source: 'Website', status: 'in_progress', phone: '+971 55 987 6543', email: 'procurement@emiratesnbd.com',
    timeline: [
      { date: 'Jul 8', action: 'Web inquiry received', role: 'System', type: 'auto' },
      { date: 'Jul 8', action: 'Auto-assigned to Sara R. (PC)', role: 'System', type: 'auto' },
      { date: 'Jul 9', action: 'Contact made — corporate procurement team', role: 'PC', type: 'pc' },
      { date: 'Jul 10', action: 'Initial questions — budget $1.2M, 12-week timeline', role: 'PC', type: 'pc' },
      { date: 'Jul 21', action: 'Site visit scheduled for Jul 25', role: 'PC', type: 'pc' },
    ],
    notes: 'Corporate fit-out. Procurement team is organized but slow on approvals. Need to prepare scope document before site visit.' },
  { id: 'PL-003', name: 'Silicon Oasis Villa', client: 'Private Client', value: '$450K', stage: 'initial_questions', stageIdx: 2, assignedRole: 'PC', assignee: 'Noor K.', assigneeInit: 'NK', daysInStage: 5, nextAction: 'Complete budget assessment', nextDue: 'Jul 22', source: 'Phone', status: 'overdue', phone: '+971 52 456 7890', email: 'villa.owner@gmail.com',
    timeline: [
      { date: 'Jul 14', action: 'Phone inquiry received', role: 'System', type: 'auto' },
      { date: 'Jul 14', action: 'Assigned to Noor K. (PC)', role: 'System', type: 'auto' },
      { date: 'Jul 15', action: 'Contact made — client wants villa extension', role: 'PC', type: 'pc' },
      { date: 'Jul 18', action: 'Initial questions started — budget unclear', role: 'PC', type: 'pc' },
    ],
    notes: 'Client unsure about budget. Needs guidance on realistic costs for villa extension in Silicon Oasis. Follow up on budget range.' },
  { id: 'PL-004', name: 'Meydan Retail Kiosk', client: 'Azizi Developments', value: '$180K', stage: 'new_lead', stageIdx: 0, assignedRole: 'PC', assignee: 'Unassigned', assigneeInit: '?', daysInStage: 8, nextAction: 'Assign & make first contact', nextDue: 'Jul 17', source: 'In Person', status: 'overdue', phone: '+971 50 111 2222', email: 'leasing@azizi.ae',
    timeline: [{ date: 'Jul 15', action: 'Walk-in inquiry at office', role: 'System', type: 'auto' }],
    notes: 'Small retail kiosk fit-out. Low value but could lead to larger Azizi projects. Needs assignment ASAP.' },
  { id: 'PL-005', name: 'JBR Restaurant Fit-out', client: 'Gates Hospitality', value: '$620K', stage: 'proposal', stageIdx: 8, assignedRole: 'PM', assignee: 'Ahmed K.', assigneeInit: 'AK', daysInStage: 1, nextAction: 'Client review deadline', nextDue: 'Jul 30', source: 'Referral', status: 'awaiting_client', phone: '+971 50 333 4444', email: 'projects@gateshospitality.com',
    timeline: [
      { date: 'Jul 6', action: 'Referral from industry partner', role: 'System', type: 'auto' },
      { date: 'Jul 6', action: 'Assigned to Sara R. (PC)', role: 'System', type: 'auto' },
      { date: 'Jul 7', action: 'Contact made — urgent timeline', role: 'PC', type: 'pc' },
      { date: 'Jul 8', action: 'Initial questions — F&B fit-out, 8 weeks', role: 'PC', type: 'pc' },
      { date: 'Jul 10', action: 'Site visit completed', role: 'PC', type: 'pc' },
      { date: 'Jul 12', action: 'F2F with Gates Hospitality management', role: 'PM', type: 'pm' },
      { date: 'Jul 15', action: 'Zoning approved — no issues', role: 'PM', type: 'pm' },
      { date: 'Jul 22', action: 'Proposal sent — $620K, 8-week delivery', role: 'PM', type: 'pm' },
    ],
    notes: 'Restaurant fit-out in JBR. Client wants fast turnaround. Proposal sent within 48 hrs of ZA approval. Awaiting client sign-off.' },
  { id: 'PL-006', name: 'Downtown Penthouse Remodel', client: 'Private Client', value: '$1.5M', stage: 'client_approval', stageIdx: 9, assignedRole: 'PM', assignee: 'Ahmed K.', assigneeInit: 'AK', daysInStage: 4, nextAction: 'Follow up on approval', nextDue: 'Jul 28', source: 'Website', status: 'awaiting_client', phone: '+971 55 999 8888', email: 'client.private@outlook.com',
    timeline: [
      { date: 'Jun 28', action: 'Web inquiry received', role: 'System', type: 'auto' },
      { date: 'Jun 29', action: 'Contact made — high-value residential', role: 'PC', type: 'pc' },
      { date: 'Jul 1', action: 'Initial questions — $1.5M budget', role: 'PC', type: 'pc' },
      { date: 'Jul 3', action: 'Site visit — penthouse inspection', role: 'PC', type: 'pc' },
      { date: 'Jul 5', action: 'F2F completed — client aligned on scope', role: 'PM', type: 'pm' },
      { date: 'Jul 8', action: 'Zoning approved', role: 'PM', type: 'pm' },
      { date: 'Jul 12', action: 'Proposal sent — full remodel package', role: 'PM', type: 'pm' },
      { date: 'Jul 19', action: 'Client requested minor revisions', role: 'System', type: 'auto' },
      { date: 'Jul 20', action: 'Revised proposal sent', role: 'PM', type: 'pm' },
    ],
    notes: 'Premium project. Client is detail-oriented, wants luxury finishes. Revised proposal addresses kitchen layout change. Expecting approval this week.' },
  { id: 'PL-007', name: 'Business Bay Tower Lobby', client: 'Damac Properties', value: '$2.1M', stage: 'contact_attempted', stageIdx: 1, assignedRole: 'PC', assignee: 'Sara R.', assigneeInit: 'SR', daysInStage: 2, nextAction: '2nd contact attempt', nextDue: 'Jul 24', source: 'Website', status: 'in_progress', phone: '+971 50 555 6666', email: 'facilities@damac.com',
    timeline: [
      { date: 'Jul 21', action: 'Web inquiry — lobby renovation', role: 'System', type: 'auto' },
      { date: 'Jul 21', action: 'Assigned to Sara R. (PC)', role: 'System', type: 'auto' },
      { date: 'Jul 22', action: '1st contact — no answer', role: 'PC', type: 'pc' },
    ],
    notes: 'Large corporate lobby renovation. Damac facilities team. High value, need to connect soon.' },
  { id: 'PL-008', name: 'Marina Walk Café', client: 'Coffee Planet', value: '$320K', stage: 'zoning', stageIdx: 6, assignedRole: 'PM', assignee: 'Ahmed K.', assigneeInit: 'AK', daysInStage: 1, nextAction: 'Schedule zoning analysis', nextDue: 'Jul 25', source: 'Phone', status: 'awaiting_pm', phone: '+971 50 777 8888', email: 'expansion@coffeeplanet.ae',
    timeline: [
      { date: 'Jul 10', action: 'Phone inquiry received', role: 'System', type: 'auto' },
      { date: 'Jul 10', action: 'Contact made — café fit-out', role: 'PC', type: 'pc' },
      { date: 'Jul 12', action: 'Initial questions — $320K, 6 weeks', role: 'PC', type: 'pc' },
      { date: 'Jul 15', action: 'Site visit completed', role: 'PC', type: 'pc' },
      { date: 'Jul 22', action: 'F2F completed — positive meeting', role: 'PM', type: 'pm' },
    ],
    notes: 'Café fit-out for Coffee Planet expansion. Good meeting, client wants to proceed quickly. Need to initiate ZA.' },
];

/**
 * Stages that do not apply to a delivery method.
 *
 * Build Only means the design already exists and the client is not going
 * through the full process, so the design-fit and zoning steps have nothing to
 * review — a BO lead reaching them is a mistake, not a shortcut.
 */
/** Stages taken out of the funnel. Deals on one are moved forward on boot. */
export const RETIRED_STAGE_KEYS = ['f2f', 'rfp'];

/**
 * The stage a lead goes back to with "← Back": the nearest earlier active stage
 * its delivery method allows. Null at the first stage, and for leads on hold or
 * closed (those are brought back from their own controls).
 */
export function previousStage(stageIdx: number, blocked: (key: string) => boolean = () => false): { key: string; idx: number; name: string } | null {
  if (stageIdx <= 0 || stageIdx >= STAGE_KEYS.length) return null;
  for (let i = stageIdx - 1; i >= 0; i -= 1) {
    const key = STAGE_KEYS[i];
    if (!blocked(key)) return { key, idx: i, name: STAGES.find((s) => s.key === key)?.name || key };
  }
  return null;
}

export const BLOCKED_STAGES_BY_DELIVERY: Record<string, string[]> = {
  BO: ['virtual_ff', 'project_fit', 'zoning'],
};

/** The code inside a stored contract type, e.g. "Build Only (BO)" -> "BO". */
export function deliveryCode(contractType?: string): string {
  const match = /\(([A-Z]{2,3})\)\s*$/.exec((contractType || '').trim());
  return match ? match[1] : '';
}

/** Whether a delivery method bars a lead from a stage. */
export function stageBlockedFor(contractType: string | undefined, stageKey: string): boolean {
  return (BLOCKED_STAGES_BY_DELIVERY[deliveryCode(contractType)] || []).includes(stageKey);
}

/**
 * How long a lead may sit in a stage before it needs chasing, in days.
 *
 * A new lead gets one day — leaving a fresh enquiry longer than that is how
 * they go cold. Later stages depend on other people, so they get more room.
 * Overridable per stage in Settings; these are only the starting values.
 */
export const DEFAULT_SLA_DAYS: Record<string, number> = {
  new_lead: 1,
  contact_attempted: 2,
  initial_questions: 3,
  virtual_ff: 5,
  project_fit: 3,
  site_visit: 5,
  zoning: 7,
  proposal: 7,
  client_approval: 10,
};

/** Stages with no target: parked and closed work is not being chased. */
export const slaExempt = (stage?: Stage) => !!stage && (!!stage.isHold || !!stage.isClosed);

export interface SlaState {
  /** Days allowed in this stage. */
  days: number;
  /** Negative once the target has passed. */
  hoursLeft: number;
  overdue: boolean;
  /** Within the last quarter of the window. */
  dueSoon: boolean;
  label: string;
}

/**
 * Time left before this card needs attention.
 *
 * Returns null when the stage has no target, or the clock has not started.
 */
export function slaState(
  deal: { stage: string; stageEnteredAt?: string; daysInStage?: number },
  slaDays: Record<string, number>,
  stage?: Stage,
): SlaState | null {
  if (slaExempt(stage)) return null;
  const days = slaDays[deal.stage];
  if (!days || days <= 0) return null;

  // Fall back to the age the card already carries if the clock is missing.
  const startedMs = deal.stageEnteredAt
    ? Date.parse(deal.stageEnteredAt)
    : Date.now() - (Number(deal.daysInStage) || 0) * 86400000;
  if (Number.isNaN(startedMs)) return null;

  const hoursLeft = (startedMs + days * 86400000 - Date.now()) / 3600000;
  const overdue = hoursLeft < 0;
  const over = Math.abs(hoursLeft);
  const label = overdue
    ? (over >= 24 ? `${Math.floor(over / 24)}d over` : `${Math.max(1, Math.floor(over))}h over`)
    : (hoursLeft >= 24 ? `${Math.floor(hoursLeft / 24)}d left` : `${Math.max(1, Math.ceil(hoursLeft))}h left`);

  return { days, hoursLeft, overdue, dueSoon: !overdue && hoursLeft <= days * 24 * 0.25, label };
}

/** Why a lead was lost -- asked on Cold / Lost and when the client passes; feeds marketing and training. Mirrors backend pipeline/dead-leads.ts. */
export const LOSS_REASONS = ['Value proposition', 'Experience', 'Trust', 'Quality', 'Timeline', 'Other'] as const;

// ---------------------------------------------------------------- Dec 4 sync: stage days and the proposal date
const DAY_MS = 86400000;
/** The stage a "Moved to <name>" timeline entry points at -- by today's name or the one it had when written. */
function stageByName(name: string) {
  const n = name.trim().toLowerCase();
  return STAGES.find((s) => s.name.toLowerCase() === n || BASE_STAGE[s.key]?.name.toLowerCase() === n) || null;
}

/**
 * How long the lead spent in each stage, from its timeline ("Moved to …"
 * entries), the current stage counted to now. A stage visited twice adds up.
 */
export function stageDays(deal: Pick<Deal, 'stage' | 'timeline'> & { stageEnteredAt?: string }, now = Date.now()): Record<string, number> {
  const events = (deal.timeline || []).filter((e) => e.at && !Number.isNaN(Date.parse(e.at))).sort((a, b) => Date.parse(a.at!) - Date.parse(b.at!));
  const out: Record<string, number> = {};
  if (!events.length) {
    if (deal.stageEnteredAt) out[deal.stage] = Math.max(0, (now - Date.parse(deal.stageEnteredAt)) / DAY_MS);
    return out;
  }
  let cur = 'new_lead'; let since = Date.parse(events[0].at!);
  for (const e of events) {
    const m = /^Moved to (.+?)(?: — .*)?$/.exec(e.action || '');
    const to = m ? stageByName(m[1]) : null;
    if (!to) continue;
    const at = Date.parse(e.at!);
    out[cur] = (out[cur] || 0) + Math.max(0, (at - since) / DAY_MS);
    cur = to.key; since = at;
  }
  // The card is where it is (a move made before timelines existed): count from its own clock.
  if (cur !== deal.stage) { cur = deal.stage; since = deal.stageEnteredAt ? Date.parse(deal.stageEnteredAt) : since; }
  out[cur] = (out[cur] || 0) + Math.max(0, (now - since) / DAY_MS);
  return out;
}

/** Days as Edward reads them: "1 day", "8 days" (part days round up once past a few hours). */
export const dayCount = (d: number) => Math.max(d < 0.15 ? 0 : 1, Math.round(d));

/**
 * The proposal date (Dec 4 sync, Edward): planned = when the lead came in +
 * every stage's target up to Proposal Sent; trending = today + what's left of
 * the current stage's target (none if already late) + the targets ahead.
 * Trending after planned → behind, shown red.
 */
export function proposalDates(deal: Pick<Deal, 'stage' | 'timeline'> & { stageEnteredAt?: string; createdAt?: string }, slaDays: Record<string, number>, now = Date.now()) {
  const order = STAGE_KEYS;
  const pIdx = order.indexOf('proposal');
  const started = Date.parse((deal.timeline || []).map((e) => e.at).filter(Boolean).sort()[0] || deal.createdAt || deal.stageEnteredAt || '');
  if (Number.isNaN(started) || pIdx < 0) return null;
  const target = (k: string) => Number(slaDays[k]) || 0;
  const planned = started + order.slice(0, pIdx).reduce((n, k) => n + target(k), 0) * DAY_MS;
  const curIdx = order.indexOf(deal.stage);
  if (curIdx < 0) return { planned, trending: null as number | null, behind: false, reached: false };
  if (curIdx >= pIdx) {
    const at = (deal.timeline || []).filter((e) => /^Moved to /.test(e.action || '') && stageByName(e.action.replace(/^Moved to /, '').replace(/ — .*$/, ''))?.key === 'proposal').map((e) => Date.parse(e.at || '')).filter((x) => !Number.isNaN(x)).pop();
    const reachedAt = at ?? now;
    return { planned, trending: reachedAt, behind: reachedAt - planned > DAY_MS / 2, reached: true };
  }
  const inStage = stageDays(deal, now)[deal.stage] || 0;
  const left = Math.max(0, target(deal.stage) - inStage);
  const trending = now + (left + order.slice(curIdx + 1, pIdx).reduce((n, k) => n + target(k), 0)) * DAY_MS;
  return { planned, trending, behind: trending - planned > DAY_MS / 2, reached: false };
}

/** Dec 10: an open deal -- not archived, not closed, not on hold. The CRM's Active Deals and the dashboard's Live leads both count these. */
export function isOpenDeal(d: { stage?: string; archived?: unknown }): boolean {
  const st = STAGES.find((s) => s.key === d.stage);
  return !d.archived && !st?.isClosed && !st?.isHold;
}
