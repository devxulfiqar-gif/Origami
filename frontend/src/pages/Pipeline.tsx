import { ContactEmail } from '../components/ContactEmail';
import { ButtonBar } from '../components/ButtonBar';
import { LinkedMail } from '../components/LinkedMail';
import { stageLabel } from '../data/projects';
import { createContext, useContext, useState, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { NOT_APPLICABLE as NA_VALUE, isAnswered as intakeAnswered, isNA, missingIntake } from '../data/leadIntake';
import { AllFiles } from '../components/AllFiles';
import { ClientWelcomeCard, LeadFilesTab, LeadStageFiles, useLeadFiles } from '../components/LeadFiles';
import { EmailLink, MapLink, PhoneLink } from '../components/ContactLinks';
import { ClampText } from '../components/ClampText';
import { SaveBar, mergeSaved, useAutosave } from '../autosave';
import { ClientBackgroundPanel, CLIENT_FACTS, type ClientBackground } from '../components/ClientBackgroundPanel';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { askDeadReason } from '../components/DeadReasonDialog';
import { askPerson } from '../components/AskPerson';
import { ClientScore } from '../components/ClientScore';
import { LeadFullDetails } from '../components/LeadFullDetails';
import { deadReasonLabels, type DeadKind, type DeadReason } from '../data/deadReasons';
import { STAGES, STAGE_KEYS, STATUS_STYLES, type Deal, stageBlockedFor, deliveryCode, DEFAULT_SLA_DAYS, slaState, slaExempt, previousStage, applyStageConfig, stageDays, dayCount, proposalDates, isOpenDeal } from '../data/pipeline';
import { PROJECT_TYPES, PROJECT_TYPE_GROUPS, projectTypeLabel, projectTypePatch, findProjectType, appendScope, CONTRACT_TYPES, contractTypeLabel, findContractType } from '../data/projectTypes';
import { RoleAssignments } from '../components/RoleAssignments';
import { ConvertLeadDialog } from '../components/ConvertLeadDialog';
import { OtherDetail } from '../components/OtherDetail';
import { ContactMethodMatrix } from '../components/ContactMethodMatrix';
import { countyForCity, regionForCounty, REGION_BY_COUNTY, type Region } from '../data/californiaCounties';
import { type Address, blankAddress } from '../data/personProfile';
import { ContactsDirectory } from '../components/ContactsDirectory';
import { FollowUpPanel, type FollowUp } from '../components/FollowUpPanel';
import { seedContactsFromLead, CONTACT_ROLES, type LeadContact } from '../data/leadContacts';
import { LEAD_DROPDOWN_OPTIONS, composeLeadName, splitLeadName, optionsWith, isReferralSource, isEventSource, sourceDetailLabel, primaryContactMethod, contactMatrixSummary } from '../data/leads';
import { US_COUNTIES, US_CITIES } from '../data/usGeo';
import { type ScoringCriterion, scoreFor, totalPossible } from '../data/scoring';
import { useWindowWidth } from '../useWindowWidth';
import { useApp } from '../AppContext';
import { CHANGE_DOT, NEW_DOT, isNewChange, markSeen, readSeen } from '../data/changeDots';
import { api, persist } from '../api';
import { leadStamp, noteLeadStamp, saveLeadWithAudit } from '../data/leadAudit';
import { ProjectProgram } from './ProjectProgram';
import { buildPrefill } from '../data/projectProgram';
import { ProposalPanel } from '../components/ProposalPanel';
import { DealTasksPanel } from '../components/DealTasksPanel';
import { NewTaskDrawer } from '../components/NewTaskDrawer';
import { SiteVisitGuests } from '../components/SiteVisitGuests';
import { TextClient } from '../components/TextClient';
import { inviteGuests, siteVisitDescription, zoningSections, type Guest } from '../data/siteVisitInvite';
import { Skeleton } from '../components/Skeleton';
import { localISO, todayISO } from '../data/localDate';

const BG = 'var(--font-display)';
const OPT = LEAD_DROPDOWN_OPTIONS;

type Override = Partial<Pick<Deal, 'stage' | 'stageIdx' | 'daysInStage' | 'status'>>;

interface LeadNote { id: string; text: string; stageName: string; date: string; at?: string; by?: string; editedAt?: string }
/** When a note was written: its timestamp, or (older notes) the Date.now() in its id. */
const noteTime = (n: LeadNote) => (n.at ? Date.parse(n.at) : Number(n.id) || 0);
const newestFirst = (notes: LeadNote[]) => [...notes].sort((a, b) => noteTime(b) - noteTime(a));
/** "2150 Monterey Rd, Unit B, San Jose, 95112" -- the same one-line address the project carries. */
const leadAddress = (ld?: { projectStreetAddress?: string; projectStreetName?: string; projectAddress2?: string; projectCity?: string; projectZipCode?: string } | null) => {
  // "N/A" is how the intake marks a question that doesn't apply -- not part of an address.
  const clean = (v?: string) => { const t = (v || '').trim(); return /^(n\/?a|none|-+|—)$/i.test(t) ? '' : t; };
  const num = clean(ld?.projectStreetAddress); const street = clean(ld?.projectStreetName);
  const line1 = num && street && !num.toLowerCase().includes(street.toLowerCase()) ? `${num} ${street}` : num || street;
  return line1 ? [line1, ld?.projectAddress2, ld?.projectCity, ld?.projectZipCode].map(clean).filter(Boolean).join(', ') : '';
};
/** The project-address fields a "same as project" mailing address follows. */
const PROJECT_ADDRESS_KEYS = ['projectStreetAddress', 'projectStreetName', 'projectAddress2', 'projectCity', 'projectZipCode', 'countyLocation'];
/** The business mailing address as a copy of the project address. */
const mailingFromProject = (l: { projectStreetAddress?: string; projectStreetName?: string; projectAddress2?: string; projectCity?: string; projectZipCode?: string; countyLocation?: string }): Address => {
  const clean = (v?: string) => { const t = (v || '').trim(); return /^(n\/?a|none|-+|—)$/i.test(t) ? '' : t; };
  return {
    ...blankAddress(),
    street: [clean(l.projectStreetAddress), clean(l.projectStreetName)].filter(Boolean).join(' '),
    unit: clean(l.projectAddress2), city: clean(l.projectCity), state: 'CA', zip: clean(l.projectZipCode), county: clean(l.countyLocation),
    sameAsProject: true,
  };
};
/** The saved lead wins over what's in memory -- unless the in-memory copy was saved more recently. */
const newerLead = <T extends { updatedAt?: string }>(server: T, local?: T): T =>
  local?.updatedAt && server.updatedAt && local.updatedAt > server.updatedAt ? local : server;
const DOT = '·';



/**
 * A contact beyond the primary one, on the same lead.
 *
 * Same columns as the primary contact in section 1 -- there is no cap on how
 * many a lead can have, unlike the old fixed "second contact" fields this
 * replaces.
 */
interface AdditionalContact {
  id: string; firstName: string; lastName: string; goByName: string; pronouns: string;
  /** Their relationship to the lead: Spouse, Partner, Business Partner, ... (Oct 27: spouse and partner kept apart). */
  relationship?: string;
  namePronunciation: string; phone: string; email: string; preferredContactMethod: string;
  /** Same Primary/Secondary/No matrix as the primary contact; preferredContactMethod is derived from it. */
  preferredContactMatrix?: Record<string, string>;
  /** Owner's Rep, Contract Authority, Approver, etc. -- same codes as the Contacts tab's Roles picker. */
  roles?: string[];
  /** The same role-per-row table as the primary contact, scoped to this contact -- folded into `roles` at submit. */
  roleAssignments?: Record<string, { sameAsPrimary: boolean; name: string }>;
}
const blankAdditionalContact = (): AdditionalContact => ({
  id: 'AC-' + Math.random().toString(36).slice(2, 9),
  firstName: '', lastName: '', goByName: '', pronouns: '', namePronunciation: '', phone: '', email: '', preferredContactMethod: '', preferredContactMatrix: {}, roles: [], roleAssignments: {},
});

/** An ad-hoc label/value pair, for something a section's fixed fields don't cover. */
interface CustomField { id: string; label: string; value: string }
const blankCustomField = (): CustomField => ({ id: 'CF-' + Math.random().toString(36).slice(2, 9), label: '', value: '' });

interface NewLead {
  leadName: string;
  /** The business/entity this lead represents, distinct from the contact person's name. */
  businessName?: string;
  website?: string;
  /** Set on every successful load/save; sent back as expectedUpdatedAt to guard the next save. */
  updatedAt?: string;
  firstName: string; lastName: string; goByName: string; pronouns: string;
  namePronunciation: string; phone: string; email: string;
  primaryPointOfContact: string; secondPointOfContact: string; nameOfSecondContact: string;
  phoneOfSecondContact: string; emailOfSecondContact: string; relationshipOfSecondContact: string;
  preferredContactMatrix?: Record<string, string>;
  additionalContacts?: AdditionalContact[];
  /** Roles the primary contact holds beyond just being the primary contact -- e.g. also the Owner, also the Approver. */
  primaryContactRoles?: string[];
  /**
   * One row per role (Owner's Rep, Contract Authority, ...): either it's the
   * primary contact wearing that hat too, or it's someone else, named here.
   * Folded into primaryContactRoles / additionalContacts at submit time --
   * see withRoleAssignments -- so storage never changes shape.
   */
  roleAssignments?: Record<string, { sameAsPrimary: boolean; name: string }>;
  // Every section carries its own notes and ad-hoc fields, keyed by the
  // section's key (below) rather than its numbered title -- a section
  // getting renumbered or renamed must not orphan what was written here.
  sectionNotes?: Record<string, string>;
  sectionCustomFields?: Record<string, CustomField[]>;
  /** 'video' (Google Meet) or 'phone' (no video, no location, just a call). */
  meetingType?: string;
  meetingAgenda?: string;
  meetingEventId?: string;
  rescheduleRequest?: { kind: 'meeting' | 'site'; times: string[]; note: string; at: string } | null;
  siteVisitEventId?: string;
  preferredContactMethodOfSecondContact: string; pronounsOfSecondContact: string;
  leadSourceReferrerName: string; leadSourceReferrerPhone: string; leadSourceEventDetail: string;
  otherDetails?: Record<string, string>;
  decisionMakers: string; preferredContactMethod: string; leadSource: string;
  projectStreetAddress: string; projectStreetName: string; projectCity: string; projectZipCode: string;
  projectAddress2: string; occupancyStatus: string; countyLocation: string; hasHOA: string; propertyType: string; potentialProjectType: string; contractType: string; homeworkCompleted: string[];
  // The client's mailing address -- distinct from the project site above.
  // Keyed by ADDRESS_KINDS entries ('businessMailing', optionally 'billing'
  // for a third address); same Address shape People already uses.
  addresses?: Record<string, Address>;
  projectVision: string; reasonForProject: string; budgetPosition: string; fundingStatus: string;
  desiredStart: string; expectedDuration: string; designDuration: string; constructionDuration: string; expectedLengthOfOwnership: string; clientPersonality: string;
  zoningImages?: string; // JSON string of [{name,dataUrl}]
  zoningAnalysis?: string; // JSON string of the Zoning Code Analysis field map
}

// Structured Zoning Code Analysis form (rendered on the Zoning Analysis stage).
const GIS_HINT = 'Research in the GIS (Geographic Information Services) for the corresponding County';
const APN_HINT = "Research the Zoning Information in the City's Website using the APN as reference";
const SETBACK_HINT = "Determined by the Zoning District; the city's Zoning Code should define the setbacks";
type ZAField = { key?: string; label: string; hint?: string; heading?: boolean; options?: string[] };
const ZONING_FORM: { title: string; fields: ZAField[] }[] = [
  { title: 'Jurisdiction of Authority', fields: [
    { key: 'county', label: 'County', hint: GIS_HINT, options: US_COUNTIES },
    { key: 'city', label: 'City', hint: GIS_HINT, options: US_CITIES },
    { key: 'hoa', label: 'Homeowners Association', hint: GIS_HINT },
    { key: 'waterDistrict', label: 'Water District', hint: GIS_HINT },
    { key: 'sanitaryDistrict', label: 'Sanitary District', hint: GIS_HINT },
    { key: 'fireDistrict', label: 'Fire District', hint: GIS_HINT },
    { key: 'schoolDistrict', label: 'School District', hint: GIS_HINT },
    { key: 'electricityPurveyor', label: 'Electricity Purveyor', hint: GIS_HINT },
    { key: 'gasPurveyor', label: 'Gas Purveyor', hint: GIS_HINT },
  ] },
  { title: 'Zoning Analysis', fields: [
    { key: 'generalPlan', label: 'General Plan', hint: APN_HINT },
    { key: 'zoningDistrict', label: 'Zoning District', hint: APN_HINT + '. Ex: R-1' },
    { key: 'precisePlan', label: 'Precise Plan' },
    { key: 'historic', label: 'Historic' },
    { key: 'neighborhood', label: 'Neighborhood' },
  ] },
  { title: 'Building Envelope Limitation', fields: [
    { key: 'belLotCoverage', label: 'Lot Coverage Limitation' },
    { key: 'belFloorArea', label: 'Floor Area Limitation' },
    { heading: true, label: 'Setbacks' },
    { key: 'belFront', label: 'Front', hint: SETBACK_HINT },
    { key: 'belRear', label: 'Rear', hint: SETBACK_HINT },
    { key: 'belSide', label: 'Side', hint: SETBACK_HINT },
    { key: 'belStreetSide', label: 'Street Side', hint: SETBACK_HINT },
    { key: 'belHeight', label: 'Height', hint: SETBACK_HINT },
    { key: 'belDaylightPlane', label: 'DayLight Plane', hint: SETBACK_HINT },
    { key: 'belParking', label: 'Parking', hint: SETBACK_HINT },
  ] },
  { title: 'Accessory Dwelling Unit (ADU) Limitation', fields: [
    { key: 'aduFloorArea', label: 'Floor Area Limitation' },
    { heading: true, label: 'Setbacks' },
    { key: 'aduFront', label: 'Front', hint: SETBACK_HINT },
    { key: 'aduRear', label: 'Rear', hint: SETBACK_HINT },
    { key: 'aduSide', label: 'Side', hint: SETBACK_HINT },
    { key: 'aduHeight', label: 'Height', hint: SETBACK_HINT },
  ] },
];
const BLANK_LEAD: NewLead = {
  leadName: '', businessName: '', website: '', firstName: '', lastName: '', goByName: '', pronouns: '',
  namePronunciation: '', phone: '', email: '',
  additionalContacts: [],
  primaryContactRoles: ['PC'],
  roleAssignments: {},
  sectionNotes: {}, sectionCustomFields: {},
  primaryPointOfContact: '', secondPointOfContact: '', nameOfSecondContact: '',
  phoneOfSecondContact: '', emailOfSecondContact: '', relationshipOfSecondContact: '',
  preferredContactMatrix: {},
  preferredContactMethodOfSecondContact: '', pronounsOfSecondContact: '',
  leadSourceReferrerName: '', leadSourceReferrerPhone: '', leadSourceEventDetail: '',
  otherDetails: {},
  decisionMakers: '', preferredContactMethod: '', leadSource: '',
  projectStreetAddress: '', projectStreetName: '', projectCity: '', projectZipCode: '',
  projectAddress2: '', occupancyStatus: '', countyLocation: '', hasHOA: 'No', propertyType: '', potentialProjectType: '', contractType: '', homeworkCompleted: [],
  addresses: {},
  projectVision: '', reasonForProject: '', budgetPosition: '', fundingStatus: '',
  desiredStart: '', expectedDuration: '', designDuration: '', constructionDuration: '', expectedLengthOfOwnership: '', clientPersonality: '',
};

/** A hold whose follow-up date has arrived — time to touch base. */
/** Colour per delivery method, so the codes read apart at card size. */
const DELIVERY_STYLE: Record<string, { bg: string; c: string }> = {
  DO: { bg: '#E4DCF7', c: '#5B2BC9' },   // Design Only
  BO: { bg: '#D6E8E5', c: '#2F6F68' },   // Build Only
  DB: { bg: 'var(--c-d2ead3)', c: 'var(--success-deep)' },   // Design Build
  PDB: { bg: 'var(--amber-light)', c: '#93520F' },  // Progressive Design Build
};

const holdDue = (holdUntil?: string) => !!holdUntil && holdUntil <= todayISO();

/** Starting point for a scheduled meeting's agenda -- standardized per the
 *  team's request, but always editable before or after scheduling. */
const DEFAULT_MEETING_AGENDA = '5-minute introductions, then a walkthrough of the project and next steps.'; // until Settings → CRM stages loads

/** The active pipeline, excluding hold/closed terminal stages -- used to
 *  label the end of the mini progress bar without hardcoding a stage name
 *  that can drift out of date when stages are added or removed. */
const ACTIVE_STAGES = STAGES.filter((s) => !s.isHold && !s.isClosed);
/** Nov 28 deck (slide 18): each details section's Edit opens the lead form on its own step. */
const SECTION_TAB: Record<string, number> = { contact: 1, source: 2, location: 3, project: 4, budget: 5, clientProfile: 6 };
/** Dec 4 sync: the client's own sections of Full Details, shown on the Client tab instead. */
const CLIENT_SECTIONS = ['contact', 'clientProfile'];

/** The three ways a Project Fit Review rejection can go, each its own color so
 *  a "we said no" card reads differently from a "referred elsewhere" one. */
const REJECTION_STYLE: Record<string, { bg: string; c: string; label: (d: Deal) => string }> = {
  internal: { bg: '#F2DFD4', c: '#8E2E0A', label: (d) => `We passed${d.lossReason ? ` — ${d.lossReason}` : ''}` },
  client: { bg: '#F6E0C4', c: '#93520F', label: (d) => `Cancelled${d.lossReason ? ` — ${d.lossReason}` : ''}` },
  lost: { bg: '#DCE7EC', c: '#4A6C7A', label: (d) => `${d.deadReason?.kind === 'cold' ? 'Cold' : 'Lost'} — ${d.lossReason || 'no reason'}` },
  referred: { bg: '#D8E2F0', c: '#3C5C8A', label: (d) => `Referred to ${d.referredToName || 'contact'}` },
};

/** The outcome badge a card carries: a rejection outcome, or a Cold / Lost reason. */
const outcomeOf = (d: Deal) => d.rejectionType || (d.lossReason ? 'lost' : '');


/** Canonical index for a stage key, so no call site hardcodes a number. */
const stageIndex = (key: string) => STAGES.findIndex((s) => s.key === key);

// A real "22 Sept 2026, 18:43" stamp -- used for both timeline events and
// notes, so the Audit Trail can sort the two together by actual time instead
// of a note's literal "Today" always sorting above (or below) real dates.
const fmtWhen = () => new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Clamps rather than rolling over: 31 Jan + 1 month is 28 Feb, not 3 Mar. */
function addMonths(from: Date, months: number) {
  const day = from.getDate();
  const out = new Date(from.getTime());
  out.setDate(1);
  out.setMonth(out.getMonth() + months);
  const lastDay = new Date(out.getFullYear(), out.getMonth() + 1, 0).getDate();
  out.setDate(Math.min(day, lastDay));
  return out;
}

const baseLead = (deal: Deal): NewLead => ({ ...BLANK_LEAD, leadName: deal.name, ...splitLeadName(deal.name), phone: deal.phone, email: deal.email, leadSource: deal.source || '', projectVision: deal.notes || '' });

/**
 * Folds every role-per-row table on the form -- the primary contact's, and
 * each additional contact's own -- into the existing primaryContactRoles /
 * additionalContacts shape, so nothing about storage has to change for this
 * to work. Run once, at submit.
 */
function withRoleAssignments(nl: NewLead): NewLead {
  const primaryExtra: string[] = [];
  // Keyed by lowercased full name -- a role named for someone already
  // captured elsewhere on the form merges onto that person instead of
  // spawning a duplicate.
  const byName = new Map<string, string[]>();
  const contacts = nl.additionalContacts || [];
  const nameOf = (c: { firstName: string; lastName: string; goByName?: string }) =>
    ([c.firstName, c.lastName].filter(Boolean).join(' ') || c.goByName || '').trim().toLowerCase();

  const collect = (assignments: Record<string, { sameAsPrimary: boolean; name: string }> | undefined, ownName: string, ownExtra: string[]) => {
    for (const [code, a] of Object.entries(assignments || {})) {
      if (!a) continue;
      if (a.sameAsPrimary) ownExtra.push(code);
      else if (a.name?.trim()) {
        const key = a.name.trim();
        // Naming yourself is the same as checking "Same as [you]".
        if (key.toLowerCase() === ownName) ownExtra.push(code);
        else byName.set(key, [...(byName.get(key) || []), code]);
      }
    }
  };

  collect(nl.roleAssignments, '', primaryExtra);
  const contactExtras = new Map<string, string[]>();
  for (const c of contacts) {
    const extra: string[] = [];
    collect(c.roleAssignments, nameOf(c), extra);
    if (extra.length) contactExtras.set(c.id, extra);
  }

  if (!primaryExtra.length && !byName.size && !contactExtras.size) return nl;

  let nextContacts = contacts.map((c) => {
    const extra = contactExtras.get(c.id);
    return extra?.length ? { ...c, roles: Array.from(new Set([...(c.roles || []), ...extra])) } : c;
  });
  for (const [name, roles] of byName) {
    const idx = nextContacts.findIndex((c) => nameOf(c) === name.toLowerCase());
    if (idx >= 0) {
      const existing = nextContacts[idx];
      nextContacts = nextContacts.map((c, i) => (i === idx ? { ...existing, roles: Array.from(new Set([...(existing.roles || []), ...roles])) } : c));
    } else {
      const parts = name.split(/\s+/);
      nextContacts = [...nextContacts, { ...blankAdditionalContact(), firstName: parts[0] || '', lastName: parts.slice(1).join(' '), roles }];
    }
  }
  return {
    ...nl,
    primaryContactRoles: Array.from(new Set([...(nl.primaryContactRoles || ['PC']), ...primaryExtra])),
    additionalContacts: nextContacts,
  };
}

type FieldKind = 'text' | 'tel' | 'email' | 'select' | 'textarea' | 'pills' | 'checkbox' | 'matrix';
interface FieldSpec {
  key: keyof NewLead; label: string; kind: FieldKind;
  optKey?: keyof typeof LEAD_DROPDOWN_OPTIONS; ph?: string;
  /** Shown only when this holds. A hidden field is not required either. */
  when?: (lead: NewLead) => boolean;
}
/**
 * `gate` marks a section that only applies in some cases — it starts collapsed
 * unless the gating field says otherwise, so nobody scrolls past a block of
 * empty inputs for a second contact that doesn't exist.
 */
/** Recorded when a question genuinely doesn't apply to this lead. */
const NOT_APPLICABLE = 'N/A';

/** A question counts as answered once it holds anything, N/A included. */
const isAnswered = (v: unknown): boolean =>
  Array.isArray(v) ? v.length > 0 : String(v ?? '').trim().length > 0;

const LEAD_SECTIONS: { key: string; title: string; fields: FieldSpec[]; gate?: { key: string; value: string; emptyLabel: string } }[] = [
  { key: 'contact', title: '1. Contact', fields: [
    { key: 'firstName', label: 'First Name *', kind: 'text', ph: 'First name' },
    { key: 'lastName', label: 'Last Name *', kind: 'text', ph: 'Last name' },
    { key: 'goByName', label: 'Go-By Name', kind: 'text', ph: 'What they prefer to be called' },
    { key: 'leadName', label: 'Lead Name', kind: 'text', ph: 'e.g. a representative or business name' },
    { key: 'pronouns', label: 'Pronouns', kind: 'select', optKey: 'pronouns' },
    { key: 'namePronunciation', label: 'Name Pronunciation', kind: 'text', ph: 'e.g. Mah-REE-ah' },
    { key: 'phone', label: 'Phone *', kind: 'tel', ph: '(555) 123-4567' },
    { key: 'email', label: 'Email', kind: 'email', ph: 'email@example.com' },
    { key: 'primaryPointOfContact', label: 'Primary Point of Contact', kind: 'select', optKey: 'primaryPointOfContact' },
    { key: 'preferredContactMatrix', label: 'Preferred Contact Method', kind: 'matrix' },
  ] },
  { key: 'source', title: '2. Source', fields: [
    { key: 'leadSource', label: 'Lead Source', kind: 'select', optKey: 'leadSource' },
    { key: 'leadSourceReferrerName', label: 'Referred By', kind: 'text', ph: 'Name of the person referring' },
    { key: 'leadSourceReferrerPhone', label: 'Referrer Phone', kind: 'tel', ph: '(555) 123-4567', when: (l) => isReferralSource(l.leadSource) },
    { key: 'leadSourceEventDetail', label: 'Where It Was', kind: 'text', ph: 'Event or networking group', when: (l) => isEventSource(l.leadSource) },
  ] },
  { key: 'location', title: '3. Location', fields: [
    { key: 'projectStreetAddress', label: 'Project Street Address', kind: 'text', ph: 'Street number' },
    { key: 'projectStreetName', label: 'Project Street Name', kind: 'text', ph: 'Street name' },
    { key: 'projectAddress2', label: 'Address 2', kind: 'text', ph: 'Unit, suite or floor' },
    { key: 'projectCity', label: 'Project City', kind: 'select', optKey: 'projectCity' },
    { key: 'projectZipCode', label: 'Project ZIP Code', kind: 'text', ph: '5-digit ZIP' },
    { key: 'countyLocation', label: 'County', kind: 'select', optKey: 'countyLocation' },
    { key: 'occupancyStatus', label: 'Owner or Tenant', kind: 'select', optKey: 'occupancyStatus' },
    { key: 'hasHOA', label: 'Property has an HOA', kind: 'checkbox' },
  ] },
  { key: 'project', title: '4. Project', fields: [
    { key: 'propertyType', label: 'Property Type', kind: 'select', optKey: 'propertyType' },
    { key: 'potentialProjectType', label: 'Potential Project Type', kind: 'select', optKey: 'potentialProjectType' },
    { key: 'contractType', label: 'Contract Type', kind: 'select', optKey: 'contractType' },
    { key: 'homeworkCompleted', label: 'Homework Completed', kind: 'pills', optKey: 'homeworkCompleted' },
    { key: 'projectVision', label: 'Project Vision / Scope', kind: 'textarea', ph: 'Describe what the client wants to accomplish…' },
    { key: 'website', label: 'Website', kind: 'text', ph: 'https://example.com' },
  ] },
  { key: 'budget', title: '5. Budget & Timeline', fields: [
    { key: 'reasonForProject', label: 'Reason for Project', kind: 'select', optKey: 'reasonForProject' },
    { key: 'budgetPosition', label: 'Budget Position', kind: 'select', optKey: 'budgetPosition' },
    { key: 'fundingStatus', label: 'Funding Status', kind: 'select', optKey: 'fundingStatus' },
    { key: 'desiredStart', label: 'Desired Start', kind: 'select', optKey: 'desiredStart' },
    { key: 'designDuration', label: 'Design Duration', kind: 'select', optKey: 'designDuration' },
    { key: 'constructionDuration', label: 'Construction Duration', kind: 'select', optKey: 'constructionDuration' },
    { key: 'expectedLengthOfOwnership', label: 'Expected Length of Ownership', kind: 'select', optKey: 'expectedLengthOfOwnership' },
  ] },
  { key: 'clientProfile', title: '6. Client Profile', fields: [
    { key: 'decisionMakers', label: 'Decision Makers', kind: 'select', optKey: 'decisionMakers' },
    { key: 'clientPersonality', label: 'Client Personality', kind: 'select', optKey: 'clientPersonality' },
  ] },
];

const TABS = [
  { id: 1, label: '1. Contact Info' },
  { id: 2, label: '2. Source' },
  { id: 3, label: '3. Location' },
  { id: 4, label: '4. Project Details' },
  { id: 5, label: '5. Budget & Timeline' },
  { id: 6, label: '6. Client Profile' },
];

export function Pipeline() {
  const width = useWindowWidth();
  const isMobile = width <= 640;
  const { toast, currentUser, users } = useApp();
  const navigate = useNavigate();
  const [roleFilter, setRoleFilter] = useState<'all' | 'pc' | 'pm'>('all');
  // Nov 10 sync: Cold/Lost and Cancelled/Pass columns are hidden unless asked for.
  const [showClosed, setShowClosed] = useState(() => { try { return localStorage.getItem('origami.pipeline.showClosed') === '1'; } catch { return false; } });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Reject — Not a Fit expands into three outcomes before it actually moves the
  // deal: null = not started, 'choosing' = showing the three pills, an object
  // = "Referred Out" picked, filling in who it was handed off to.
  const [rejectChoice, setRejectChoice] = useState<null | 'choosing' | { name: string; company: string; contact: string }>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Record<string, Override>>({});
  const [deals, setDeals] = useState<Deal[]>([]);
  // False until the first list arrives, so the columns show placeholders rather than "No deals".
  const [dealsLoaded, setDealsLoaded] = useState(false);
  // /pipeline?open=<dealId> (global search) opens that deal once it has loaded.
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const id = searchParams.get('open');
    if (!id || !deals.some((d) => d.id === id)) return;
    setSelectedId(id);
    setSearchParams((p) => { p.delete('open'); return p; }, { replace: true });
  }, [searchParams, deals, setSearchParams]);
  const [showNew, setShowNew] = useState(false);
  const [nl, setNl] = useState<NewLead>({ ...BLANK_LEAD });
  // A pure UI filter over the city/county lists -- narrows the dropdown, does
  // not change what gets saved. 'All' shows everything, as before.
  const [regionFilter, setRegionFilter] = useState<Region | 'All'>('All');
  // Whether the mailing address is currently following the project address.
  // Not stored: checking it copies values once, unchecking lets them diverge,
  // and reopening a lead recomputes nothing -- it just shows what was saved.
  const [formTab, setFormTab] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'overview' | 'notes' | 'client' | 'details' | 'roles' | 'contacts' | 'tasks' | 'files' | 'programming' | 'comms'>('overview');
  // Dec 4 sync (Edward): click an earlier stage to see what was collected there, without moving the card.
  const [viewStageKey, setViewStageKey] = useState<string | null>(null);
  // Edited in place; seeded from the intake fields the first time it is opened.
  const [contactsByDeal, setContactsByDeal] = useState<Record<string, LeadContact[]>>({});
  // The lead as last saved, so an edit can say which fields moved.
  const [leadBaseline, setLeadBaseline] = useState<Record<string, NewLead>>({});
  const [showArchived, setShowArchived] = useState(false);
  const [slaDays, setSlaDays] = useState<Record<string, number>>(DEFAULT_SLA_DAYS);
  const [defaultAgenda, setDefaultAgenda] = useState(DEFAULT_MEETING_AGENDA);
  // Re-rendered on a timer so a countdown ticks down without a reload.
  const [, setTick] = useState(0);
  const [converting, setConverting] = useState<Deal | null>(null);
  const [rolesDraft, setRolesDraft] = useState<Record<string, Record<string, string>>>({});
  const [leadDetails, setLeadDetails] = useState<Record<string, NewLead>>({});
  // Which gated questionnaire sections the user has explicitly toggled open/shut.
  const [leadSectionOpen, setLeadSectionOpen] = useState<Record<string, boolean>>({});
  const [notesByDeal, setNotesByDeal] = useState<Record<string, LeadNote[]>>({});
  const [noteDraft, setNoteDraft] = useState('');
  // The audit trail grows for the life of a lead, so it is paged rather than
  // left to run off the panel. Page 0 is the most recent ten.
  const [auditPage, setAuditPage] = useState(0);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteTask, setNoteTask] = useState<{ dealId: string; dealName: string; stageName: string; text: string } | null>(null);
  /** A task just converted from a note: the lead's Tasks tab opens it in full (files, labels, checklist). */
  const [convertedTaskId, setConvertedTaskId] = useState<string | null>(null);
  // The Tasks tab takes it on arrival; clear it so revisiting the tab doesn't reopen it.
  useEffect(() => { if (!convertedTaskId) return; const t = window.setTimeout(() => setConvertedTaskId(null), 4000); return () => window.clearTimeout(t); }, [convertedTaskId]);
  const [meetByDeal, setMeetByDeal] = useState<Record<string, { when: string }>>({});
  const [meetWhen, setMeetWhen] = useState('');
  // Video (Google Meet, the original flow) or a phone-only consultation --
  // no location, no video link, just a call and an agenda.
  const [meetingType, setMeetingType] = useState<'video' | 'phone'>('video');
  const [meetingAgenda, setMeetingAgenda] = useState('');
  const [creatingMeet, setCreatingMeet] = useState(false);
  // Whoever the office configured in Settings -> Calendars, and their busy
  // blocks for whatever date is currently picked -- so a time is chosen
  // knowing it's actually clear, not after the fact.
  const [scheduleCalendars, setScheduleCalendars] = useState<{ name: string; email: string }[]>([]);
  const [availability, setAvailability] = useState<{ name: string; email: string; busy: { start: string; end: string }[] | null; error?: string }[]>([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  // The logged-in user's own calendar -- separate from the office calendars
  // above, shown as one more row so whoever is booking sees their own day too.
  const [myCalendarConnected, setMyCalendarConnected] = useState(false);
  const [myEvents, setMyEvents] = useState<{ start: string; end: string; allDay: boolean }[] | null>(null);
  const [visitByDeal, setVisitByDeal] = useState<Record<string, { when: string }>>({});
  const [visitWhen, setVisitWhen] = useState('');
  /** Dec 3 (Edward): availability follows whichever date was picked last -- the virtual meeting or the site visit. */
  const [availFor, setAvailFor] = useState<'meet' | 'visit'>('meet');
  // The site visit invite: the default team (Settings -> Calendars), who's on this one, extra notes, zoning or not.
  const [visitTeam, setVisitTeam] = useState<Guest[] | null>(null);
  const [visitGuests, setVisitGuests] = useState<Guest[]>([]);
  const [visitNotes, setVisitNotes] = useState('');
  const [addTaskNonce, setAddTaskNonce] = useState(0);
  const [siteAgenda, setSiteAgenda] = useState('');
  const [visitAgenda, setVisitAgenda] = useState<string | null>(null);
  const [visitZoning, setVisitZoning] = useState(false);
  const [creatingVisit, setCreatingVisit] = useState(false);
  const [scoringTemplate, setScoringTemplate] = useState<ScoringCriterion[]>([]);
  const [fitByDeal, setFitByDeal] = useState<Record<string, Record<string, string>>>({});
  const [panelWidth, setPanelWidth] = useState(420);
  // Remembers the width from before Project Programming auto-expanded it, so
  // switching to another tab puts it back rather than leaving it stuck wide.
  const prevPanelWidthRef = useRef<number | null>(null);

  useEffect(() => {
    const max = Math.min(window.innerWidth - 120, 1100);
    if (detailTab === 'programming') {
      if (prevPanelWidthRef.current === null) prevPanelWidthRef.current = panelWidth;
      setPanelWidth((w) => Math.max(w, Math.min(820, max)));
    } else if (prevPanelWidthRef.current !== null) {
      setPanelWidth(prevPanelWidthRef.current);
      prevPanelWidthRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailTab]);

  // Drag the panel's left edge to resize its width (persists while the app is open).
  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = panelWidth;
    const onMove = (ev: MouseEvent) => {
      const max = Math.min(window.innerWidth - 120, 1100);
      setPanelWidth(Math.min(Math.max(startW + (startX - ev.clientX), 340), max));
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      document.body.style.userSelect = '';
    };
    document.body.style.userSelect = 'none';
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  };

  // Refetched on toggle, because whether archived deals come back is decided
  // by the server rather than filtered here.
  useEffect(() => {
    // Dec 4: stage names, owners, response times and the default agenda come from Settings → CRM stages (readable by everyone on the CRM).
    api.pipeline.config()
      .then((cfg) => { applyStageConfig(cfg); setSlaDays({ ...DEFAULT_SLA_DAYS, ...(cfg?.slaDays || {}) }); if (cfg?.defaultAgenda) setDefaultAgenda(cfg.defaultAgenda); setSiteAgenda(cfg?.siteVisitAgenda || ''); })
      .catch(() => { });
    // Once a minute is enough for a countdown measured in hours.
    const t = setInterval(() => setTick((v) => v + 1), 60_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    api.scheduling.calendars().then((res: any) => { if (Array.isArray(res)) setScheduleCalendars(res); }).catch(() => { });
    api.google.myCalendar.status().then((res: any) => setMyCalendarConnected(!!res?.connected)).catch(() => { });
  }, []);

  // The signed-in user's own busy blocks for the picked day, same shape as
  // the office-calendar availability below so both render in one strip.
  const availWhen = availFor === 'visit' ? visitWhen : meetWhen;
  useEffect(() => {
    const day = availWhen.slice(0, 10);
    if (!day || !myCalendarConnected) { setMyEvents(null); return; }
    const from = `${day}T00:00:00`;
    const to = `${day}T23:59:59`;
    api.google.myCalendar.events(from, to)
      .then((res: any) => setMyEvents(Array.isArray(res) ? res.map((e: any) => ({ start: e.start, end: e.end, allDay: e.allDay })) : []))
      .catch(() => setMyEvents([]));
  }, [availWhen.slice(0, 10), myCalendarConnected]);

  // Re-checked whenever the picked date changes, so a time is chosen knowing
  // the day's conflicts, not discovered after saving.
  useEffect(() => {
    const day = availWhen.slice(0, 10);
    if (!day || !scheduleCalendars.length) { setAvailability([]); return; }
    setAvailabilityLoading(true);
    const from = `${day}T00:00:00`;
    const to = `${day}T23:59:59`;
    api.scheduling.availability(from, to)
      .then((res: any) => {
        const byEmail = new Map((Array.isArray(res) ? res : []).map((r: any) => [r.email, r]));
        setAvailability(scheduleCalendars.map((c) => ({ ...c, ...(byEmail.get(c.email) || { busy: null, error: 'not checked' }) })));
      })
      .catch(() => setAvailability([]))
      .finally(() => setAvailabilityLoading(false));
  }, [availWhen.slice(0, 10), scheduleCalendars]);

  useEffect(() => {
    api.pipeline.list(showArchived).then((res) => {
      if (!Array.isArray(res)) return;
      const rows = res as Deal[];
      setDeals(rows);
      setNotesByDeal(Object.fromEntries(rows.map((d) => [d.id, ((d as any).stageNotes || []) as LeadNote[]])));
    }).catch(() => { }).finally(() => setDealsLoaded(true));
  }, [showArchived]);

  useEffect(() => {
    // Rehydrate the rich intake details (Full Details) from the leads table,
    // keyed by id (new leads share their deal's id), so they survive refresh.
    api.leads.list().then((res) => {
      if (!Array.isArray(res)) return;
      const map: Record<string, NewLead> = {};
      const meets: Record<string, { when: string }> = {};
      const visits: Record<string, { when: string }> = {};
      const fits: Record<string, Record<string, string>> = {};
      for (const l of res as Array<Partial<NewLead> & { id: string; virtualMeetingAt?: string; siteVisitAt?: string; fitSelections?: Record<string, string> }>) {
        map[l.id] = { ...BLANK_LEAD, ...l } as NewLead;
        if (l.virtualMeetingAt) meets[l.id] = { when: l.virtualMeetingAt };
        if (l.siteVisitAt) visits[l.id] = { when: l.siteVisitAt };
        if (l.fitSelections) fits[l.id] = l.fitSelections;
      }
      setLeadDetails((prev) => {
        const next = { ...prev };
        for (const [id, rec] of Object.entries(map)) next[id] = newerLead(rec, prev[id]);
        return next;
      });
      // Snapshot as loaded, so a later save can name what changed.
      setLeadBaseline((prev) => ({ ...map, ...prev }));
      setMeetByDeal((prev) => ({ ...meets, ...prev }));
      setVisitByDeal((prev) => ({ ...visits, ...prev }));
      setFitByDeal((prev) => ({ ...fits, ...prev }));
    }).catch(() => { });
    api.scoring.getTemplate().then((res) => { if (Array.isArray(res)) setScoringTemplate(res as ScoringCriterion[]); }).catch(() => { });
  }, []);

  const data: Deal[] = deals.map((d) => (overrides[d.id] ? { ...d, ...overrides[d.id] } : d));

  const setField = <K extends keyof NewLead>(k: K, v: NewLead[K]) => setNl((f) => {
    const next = { ...f, [k]: v } as NewLead;
    // Lead Name defaults from First + Last Name only while it's still blank --
    // once it holds a value (typed, or loaded from a saved lead), edits to
    // First/Last Name no longer touch it, so it's independently editable.
    if ((k === 'firstName' || k === 'lastName') && !f.leadName.trim()) {
      next.leadName = composeLeadName(next.firstName, next.lastName, '');
    }
    if (k === 'potentialProjectType') Object.assign(next, projectTypePatch(String(v), next.projectVision));
    // The single headline answer is derived, never typed.
    if (k === 'preferredContactMatrix') next.preferredContactMethod = primaryContactMethod(next.preferredContactMatrix);
    if (k === 'projectCity') { const c = countyForCity(String(v)); if (c) next.countyLocation = c; }
    // A mailing address marked "same as project" follows the project address as it's edited.
    if (next.addresses?.businessMailing?.sameAsProject && PROJECT_ADDRESS_KEYS.includes(k as string)) {
      next.addresses = { ...next.addresses, businessMailing: mailingFromProject(next) };
    }
    return next;
  });
  const toggleHomework = (v: string) => setField('homeworkCompleted', nl.homeworkCompleted.includes(v) ? nl.homeworkCompleted.filter((x) => x !== v) : [...nl.homeworkCompleted, v]);
  const addContact = () => setField('additionalContacts', [...(nl.additionalContacts || []), blankAdditionalContact()]);
  const updateContact = (id: string, patch: Partial<AdditionalContact>) =>
    setField('additionalContacts', (nl.additionalContacts || []).map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const removeContact = (id: string) => setField('additionalContacts', (nl.additionalContacts || []).filter((c) => c.id !== id));
  const sectionExtrasProps = (key: string) => ({
    notes: nl.sectionNotes?.[key] || '',
    fields: nl.sectionCustomFields?.[key] || [],
    onNoteChange: (v: string) => setField('sectionNotes', { ...(nl.sectionNotes || {}), [key]: v }),
    onAddField: () => setField('sectionCustomFields', { ...(nl.sectionCustomFields || {}), [key]: [...(nl.sectionCustomFields?.[key] || []), blankCustomField()] }),
    onFieldChange: (id: string, patch: Partial<CustomField>) => setField('sectionCustomFields', { ...(nl.sectionCustomFields || {}), [key]: (nl.sectionCustomFields?.[key] || []).map((f) => (f.id === id ? { ...f, ...patch } : f)) }),
    onRemoveField: (id: string) => setField('sectionCustomFields', { ...(nl.sectionCustomFields || {}), [key]: (nl.sectionCustomFields?.[key] || []).filter((f) => f.id !== id) }),
  });

  /** Edit Lead: fetch the lead fresh first, so the form never opens on a stale or partial copy (e.g. a blank address). */
  const openEdit = async (deal: Deal, tab = 1) => {
    let existing = leadDetails[deal.id];
    try {
      const fresh: any = await api.leads.get(deal.id);
      if (fresh?.id) {
        existing = newerLead({ ...BLANK_LEAD, ...fresh } as NewLead, existing);
        const rec = existing;
        setLeadDetails((p) => ({ ...p, [deal.id]: rec }));
      }
    } catch { /* not saved yet, or offline -- fall back to what's loaded */ }
    // A lead captured before the name was separated has no parts yet -- derive
    // them so the form is editable rather than blank.
    const rec: NewLead = existing
      ? { ...existing, ...(existing.firstName || existing.lastName ? {} : splitLeadName(existing.leadName)) }
      : { ...BLANK_LEAD, leadName: deal.name, ...splitLeadName(deal.name), phone: deal.phone, email: deal.email, leadSource: deal.source || '', projectVision: deal.notes || '' };
    setNl(rec);
    startLeadSession(deal.id, rec);
    setEditingId(deal.id);
    setFormTab(tab);
    setShowNew(true);
  };

  const deleteLead = (id: string) => {
    if (!confirm('Delete this lead permanently?')) return;
    const gone = deals.find((d) => d.id === id);
    setDeals((prev) => prev.filter((d) => d.id !== id));
    setSelectedId(null);
    toast('Lead deleted');
    // Board items are pipeline deals, so delete against the pipeline store
    // (the leads store is a separate, DB-only collection keyed by LD- ids).
    persist(() => api.pipeline.remove(id)).catch((e: Error) => {
      if (gone) setDeals((prev) => (prev.some((d) => d.id === id) ? prev : [gone, ...prev]));
      toast('⚠ Not deleted — ' + (e.message || 'please try again'));
    });
  };

  // ---- The lead form saves itself: the first save (once it has a name)
  // creates the lead, every later one updates only what changed. One audit
  // entry names the edited fields when the form is closed -- not one per save.
  const [leadSession, setLeadSession] = useState(0);
  const [leadSavedRec, setLeadSavedRec] = useState<NewLead | null>(null);
  const leadIdRef = useRef<string | null>(null);
  const leadDetailsRef = useRef(leadDetails);
  leadDetailsRef.current = leadDetails;
  const cardRef = useRef<Promise<unknown> | null>(null);
  const startLeadSession = (id: string | null, rec: NewLead) => {
    leadIdRef.current = id;
    cardRef.current = null;
    setLeadSavedRec(id ? rec : null);
    setLeadSession((n) => n + 1);
  };
  const newDealFor = (draft: NewLead): Deal => ({
    // deals.length is NOT a reliable "next free id" -- the board only ever
    // loads non-archived deals, and deals/leads can be deleted, so a counter
    // regularly landed on an id already in use; both stores upsert by key.
    id: 'PL-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase(),
    name: draft.leadName.trim(),
    client: (draft.businessName || '').trim() || draft.leadName.trim(),
    value: '$0', stage: 'new_lead', stageIdx: 0, assignedRole: 'PC', assignee: 'Unassigned', assigneeInit: '?', daysInStage: 0,
    nextAction: 'Assign & make first contact', nextDue: '—', source: draft.leadSource || 'Website', status: 'in_progress',
    phone: draft.phone.trim(), email: draft.email.trim(),
    timeline: [{ date: fmtWhen(), at: new Date().toISOString(), action: `New lead created — ${draft.potentialProjectType || 'General'}`, role: 'System', type: 'auto' }],
    notes: draft.projectVision.trim(),
  });
  /** Only the changed fields, plus whatever the role-assignment roll-up derives from them. */
  const leadPatch = (changes: Partial<NewLead>, draft: NewLead) => {
    const resolved = withRoleAssignments(draft) as any;
    const keys = new Set([...Object.keys(changes), ...Object.keys(resolved).filter((k) => JSON.stringify(resolved[k]) !== JSON.stringify((draft as any)[k]))]);
    return { resolved: resolved as NewLead, patch: Object.fromEntries([...keys].map((k) => [k, resolved[k]])) };
  };
  const persistLeadForm = async (changes: Partial<NewLead>, draft: NewLead): Promise<NewLead> => {
    const { resolved, patch } = leadPatch(changes, draft);
    const existing = leadIdRef.current;
    if (!existing) {
      // Save the lead record FIRST -- the card is only added once it has
      // landed, so a card never exists without its lead.
      const deal = newDealFor(draft);
      const saved: any = await api.leads.create({ ...resolved, id: deal.id });
      noteLeadStamp(deal.id, saved?.updatedAt);
      leadIdRef.current = deal.id;
      setEditingId(deal.id);
      setDeals((prev) => [deal, ...prev]);
      setLeadDetails((prev) => ({ ...prev, [deal.id]: { ...resolved, updatedAt: saved?.updatedAt } }));
      setLeadBaseline((prev) => ({ ...prev, [deal.id]: { ...resolved } }));
      toast(`${deal.name} added to the pipeline`);
      // Dec 3 (Edward): no "Incoming lead" notice while the form is still open -- it goes on Done.
      cardRef.current = persist(() => api.pipeline.create(deal, true)).catch((e: Error) => { toast('⚠ The lead was saved but its board card was not — ' + (e.message || 'refresh and check')); throw e; });
      cardRef.current.catch(() => { });
      return { ...draft, updatedAt: saved?.updatedAt };
    }
    const saved: any = await api.leads.update(existing, { ...patch, expectedUpdatedAt: leadStamp(existing, leadDetailsRef.current[existing]?.updatedAt ?? draft.updatedAt) });
    noteLeadStamp(existing, saved?.updatedAt);
    setLeadDetails((prev) => ({ ...prev, [existing]: { ...resolved, updatedAt: saved?.updatedAt } }));
    setDeals((prev) => prev.map((d) => (d.id === existing ? { ...d, name: draft.leadName.trim(), client: (draft.businessName || '').trim() || draft.leadName.trim(), phone: draft.phone.trim(), email: draft.email.trim(), source: draft.leadSource || d.source, notes: draft.projectVision.trim() } : d)));
    return { ...draft, updatedAt: saved?.updatedAt };
  };
  // clientBackground has its own tab and its own saves.
  const LEAD_SKIP = ['updatedAt', 'createdAt', 'id', 'clientBackground'];
  const leadFields = Object.keys({ ...BLANK_LEAD, ...nl }).filter((k) => !LEAD_SKIP.includes(k)) as (keyof NewLead)[];
  const leadNameOk = nl.leadName.trim().length >= 2;
  const leadAuto = useAutosave<NewLead>({
    draft: nl, saved: leadSavedRec ?? BLANK_LEAD, fields: leadFields, resetKey: 'lead-form-' + leadSession,
    enabled: showNew && leadNameOk, label: 'lead',
    save: (changes, { draft }) => persistLeadForm(changes, draft),
    onSaved: (row, sent) => setNl((cur) => mergeSaved(cur, row, sent)),
  });
  /** One audit entry naming what changed since the lead was last recorded. */
  const auditLeadEdits = (id: string, cur: NewLead | undefined, since?: NewLead | null) => {
    const before = since ? withRoleAssignments(since) : leadBaseline[id];
    if (!cur || !before) return;
    const changed = (Object.keys(cur) as (keyof NewLead)[]).filter((k) => !LEAD_SKIP.includes(k as string) && JSON.stringify(cur[k] ?? '') !== JSON.stringify(before[k] ?? ''));
    if (!changed.length) return;
    logEvent(id, `Lead details edited: ${changed.join(', ')}`);
    setLeadBaseline((prev) => ({ ...prev, [id]: { ...cur } }));
  };
  /** Record an audit entry on the server and show it straight away (it used to appear only after a reload). */
  const logEvent = (id: string, action: string) => {
    api.pipeline.addEvent(id, action)
      .then((deal: any) => { if (Array.isArray(deal?.timeline)) setDeals((prev) => prev.map((d) => (d.id === id ? { ...d, timeline: deal.timeline } : d))); })
      .catch(() => { });
  };
  const openNewLead = () => { setNl({ ...BLANK_LEAD }); setEditingId(null); setFormTab(1); startLeadSession(null, { ...BLANK_LEAD }); setShowNew(true); };
  // "+ New" in the top bar lands here with ?new=1.
  useEffect(() => {
    if (searchParams.get('new') !== '1') return;
    setSearchParams((p) => { p.delete('new'); return p; }, { replace: true });
    openNewLead();
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Done / close: whatever is still pending saves, and the edit is recorded once. */
  const closeLeadForm = () => {
    const pending = leadNameOk && leadAuto.dirty ? leadAuto.saveNow() : Promise.resolve();
    // A lead made in this form is announced once, now that it's done (its full name and details).
    if (!leadSavedRec && leadNameOk) {
      void Promise.resolve(pending).then(() => cardRef.current).then(() => { const lid = leadIdRef.current; if (lid) return api.pipeline.announce(lid); }).catch(() => { });
    }
    const id = leadIdRef.current;
    const createdNow = id && !leadSavedRec;
    if (id && !createdNow) auditLeadEdits(id, withRoleAssignments(nl), leadSavedRec);
    setShowNew(false);
    setEditingId(null);
    if (createdNow) { setSelectedId(id); setDetailTab('overview'); }
  };

  /**
   * Moving a lead to Cold / Lost or Cancelled / Pass asks why first (Oct 26 review
   * notes: Cold or Lost, Cancelled or Pass, the reasons and notes); cancelling the
   * question leaves the lead where it was.
   */
  const applyOverride = (id: string, o: Override, kind?: DeadKind) => {
    const deal = data.find((d) => d.id === id);
    const dead = o.stage === 'cold' || o.stage === 'rejected' ? o.stage : null;
    if (!dead || !deal || deal.stage === dead) {
      applyOverrideNow(id, o);
      // On hold: who picks it back up when the date comes (Oct 26 review notes).
      const target = STAGES.find((st) => st.key === o.stage);
      if (deal && target?.isHold && deal.stage !== o.stage) void askWatcher(deal, 'follow_up');
      return;
    }
    void askDeadReason(deal.name, dead, kind, (leadDetails[deal.id] as any)?.fitScore).then((why) => {
      if (!why) return;
      applyOverrideNow(id, o);
      saveDeadReason(id, why);
    });
  };
  /** Who follows up a held lead, or monitors a referral; "Later" leaves it for the Holding page. */
  const askWatcher = async (deal: Deal, role: 'follow_up' | 'monitor') => {
    const who = await askPerson(role === 'follow_up'
      ? { heading: 'Who picks it back up?', why: `“${deal.name}” is on hold. Pick who gets back in touch when the date comes — they get a task due that day.`, users, current: deal.followUpById || deal.assignee || currentUser?.id }
      : { heading: 'Who monitors it?', why: `“${deal.name}” was referred out. Pick who keeps an eye on it and adds updates.`, users, current: deal.monitorId || currentUser?.id });
    if (!who) return;
    setDeals((prev) => prev.map((d) => (d.id === deal.id ? (role === 'follow_up' ? { ...d, followUpById: who.id, followUpByName: who.name } : { ...d, monitorId: who.id, monitorName: who.name }) : d)));
    persist(() => api.pipeline.setWatcher(deal.id, { role, ...who }))
      .then((saved: any) => { if (saved?.id) setDeals((prev) => prev.map((d) => (d.id === deal.id ? { ...d, ...saved } : d))); })
      .catch((e: Error) => toast('⚠ Not saved — ' + (e.message || 'try again')));
  };
  const saveDeadReason = (id: string, why: DeadReason) => {
    setDeals((prev) => prev.map((d) => (d.id === id ? { ...d, deadReason: why, lossReason: deadReasonLabels(why.kind, why.reasons).join(', '), rejectionReason: why.note || '' } : d)));
    // After the move is saved, so the stage change doesn't clear it again.
    void persist(() => api.pipeline.setDeadReason(id, why))
      .then((saved: any) => { if (saved?.id) setDeals((prev) => prev.map((d) => (d.id === id ? { ...d, deadReason: saved.deadReason, lossReason: saved.lossReason, timeline: saved.timeline ?? d.timeline } : d))); })
      .catch((e: Error) => toast('⚠ Moved, but the reason was not saved — ' + (e.message || 'try again')));
  };
  const applyOverrideNow = (id: string, o: Override) => {
    setOverrides((prev) => ({ ...prev, [id]: { ...prev[id], ...o } }));
    // Persist stage moves (drag-drop, Advance, Approve/Reject) so the board
    // shows each lead in its correct stage after a refresh, and record the move
    // in the audit trail (the server appends its own copy too).
    if (o.stage) {
      const stageName = STAGES.find((s) => s.key === o.stage)?.name || o.stage;
      const when = new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      const who = currentUser?.name || 'Unknown';
      const target = STAGES.find((st) => st.key === o.stage);
      // A hold stage parks the lead until a date, so it can be brought back.
      const holdUntil = target?.isHold && target.holdMonths
        ? localISO(addMonths(new Date(), target.holdMonths))
        : '';
      const action = holdUntil ? `Moved to ${stageName} — follow up ${holdUntil}` : `Moved to ${stageName}`;
      // A rejection outcome only means anything while the deal is actually
      // sitting on Cancelled/Rejected -- moving it anywhere else clears the
      // badge instead of leaving a stale "We Declined"/"Referred to..." tag
      // on a lead that's back in the active pipeline.
      const clearRejection = (o.stage !== 'rejected' && o.stage !== 'referred_monitoring')
        ? { rejectionType: undefined, rejectionReason: undefined, referredToName: undefined, referredToCompany: undefined, referredToContact: undefined } : {};
      const clearLoss = o.stage !== 'cold' && o.stage !== 'rejected' ? { lossReason: undefined } : {};
      setDeals((prev) => prev.map((d) => d.id === id
        ? { ...d, holdUntil, ...clearRejection, ...clearLoss, timeline: [...(d.timeline || []), { date: when, at: new Date().toISOString(), action, role: who, type: 'auto' as const }] }
        : d));
      persist(() => api.pipeline.updateStage(id, o.stage!)).catch((e: Error) => {
        toast(`⚠ The move to ${stageName} was not saved — ${e.message || 'please try again'}`);
      });
    }
  };

  /**
   * Confirms one of the three Reject outcomes: moves the deal to Cancelled/
   * Rejected (same stage as before), then persists the outcome + referral
   * details so the card can show which of the three it was, distinctly, and
   * the audit trail records why -- not just "Moved to Cancelled / Rejected".
   */
  const confirmReject = async (deal: Deal, type: 'internal' | 'client' | 'referred', referral?: { name: string; company: string; contact: string }) => {
    // We pass, or it was cancelled: say why (Oct 26 review notes).
    const why = type === 'referred' ? null : await askDeadReason(deal.name, 'rejected', type === 'internal' ? 'pass' : 'cancelled', (leadDetails[deal.id] as any)?.fitScore);
    if (type !== 'referred' && !why) return;
    // A referral isn't a dead end -- it goes to its own stage so it doesn't
    // read as closed like a true rejection does.
    const stage = type === 'referred' ? 'referred_monitoring' : 'rejected';
    applyOverrideNow(deal.id, { stage, stageIdx: stageIndex(stage), daysInStage: 0 });
    // In order after the move: the outcome, then the full why.
    persist(() => api.pipeline.setRejection(deal.id, {
      rejectionType: type,
      referredToName: referral?.name.trim(),
      referredToCompany: referral?.company.trim(),
      referredToContact: referral?.contact.trim(),
    }))
      .then((saved: any) => setDeals((prev) => prev.map((d) => (d.id === deal.id ? { ...d, ...saved } : d))))
      .catch(() => toast('⚠ Moved, but the outcome could not be saved'));
    if (why) saveDeadReason(deal.id, why);
    if (type === 'referred') void askWatcher(deal, 'monitor');
    setRejectChoice(null);
    setSelectedId(null);
  };

  /** Take a parked or closed lead off the board without destroying it. */
  const archiveDeal = (deal: Deal, archived: boolean) => {
    setDeals((prev) => prev.map((d) => (d.id === deal.id ? { ...d, archived } : d)));
    if (archived) setSelectedId(null);
    api.pipeline.setArchived(deal.id, archived)
      .then(() => toast(archived ? `${deal.name} archived` : `${deal.name} restored`))
      .catch((e: Error) => {
        setDeals((prev) => prev.map((d) => (d.id === deal.id ? { ...d, archived: !archived } : d)));
        toast('⚠ ' + e.message);
      });
  };

  /**
   * Save the notes list and record what changed.
   *
   * Every version goes to the audit trail as its own entry, so an edit adds a
   * row rather than rewriting the old one -- what a note used to say is often
   * the thing worth knowing.
   */
  const persistNotes = (dealId: string, notes: LeadNote[], action: string, stageName: string, text: string) => {
    setNotesByDeal((p) => ({ ...p, [dealId]: notes }));
    api.pipeline.setNotes(dealId, { notes, action, stageName, text })
      .then((deal: any) => {
        // Take the server's trail back so the panel shows the new row at once.
        if (deal?.timeline) setDeals((prev) => prev.map((d) => (d.id === dealId ? { ...d, timeline: deal.timeline } : d)));
      })
      .catch((e: Error) => toast('⚠ ' + e.message));
  };

  const submitNote = (dealId: string, stageName: string) => {
    const text = noteDraft.trim();
    if (!text) return;
    const current = notesByDeal[dealId] || [];
    if (editingNoteId) {
      persistNotes(dealId, current.map((n) => (n.id === editingNoteId ? { ...n, text, editedAt: new Date().toISOString() } : n)), 'Note edited', stageName, text);
      setEditingNoteId(null);
      toast('Note updated');
    } else {
      const note: LeadNote = { id: String(Date.now()), text, stageName, date: fmtWhen(), at: new Date().toISOString(), by: currentUser?.name || undefined };
      persistNotes(dealId, [...current, note], 'Note added', stageName, text);
      toast('Note added');
    }
    setNoteDraft('');
  };
  const editNote = (n: LeadNote) => { setEditingNoteId(n.id); setNoteDraft(n.text); };
  const deleteNote = (dealId: string, nid: string) => {
    const current = notesByDeal[dealId] || [];
    const gone = current.find((n) => n.id === nid);
    persistNotes(dealId, current.filter((n) => n.id !== nid), 'Note deleted', gone?.stageName || '', gone?.text || '');
    if (editingNoteId === nid) { setEditingNoteId(null); setNoteDraft(''); }
  };

  /** The popup-link fallback -- used only when the real Calendar API call fails or isn't connected. */
  /**
   * A quick save from the board (a meeting, site visit, zoning, fit score): saved with
   * its audit line, the open lead form picks up the new values and version, and a
   * failure is shown instead of silently dropped.
   */
  const auditSave = (deal: Deal, patch: Record<string, unknown>, text: string, ok?: string) =>
    saveLeadWithAudit(deal.id, patch, text, deal.id)
      .then((saved: any) => {
        setLeadDetails((p) => (p[deal.id] ? { ...p, [deal.id]: { ...p[deal.id], ...patch, updatedAt: leadStamp(deal.id, saved?.updatedAt) } as NewLead } : p));
        if (ok) toast(ok);
      })
      .catch((e: Error) => toast('⚠ Not saved — ' + (e?.message || 'please try again')));

  const openMeetPopup = (deal: Deal, start: Date, video: boolean) => {
    const end = new Date(start.getTime() + 30 * 60000);
    const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const label = video ? 'Virtual F2F Meeting' : 'Phone Consultation';
    const text = encodeURIComponent(`${label} — ${deal.name}`);
    const details = encodeURIComponent(
      // Nov 28 deck: this text goes to the client, so no internal wording or staff instructions.
      (video ? `Virtual face-to-face meeting about ${deal.name}. The video link is in this invitation.` : `Phone consultation about ${deal.name}. We will call you at the time above.`)
      + (meetingAgenda.trim() ? `\n\nAgenda: ${meetingAgenda.trim()}` : ''),
    );
    const guests = deal.email ? `&add=${encodeURIComponent(deal.email)}` : '';
    const url = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${text}&dates=${fmt(start)}/${fmt(end)}${guests}&details=${details}`;
    window.open(url, '_blank', 'noopener');
    if (video) toast('In the Google tab, turn on “Add Google Meet video conferencing”, then Save.');
  };

  /**
   * Creates the real calendar event through the Calendar API when Google is
   * connected -- the office no longer has to click Save themselves in a
   * popup tab. Falls back to that popup only if the API call fails (not
   * connected, a scope not yet granted, a transient error).
   */
  const scheduleMeet = async (deal: Deal, stageName: string) => {
    if (!meetWhen) return;
    const video = meetingType === 'video';
    const start = new Date(meetWhen);
    const end = new Date(start.getTime() + 30 * 60000);
    const label = video ? 'Virtual F2F Meeting' : 'Phone Consultation';
    const existingEventId = leadDetails[deal.id]?.meetingEventId as string | undefined;

    setCreatingMeet(true);
    try {
      // Nov 28 deck: the invite carries a private link where the client can suggest other times.
      const moveLink = await api.leads.rescheduleLink(deal.id, 'meeting').then((r) => r.url).catch(() => '');
      const res: any = await api.scheduling.createEvent({
        eventId: existingEventId,
        summary: `${label} — ${deal.name}`,
        description: [video ? 'Virtual meeting with Origami Design + Build.' : 'Phone consultation with Origami Design + Build.', meetingAgenda.trim() ? `Agenda: ${meetingAgenda.trim()}` : '', moveLink ? `Need a different time? Suggest one here: ${moveLink}` : ''].filter(Boolean).join('\n\n'),
        start: start.toISOString(),
        end: end.toISOString(),
        attendees: deal.email ? [deal.email] : [],
        video,
      });
      setMeetByDeal((p) => ({ ...p, [deal.id]: { when: meetWhen } }));
      setNotesByDeal((p) => ({ ...p, [deal.id]: [...(p[deal.id] || []), { id: String(Date.now()), text: `${label} scheduled for ${start.toLocaleString()}${res?.meetLink ? ' — Meet link attached' : ''}`, stageName, date: fmtWhen() }] }));
      setLeadDetails((p) => ({ ...p, [deal.id]: { ...(p[deal.id] || baseLead(deal)), meetingType, meetingAgenda, meetingEventId: res?.id } as NewLead }));
      auditSave(deal, { leadName: deal.name, phone: deal.phone || '', virtualMeetingAt: meetWhen, meetingType, meetingAgenda, meetingEventId: res?.id }, `${label} scheduled for ${start.toLocaleString()}`);
      toast(existingEventId ? 'Calendar event updated' : `${label} created on your calendar`);
    } catch {
      openMeetPopup(deal, start, video);
      setMeetByDeal((p) => ({ ...p, [deal.id]: { when: meetWhen } }));
      setNotesByDeal((p) => ({ ...p, [deal.id]: [...(p[deal.id] || []), { id: String(Date.now()), text: `${label} scheduled for ${start.toLocaleString()}`, stageName, date: fmtWhen() }] }));
      auditSave(deal, { leadName: deal.name, phone: deal.phone || '', virtualMeetingAt: meetWhen, meetingType, meetingAgenda }, `${label} scheduled for ${start.toLocaleString()} — via Google Calendar popup`);
      toast('⚠ Could not create it directly — opened Google Calendar to finish it there');
    } finally {
      setCreatingMeet(false);
    }
  };

  /** The invite's description: scope, preliminary info, and the Zoning Analysis when ticked. */
  const siteVisitText = (deal: Deal) => {
    const ld = leadDetails[deal.id];
    return siteVisitDescription({
      lead: (ld || {}) as unknown as Record<string, unknown>, leadName: deal.name, address: leadAddress(ld), phone: deal.phone,
      notes: visitNotes, agenda: visitAgenda ?? siteAgenda, zoning: visitZoning ? zoningSections(ZONING_FORM, parseZA(ld?.zoningAnalysis)) : undefined,
    });
  };

  /**
   * Sends the real invite through the Calendar API -- each guest required or
   * optional, the scope in the description. A reschedule updates the same
   * event. Falls back to a Google Calendar tab only if the API call fails.
   */
  const scheduleSiteVisit = async (deal: Deal, stageName: string) => {
    if (!visitWhen) return;
    const ld = leadDetails[deal.id];
    const addr = leadAddress(ld);
    const start = new Date(visitWhen);
    const end = new Date(start.getTime() + 60 * 60000);
    const moveLink = await api.leads.rescheduleLink(deal.id, 'site').then((r) => r.url).catch(() => '');
    const description = siteVisitText(deal) + (moveLink ? `\n\nNeed a different time? Suggest one here: ${moveLink}` : '');
    const existing = ld?.siteVisitEventId;
    const who = visitGuests.length ? ` with ${visitGuests.length} guest${visitGuests.length === 1 ? '' : 's'}` : '';
    const logged = (via: string, eventId?: string) => {
      setVisitByDeal((p) => ({ ...p, [deal.id]: { when: visitWhen } }));
      setNotesByDeal((p) => ({ ...p, [deal.id]: [...(p[deal.id] || []), { id: String(Date.now()), text: `Site visit scheduled for ${start.toLocaleString()}${addr ? ` at ${addr}` : ''}${who}`, stageName, date: fmtWhen() }] }));
      if (eventId) setLeadDetails((p) => ({ ...p, [deal.id]: { ...(p[deal.id] || baseLead(deal)), siteVisitEventId: eventId } as NewLead }));
      auditSave(deal, { leadName: deal.name, phone: deal.phone || '', siteVisitAt: visitWhen, ...(eventId ? { siteVisitEventId: eventId } : {}) }, `Site visit scheduled for ${start.toLocaleString()}${who}${via}`);
    };
    setCreatingVisit(true);
    try {
      const res = await api.scheduling.createEvent({
        eventId: existing, summary: `Site Visit — ${deal.name}`, description, start: start.toISOString(), end: end.toISOString(),
        location: addr || undefined, attendees: visitGuests.map((g) => ({ email: g.email, optional: g.optional, name: g.name })),
      });
      logged('', res?.id);
      toast(existing ? 'Site visit invite updated' : 'Site visit invite sent');
    } catch {
      const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
      const location = addr ? `&location=${encodeURIComponent(addr)}` : '';
      const guests = visitGuests.length ? `&add=${encodeURIComponent(visitGuests.map((g) => g.email).join(','))}` : '';
      window.open(`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`Site Visit — ${deal.name}`)}&dates=${fmt(start)}/${fmt(end)}${location}${guests}&details=${encodeURIComponent(description)}`, '_blank', 'noopener');
      logged(' — via Google Calendar popup');
      toast('⚠ Could not send it directly — opened Google Calendar to finish it there (mark optional guests there)');
    } finally {
      setCreatingVisit(false);
    }
  };

  // Persist the chosen time to the DB without opening Google Calendar.
  const saveMeet = (deal: Deal, stageName: string) => {
    if (!meetWhen) return;
    const label = meetingType === 'phone' ? 'Phone consultation' : 'Virtual F2F meeting';
    setMeetByDeal((p) => ({ ...p, [deal.id]: { when: meetWhen } }));
    setNotesByDeal((p) => ({ ...p, [deal.id]: [...(p[deal.id] || []), { id: String(Date.now()), text: `${label} saved for ${new Date(meetWhen).toLocaleString()}`, stageName, date: fmtWhen() }] }));
    setLeadDetails((p) => ({ ...p, [deal.id]: { ...(p[deal.id] || baseLead(deal)), meetingType, meetingAgenda } as NewLead }));
    auditSave(deal, { leadName: deal.name, phone: deal.phone || '', virtualMeetingAt: meetWhen, meetingType, meetingAgenda }, `${label} saved for ${new Date(meetWhen).toLocaleString()}`);
    toast('Meeting time saved');
  };
  const saveVisit = (deal: Deal, stageName: string) => {
    if (!visitWhen) return;
    setVisitByDeal((p) => ({ ...p, [deal.id]: { when: visitWhen } }));
    setNotesByDeal((p) => ({ ...p, [deal.id]: [...(p[deal.id] || []), { id: String(Date.now()), text: `Site visit saved for ${new Date(visitWhen).toLocaleString()}`, stageName, date: fmtWhen() }] }));
    auditSave(deal, { leadName: deal.name, phone: deal.phone || '', siteVisitAt: visitWhen }, `Site visit saved for ${new Date(visitWhen).toLocaleString()}`);
    toast('Site visit time saved');
  };

  // ---- Zoning Analysis image uploads (stored as data URLs on the lead) ----
  const parseImgs = (s?: string): { name: string; dataUrl: string }[] => { try { return s ? JSON.parse(s) : []; } catch { return []; } };
  const saveZoningImages = (deal: Deal, imgs: { name: string; dataUrl: string }[]) => {
    const json = JSON.stringify(imgs);
    setLeadDetails((p) => ({ ...p, [deal.id]: { ...(p[deal.id] || BLANK_LEAD), zoningImages: json } }));
    auditSave(deal, { leadName: deal.name, phone: deal.phone || '', zoningImages: json }, `Zoning images updated (${imgs.length} on file)`);
  };
  const addZoningFiles = (deal: Deal, files: FileList | null) => {
    if (!files || !files.length) return;
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (list.some((f) => f.size > 2_000_000)) toast('Images over 2MB were skipped');
    const use = list.filter((f) => f.size <= 2_000_000).slice(0, 8);
    if (!use.length) return;
    Promise.all(use.map((f) => new Promise<{ name: string; dataUrl: string }>((res) => { const r = new FileReader(); r.onload = () => res({ name: f.name, dataUrl: String(r.result) }); r.readAsDataURL(f); })))
      .then((imgs) => { saveZoningImages(deal, [...parseImgs(leadDetails[deal.id]?.zoningImages), ...imgs]); toast(`${imgs.length} image(s) added`); });
  };
  const removeZoningImage = (deal: Deal, idx: number) => { saveZoningImages(deal, parseImgs(leadDetails[deal.id]?.zoningImages).filter((_, i) => i !== idx)); };

  // ---- Zoning Code Analysis structured form (stored as a JSON field map on the lead) ----
  const parseZA = (s?: string): Record<string, string> => { try { return s ? JSON.parse(s) : {}; } catch { return {}; } };
  const setZAField = (deal: Deal, key: string, val: string) => {
    setLeadDetails((p) => {
      const base = p[deal.id] || baseLead(deal);
      const next = JSON.stringify({ ...parseZA(base.zoningAnalysis), [key]: val });
      return { ...p, [deal.id]: { ...base, zoningAnalysis: next } };
    });
  };
  const saveZoningAnalysis = (deal: Deal) => {
    const json = (leadDetails[deal.id]?.zoningAnalysis) || '{}';
    void auditSave(deal, { leadName: deal.name, phone: deal.phone || '', zoningAnalysis: json }, 'Zoning code analysis saved', 'Zoning analysis saved');
  };

  const setFit = (dealId: string, key: string, label: string) =>
    setFitByDeal((p) => ({ ...p, [dealId]: { ...(p[dealId] || {}), [key]: label } }));
  const saveFit = (deal: Deal) => {
    const selections = fitByDeal[deal.id] || {};
    const score = scoreFor(scoringTemplate, selections);
    auditSave(deal, { leadName: deal.name, phone: deal.phone || '', fitScore: score, fitSelections: selections }, `Fit score recorded: ${score} / ${totalPossible(scoringTemplate)}`);
    toast(`Fit score saved: ${score} / ${totalPossible(scoringTemplate)}`);
  };

  const filtered = roleFilter === 'all' ? data : data.filter((d) => {
    const st = STAGES.find((s) => s.key === d.stage);
    return st && (roleFilter === 'pc' ? st.owner === 'PC' : st.owner === 'PM');
  });

  const selected = selectedId ? data.find((d) => d.id === selectedId) : null;
  // Opening a lead on Site Visit: its guests start as the client plus the default team.
  const visitFor = selected?.stage === 'site_visit' ? selected : null;
  useEffect(() => {
    if (!visitFor) return;
    let live = true;
    const start = (team: Guest[]) => { if (live) setVisitGuests(inviteGuests(team, { name: visitFor.client || visitFor.name, email: visitFor.email })); };
    setVisitNotes(''); setVisitAgenda(null); setVisitZoning(false);
    if (visitTeam) start(visitTeam);
    else api.scheduling.siteVisitTeam().then((t) => { const team = Array.isArray(t) ? t : []; setVisitTeam(team); start(team); }).catch(() => start([]));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset per lead, not per edit
  }, [visitFor?.id]);
  // Opening a different lead starts its trail at the most recent page.
  useEffect(() => { setAuditPage(0); }, [selectedId]);
  const selectedStage = selected ? STAGES.find((st) => st.key === selected.stage) : null;
  useEffect(() => { setViewStageKey(null); }, [selected?.id]);
  const shownStage = (selected && viewStageKey && STAGES.find((st) => st.key === viewStageKey)) || selectedStage;
  const shownKey = shownStage?.key || selected?.stage || '';
  const viewingPast = !!selected && !!shownStage && shownStage.key !== selected.stage;
  const [pastEdit, setPastEdit] = useState(false);
  useEffect(() => { setPastEdit(false); }, [viewStageKey, selected?.id]);
  // Slide 20: an orange dot by Selected Stage Data when the lead's collected data was changed
  // from the original; red while there's a change by someone else you haven't looked at.
  const [stageChange, setStageChange] = useState<{ at: string; by?: string } | null>(null);
  const [stageSeen, setStageSeen] = useState<string | undefined>(undefined);
  const stampNow = selected ? leadDetails[selected.id]?.updatedAt : undefined;
  useEffect(() => {
    const id = selected?.id;
    setStageChange(null);
    if (!id) return;
    setStageSeen(readSeen('lead.' + id).stage);
    let live = true;
    api.leads.history(id).then((v: any) => {
      if (!live || !Array.isArray(v)) return;
      const hit = v.find((x: any) => Object.values(x?.changes || {}).some((c: any) => !(c?.from === null || c?.from === undefined || c?.from === '' || (Array.isArray(c?.from) && !c.from.length))));
      setStageChange(hit ? { at: hit.at, by: hit.by } : null);
    }).catch(() => { /* no history */ });
    return () => { live = false; };
  }, [selected?.id, stampNow]);
  const stageFresh = isNewChange(stageChange || undefined, stageSeen, currentUser?.name);
  // Looking at the tab marks it seen -- red shows for the rest of this look, orange next time.
  useEffect(() => { if (selected?.id && detailTab === 'overview' && stageChange) markSeen('lead.' + selected.id, 'stage'); }, [selected?.id, detailTab, stageChange]);
  /** The lead's details, section by section (Full Details; the client's part shows on the Client tab -- Dec 4). */
  const leadSections = (selected: Deal) => {
                const ld = leadDetails[selected.id];
                const sections: { key: string; title: string; rows: [string, string, string?][] }[] = [
                  { key: 'contact', title: '1. Contact', rows: [['Lead Name', selected.name], ['First Name', ld?.firstName || '', 'firstName'], ['Last Name', ld?.lastName || '', 'lastName'], ['Go-By Name', ld?.goByName || '', 'goByName'], ['Business / Project Name', ld?.businessName || '', 'businessName'], ['Pronouns', ld?.pronouns || '', 'pronouns'], ['Pronunciation', ld?.namePronunciation || '', 'namePronunciation'], ['Phone', selected.phone], ['Email', selected.email], ['Primary Point of Contact', ld?.primaryPointOfContact || '', 'primaryPointOfContact'], ['Preferred Contact Method', contactMatrixSummary(ld?.preferredContactMatrix) || ld?.preferredContactMethod || '', 'preferredContactMatrix'],
                    ...(ld?.additionalContacts || []).flatMap((c, i) => ([
                      [`Contact ${i + 2} — Name`, [c.firstName, c.lastName].filter(Boolean).join(' ') || c.goByName || '', 'additionalContacts'],
                      [`Contact ${i + 2} — Phone`, c.phone || '', 'additionalContacts'],
                      [`Contact ${i + 2} — Email`, c.email || '', 'additionalContacts'],
                      [`Contact ${i + 2} — Preferred Contact Method`, c.preferredContactMethod || '', 'additionalContacts'],
                    ] as [string, string, string?][])),
                  ] },
                  { key: 'source', title: '2. Source', rows: [['Lead Source', ld?.leadSource || selected.source || '', 'leadSource'], ['Referred By', ld?.leadSourceReferrerName || '', 'leadSourceReferrerName'], ['Referrer Phone', ld?.leadSourceReferrerPhone || '', 'leadSourceReferrerPhone'], ['Where It Was', ld?.leadSourceEventDetail || '', 'leadSourceEventDetail']] },
                  { key: 'location', title: '3. Location', rows: [['Street Address', ld?.projectStreetAddress || '', 'projectStreetAddress'], ['Street Name', ld?.projectStreetName || '', 'projectStreetName'], ['City', ld?.projectCity || '', 'projectCity'], ['ZIP', ld?.projectZipCode || '', 'projectZipCode'], ['Address 2', ld?.projectAddress2 || '', 'projectAddress2'], ['Owner or Tenant', ld?.occupancyStatus || '', 'occupancyStatus'], ['County', ld?.countyLocation || '', 'countyLocation'], ['HOA', ld?.hasHOA || '', 'hasHOA'],
                    ...(ld?.addresses?.businessMailing ? ([
                      ['Business Mailing — Street', ld.addresses.businessMailing.street || '', 'addresses'],
                      ['Business Mailing — Unit', ld.addresses.businessMailing.unit || '', 'addresses'],
                      ['Business Mailing — City', ld.addresses.businessMailing.city || '', 'addresses'],
                      ['Business Mailing — State', ld.addresses.businessMailing.state || '', 'addresses'],
                      ['Business Mailing — ZIP', ld.addresses.businessMailing.zip || '', 'addresses'],
                      ['Business Mailing — County', ld.addresses.businessMailing.county || '', 'addresses'],
                    ] as [string, string, string?][]) : []),
                  ] },
                  { key: 'project', title: '4. Project', rows: [['Property Type', ld?.propertyType || '', 'propertyType'], ['Potential Project Type', ld?.potentialProjectType || '', 'potentialProjectType'], ['Contract Type', ld?.contractType || '', 'contractType'], ['Homework Completed', (ld?.homeworkCompleted || []).join(', '), 'homeworkCompleted'], ['Vision / Scope', ld?.projectVision || selected.notes || '', 'projectVision'], ['Website', ld?.website || '', 'website']] },
                  { key: 'budget', title: '5. Budget & Timeline', rows: [['Reason for Project', ld?.reasonForProject || '', 'reasonForProject'], ['Budget Position', ld?.budgetPosition || '', 'budgetPosition'], ['Funding Status', ld?.fundingStatus || '', 'fundingStatus'], ['Desired Start', ld?.desiredStart || '', 'desiredStart'], ['Design Duration', ld?.designDuration || '', 'designDuration'], ['Construction Duration', ld?.constructionDuration || '', 'constructionDuration'], ...(ld?.expectedDuration ? [['Expected Duration (earlier, overall)', ld.expectedDuration, 'expectedDuration'] as [string, string, string]] : []), ['Length of Ownership', ld?.expectedLengthOfOwnership || '', 'expectedLengthOfOwnership']] },
                  // Nov 28 deck (slide 16): the Client Card is part of the Client Profile -- one form, one place.
                  { key: 'clientProfile', title: '6. Client Profile', rows: [['Decision Makers (who has authority)', ld?.decisionMakers || '', 'decisionMakers'], ['Client Personality', ld?.clientPersonality || '', 'clientPersonality'],
                    ...CLIENT_FACTS.map((f) => [f.label, (ld as any)?.clientBackground?.facts?.[f.key] || '', 'clientBackground'] as [string, string, string]),
                    ...(((ld as any)?.clientBackground?.notes || []) as { text: string; at: string; by?: string }[]).slice().sort((a, b) => (b.at || '').localeCompare(a.at || ''))
                      .map((n) => [`Background note · ${new Date(n.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}${n.by ? ` · ${n.by}` : ''}`, n.text, 'clientBackground'] as [string, string, string]),
                  ] },
                ].map((s) => ({
                  key: s.key,
                  title: s.title,
                  rows: [
                    ...s.rows.filter(([, val]) => val && String(val).trim()),
                    ...(ld?.sectionNotes?.[s.key] ? [['Notes', String(ld.sectionNotes[s.key]), 'sectionNotes']] : []),
                    ...(ld?.sectionCustomFields?.[s.key] || []).filter((f) => f.label || f.value).map((f) => [f.label || 'Custom field', f.value || '', 'sectionCustomFields']),
                  ] as [string, string, string?][],
                })).filter((s) => s.rows.length > 0);
    return sections;
  };
  // Opening a lead re-reads its saved details, so the panel (e.g. the Site
  // Visit address) never shows a stale or partial copy from page load.
  useEffect(() => {
    const id = selected?.id;
    if (!id) return;
    api.leads.get(id)
      .then((fresh: any) => { if (fresh?.id) setLeadDetails((p) => ({ ...p, [id]: newerLead({ ...BLANK_LEAD, ...(p[id] || {}), ...fresh } as NewLead, p[id]) })); })
      .catch(() => { /* no lead record yet */ });
  }, [selected?.id]);
  // The open lead's files (Site Visit photos, surveys, plans), tagged by stage.
  const leadFiles = useLeadFiles(selected?.id);

  // Initial Questions answers save as they're typed, like the form; "Save Lead
  // Details" still marks the stage done (and needs every answer).
  const iqId = selected?.stage === 'initial_questions' ? selected.id : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const iqSaved = useMemo(() => (iqId ? leadDetailsRef.current[iqId] ?? null : null), [iqId, !!(iqId && leadDetails[iqId])]);
  const iqAuto = useAutosave<NewLead>({
    draft: (iqId && leadDetails[iqId]) || ({} as NewLead), saved: iqSaved, resetKey: 'iq-' + (iqId || 'none'),
    fields: iqId && leadDetails[iqId] ? (Object.keys(leadDetails[iqId]).filter((k) => !LEAD_SKIP.includes(k)) as (keyof NewLead)[]) : [],
    enabled: !!iqId && !!iqSaved, label: 'lead',
    save: async (changes, { draft }) => {
      const id = iqId!;
      const { patch } = leadPatch(changes, draft);
      const saved: any = await api.leads.update(id, { ...patch, expectedUpdatedAt: leadStamp(id, leadDetailsRef.current[id]?.updatedAt) });
      noteLeadStamp(id, saved?.updatedAt);
      return { ...draft, updatedAt: saved?.updatedAt };
    },
    onSaved: (row, sent) => { if (iqId) setLeadDetails((p) => ({ ...p, [iqId]: mergeSaved(p[iqId] || row, row, sent) })); },
  });
  // Leaving a lead's Initial Questions: record what was edited there, once.
  const prevIq = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevIq.current;
    if (prev && prev !== iqId) auditLeadEdits(prev, leadDetailsRef.current[prev]);
    prevIq.current = iqId;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iqId]);

  const totalValue = data.reduce((s, d) => s + parseFloat(String(d.value).replace(/[^0-9.]/g, '') || '0') * 1000, 0);
  const overdueCount = data.filter((d) => d.status === 'overdue').length;
  const avgDays = Math.round(data.reduce((s, d) => s + d.daysInStage, 0) / data.length);

  const onDragStart = (e: React.DragEvent, id: string) => {
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
    setDragging(id);
  };
  /** Whether this lead's delivery method rules a stage out. */
  const blockedFor = (dealId: string, stageKey: string) =>
    stageBlockedFor(leadDetails[dealId]?.contractType, stageKey);

  /**
   * The next stage this lead may actually enter — stages ruled out by its
   * delivery method are stepped over rather than blocking the button.
   */
  const nextStageFor = (deal: Deal) => {
    for (let i = deal.stageIdx + 1; i < STAGE_KEYS.length; i += 1) {
      const key = STAGE_KEYS[i];
      if (!blockedFor(deal.id, key)) return { key, idx: i, name: STAGES[i]?.name || key };
    }
    return null;
  };

  const prevStageFor = (deal: Deal) => previousStage(deal.stageIdx, (key) => blockedFor(deal.id, key));
  /** Move a lead back without dragging; the reason (optional) goes in its timeline. */
  const moveBack = (deal: Deal, to: { key: string; idx: number; name: string } | null) => {
    if (!to) return;
    const reason = window.prompt(`Move “${deal.name}” back to ${to.name}? Add a reason for the timeline (optional).`, '');
    if (reason === null) return;
    applyOverride(deal.id, { stage: to.key, stageIdx: to.idx, daysInStage: 0, status: 'in_progress' });
    if (reason.trim()) logEvent(deal.id, `Moved back to ${to.name}: ${reason.trim()}`);
  };

  /** Who's free at the picked time: you and the office calendars (Settings → Scheduling). */
  const availabilityStrip = (when: string, minutes: number) => {
    if (!when || !(scheduleCalendars.length > 0 || myCalendarConnected) || when.slice(0, 10) !== availWhen.slice(0, 10)) return null;
    return (
                    <div style={{ marginBottom: 10, padding: '8px 10px', background: 'var(--surface)', borderRadius: 8 }}>
                      <div style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--c-9aa39d)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
                        Availability on {new Date(when).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                      </div>
                      {availabilityLoading ? (
                        <div style={{ fontSize: 11, color: 'var(--c-9aa39d)' }}>Checking…</div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                          {myCalendarConnected && (() => {
                            const pickedMs = new Date(when).getTime();
                            const conflict = myEvents?.some((b) => !b.allDay && pickedMs < new Date(b.end).getTime() && pickedMs + minutes * 60000 > new Date(b.start).getTime());
                            return (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
                                <span style={{ width: 6, height: 6, borderRadius: 999, flexShrink: 0, background: myEvents === null ? 'var(--c-d6ded8)' : conflict ? '#C0392B' : 'var(--success)' }} />
                                <span style={{ fontWeight: 600, color: 'var(--ink)' }}>You</span>
                                <span style={{ color: 'var(--muted)', marginLeft: 'auto' }}>
                                  {myEvents === null ? "can't check" : conflict ? 'busy at this time' : 'free'}
                                </span>
                              </div>
                            );
                          })()}
                          {availability.map((a) => {
                            const pickedMs = new Date(when).getTime();
                            const conflict = a.busy?.some((b) => pickedMs < new Date(b.end).getTime() && pickedMs + minutes * 60000 > new Date(b.start).getTime());
                            return (
                              <div key={a.email} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
                                <span style={{ width: 6, height: 6, borderRadius: 999, flexShrink: 0, background: a.busy === null ? 'var(--c-d6ded8)' : conflict ? '#C0392B' : 'var(--success)' }} />
                                <span style={{ fontWeight: 600, color: 'var(--ink)' }}>{a.name || a.email}</span>
                                <span style={{ color: 'var(--muted)', marginLeft: 'auto' }}>
                                  {a.busy === null ? "can't check" : conflict ? 'busy at this time' : 'free'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                      {!myCalendarConnected && (
                        <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 6 }}>
                          Connect your own calendar under Settings → My Calendar to see your availability here too.
                        </div>
                      )}
                    </div>
    );
  };

  /**
   * "Move to…" in the lead panel (Oct 26 review notes): straight to any stage, e.g.
   * Project Programming → Hold - 3 Months, with the same rules as dragging (a dead
   * stage asks why; a referral asks who it went to).
   */
  const moveTo = (deal: Deal, stageKey: string) => {
    const target = STAGES.find((st) => st.key === stageKey);
    if (!target || stageKey === deal.stage) return;
    if (blockedFor(deal.id, stageKey)) {
      toast(`⚠ ${target.name} doesn't apply to a ${deliveryCode(leadDetails[deal.id]?.contractType)} lead`);
      return;
    }
    if (stageKey === 'referred_monitoring') {
      const who = window.prompt(`Who was “${deal.name}” referred to? (name, company)`, '');
      if (who === null) return;
      const [name, ...company] = who.split(',');
      void confirmReject(deal, 'referred', { name: name || '', company: company.join(',').trim(), contact: '' });
      return;
    }
    applyOverride(deal.id, { stage: stageKey, stageIdx: stageIndex(stageKey), daysInStage: 0, status: 'in_progress' });
  };

  const onDrop = (e: React.DragEvent, stageKey: string, stageIdx: number) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain');
    setDragging(null);
    setDragOver(null);
    if (!id) return;
    if (blockedFor(id, stageKey)) {
      const code = deliveryCode(leadDetails[id]?.contractType);
      toast(`⚠ ${STAGES.find((st) => st.key === stageKey)?.name} doesn't apply to a ${code} lead`);
      return;
    }
    applyOverride(id, { stage: stageKey, stageIdx, daysInStage: 0, status: 'in_progress' });
  };

  const stats = [
    { label: 'Active Deals', value: data.filter(isOpenDeal).length.toString(), color: 'var(--forest)' },
    { label: 'Pipeline Value', value: '$' + (totalValue / 1000000).toFixed(1) + 'M', color: 'var(--success)' },
    { label: 'Overdue', value: overdueCount.toString(), color: overdueCount > 0 ? '#B8410F' : 'var(--c-9aa39d)' },
    { label: 'Avg Days in Stage', value: avgDays.toString(), color: '#D2822E' },
  ];

  const roleTabs: { r: 'all' | 'pc' | 'pm'; label: string }[] = [
    { r: 'all', label: 'All Stages' },
    { r: 'pc', label: 'PC — Client Coordinator' },
    { r: 'pm', label: 'PM — Project Manager' },
  ];

  return (
    <div style={{ display: 'flex', gap: 0, height: isMobile ? 'calc(100vh - 120px)' : 'calc(100vh - 64px - 56px)', margin: isMobile ? '-16px -14px' : '-28px -32px', animation: 'fadeIn 0.3s ease' }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', paddingTop: isMobile ? 12 : 20, minWidth: 0 }}>
        {noteTask && (
          <NewTaskDrawer
            onClose={() => setNoteTask(null)}
            onCreated={(c) => {
              logEvent(noteTask.dealId, `Note converted to task: ${noteTask.text}`);
              setSelectedId(noteTask.dealId);
              setDetailTab('tasks');
              if (c?.task?.id) setConvertedTaskId(c.task.id);
            }}
            fixedProject={{ id: noteTask.dealId, name: noteTask.dealName }}
            sections={Array.from(new Set([...STAGES.map((s) => s.name), noteTask.stageName]))}
            defaultSection={noteTask.stageName}
            defaultDescription={noteTask.text}
          />
        )}
        {/* Stats bar */}
        <div style={{ display: 'flex', flexWrap: isMobile ? 'wrap' : 'nowrap', gap: 10, padding: isMobile ? '0 14px 12px' : '0 20px 12px', flexShrink: 0 }}>
          {stats.map((st) => (
            <div key={st.label} style={{ flex: isMobile ? '1 1 calc(50% - 5px)' : 1, padding: '12px 14px', background: 'var(--surface)', borderRadius: 10, border: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
              <div style={{ fontSize: 9, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)' }}>{st.label}</div>
              <div style={{ fontFamily: BG, fontSize: 20, fontWeight: 700, color: st.color, marginTop: 2 }}>{st.value}</div>
            </div>
          ))}
        </div>

        {/* Role filter + legend */}
        <div style={{ display: 'flex', gap: 6, padding: isMobile ? '0 14px 12px' : '0 20px 12px', flexShrink: 0, flexWrap: 'wrap' }}>
          {roleTabs.map(({ r, label }) => {
            const active = roleFilter === r;
            return (
              <div key={r} onClick={() => setRoleFilter(r)} style={{ padding: '6px 14px', borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: 'pointer', background: active ? (r === 'pc' ? 'var(--c-d2ead3)' : r === 'pm' ? 'var(--mint)' : 'var(--ink)') : 'var(--surface)', color: active ? (r === 'all' ? 'white' : r === 'pc' ? 'var(--success)' : 'var(--forest)') : 'var(--muted)', border: '1px solid ' + (active ? 'transparent' : 'rgba(var(--rgb-shade), 0.08)') }}>{label}</div>
            );
          })}
          <div onClick={() => setShowClosed((v) => { const n = !v; try { localStorage.setItem('origami.pipeline.showClosed', n ? '1' : ''); } catch { /* private mode */ } return n; })}
            style={{ padding: '6px 14px', borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: 'pointer', background: showClosed ? 'var(--ink)' : 'var(--surface)', color: showClosed ? 'white' : 'var(--muted)', border: '1px solid rgba(var(--rgb-shade), 0.08)' }}>
            {showClosed ? '✓ ' : ''}Show closed & cancelled
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 12 }}>
            {([['var(--success)', 'PC'], ['var(--forest)', 'PM'], ['var(--gold)', 'Auto']] as [string, string][]).map(([c, l]) => (
              <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <div style={{ width: 8, height: 8, borderRadius: 2, background: c }} />
                <span style={{ fontSize: 10, color: 'var(--muted)', fontWeight: 500 }}>{l}</span>
              </div>
            ))}
            <div
              onClick={() => setShowArchived((v) => !v)}
              title="Archived leads are hidden by default"
              style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '6px 12px', borderRadius: 999, fontSize: 11, fontWeight: 600, cursor: 'pointer', border: '1px solid rgba(var(--rgb-shade), 0.1)', background: showArchived ? 'var(--mist)' : 'var(--surface)', color: showArchived ? 'var(--forest)' : 'var(--muted)' }}
            >
              {showArchived ? 'Hide archived' : 'Show archived'}
            </div>
            <div onClick={openNewLead} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 15px', borderRadius: 999, background: 'var(--forest)', color: 'white', fontSize: 12, fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 14px rgba(var(--rgb-forest), 0.22)' }}>
              <span style={{ fontSize: 14, lineHeight: 1 }}>+</span> New Lead
            </div>
          </div>
        </div>

        {/* Kanban */}
        <div style={{ flex: 1, overflowX: 'auto', overflowY: 'hidden', padding: isMobile ? '0 14px 16px' : '0 20px 20px' }}>
          <div style={{ display: 'flex', gap: 10, height: '100%', minWidth: 'max-content' }}>
            {STAGES.filter((st) => (showClosed || !st.isClosed) && (roleFilter === 'all' || (roleFilter === 'pc' ? st.owner === 'PC' : st.owner === 'PM'))).map((stage) => {
              const cards = filtered.filter((d) => d.stage === stage.key);
              const isDragOver = dragOver === stage.key;
              // Dim the columns the card being dragged is not allowed into.
              const isBlocked = !!dragging && blockedFor(dragging, stage.key);
              return (
                <div key={stage.key} onDragOver={(e) => { if (dragging && blockedFor(dragging, stage.key)) { e.dataTransfer.dropEffect = 'none'; return; } e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (dragOver !== stage.key) setDragOver(stage.key); }} onDragLeave={() => { if (dragOver === stage.key) setDragOver(null); }} onDrop={(e) => onDrop(e, stage.key, stage.idx)} style={{ width: 200, flexShrink: 0, display: 'flex', flexDirection: 'column', background: isDragOver ? 'var(--mist)' : 'var(--panel)', borderRadius: 'var(--r-12)', border: isDragOver ? '2px dashed var(--muted)' : '1px solid rgba(var(--rgb-shade), 0.04)', maxHeight: '100%', opacity: isBlocked ? 0.35 : 1, transition: 'background 0.15s, border 0.15s, opacity 0.15s' }}>
                  <div style={{ padding: '10px 10px 8px', borderTop: `3px solid ${stage.color}`, borderTopLeftRadius: 11, borderTopRightRadius: 11, borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)', background: stage.colorBg, flexShrink: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                      <div style={{ width: 6, height: 6, borderRadius: 2, background: stage.color }} />
                      <div style={{ fontSize: 11, fontWeight: 700, color: stage.color, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{stage.name}</div>
                      <span style={{ fontSize: 10, fontWeight: 700, color: stage.color, background: 'rgba(255,255,255,0.7)', padding: '1px 6px', borderRadius: 999 }}>{cards.length}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span style={{ fontSize: 9, fontWeight: 600, color: stage.ownerColor, background: 'rgba(255,255,255,0.75)', padding: '1px 6px', borderRadius: 999 }}>{stage.owner}</span>
                      {!slaExempt(stage) && !!slaDays[stage.key] && (
                        <span title="Response-time target for this stage — set under Settings → CRM Response Times" style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 9, fontWeight: 600, color: 'var(--muted)', background: 'rgba(255,255,255,0.75)', padding: '1px 6px', borderRadius: 999 }}>
                          <svg width={7} height={7} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}><circle cx={12} cy={12} r={10} /><polyline points="12 6 12 12 16 14" /></svg>
                          {slaDays[stage.key]}d target
                        </span>
                      )}
                    </div>
                  </div>
                  <div style={{ padding: 6, flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {cards.map((d) => {
                      const ss = STATUS_STYLES[d.status] || { label: d.status || 'Active', bg: '#E8E8E8', color: '#555', dot: '#999' };
                      const isSelected = selectedId === d.id;
                      const isDraggingCard = dragging === d.id;
                      const sla = slaState(d, slaDays, stage);
                      // The delivery method reads as a code on the card, so the
                      // board says at a glance where a lead is likely to go next.
                      const delivery = findContractType(leadDetails[d.id]?.contractType);
                      return (
                        <div key={d.id} className={d.status === 'accepted' ? 'deal-accepted' : sla?.overdue ? 'sla-overdue' : undefined} draggable onDragStart={(e) => onDragStart(e, d.id)} onDragEnd={() => { setDragging(null); setDragOver(null); }} onClick={() => { setSelectedId(d.id); setDetailTab('overview'); setNoteDraft(''); setEditingNoteId(null); setMeetWhen(meetByDeal[d.id]?.when || ''); setVisitWhen(visitByDeal[d.id]?.when || ''); setVisitAgenda(null); setMeetingType((leadDetails[d.id]?.meetingType as 'video' | 'phone') || 'video'); setMeetingAgenda(leadDetails[d.id]?.meetingAgenda || defaultAgenda); setRejectChoice(null); }} style={{ background: isSelected ? 'var(--mist)' : 'var(--surface)', borderRadius: 8, padding: 10, border: '1px solid ' + (isSelected ? 'var(--muted)' : 'rgba(var(--rgb-shade), 0.05)'), borderLeft: outcomeOf(d) ? `3px solid ${REJECTION_STYLE[outcomeOf(d)]?.c || 'rgba(var(--rgb-shade), 0.05)'}` : undefined, cursor: 'grab', boxShadow: isSelected ? '0 0 0 2px rgba(210,130,46,0.15)' : '0 1px 3px rgba(var(--rgb-shade), 0.04)', opacity: isDraggingCard ? 0.4 : 1, transition: 'opacity 0.15s' }}>
                          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--ink)', lineHeight: 1.3, marginBottom: 6 }}>{d.name}</div>
                          <div style={{ fontSize: 10, color: 'var(--muted)', marginBottom: 6 }}>{[leadDetails[d.id]?.firstName, leadDetails[d.id]?.lastName].filter(Boolean).join(' ') || d.client}</div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', marginBottom: 6 }}>
                            {outcomeOf(d) && REJECTION_STYLE[outcomeOf(d)] && (
                              <span style={{ padding: '1px 6px', borderRadius: 999, fontSize: 9, fontWeight: 600, background: REJECTION_STYLE[outcomeOf(d)].bg, color: REJECTION_STYLE[outcomeOf(d)].c }}>{REJECTION_STYLE[outcomeOf(d)].label(d)}</span>
                            )}
                            <span style={{ padding: '1px 6px', borderRadius: 999, fontSize: 9, fontWeight: 600, background: ss.bg, color: ss.color }}>{ss.label}</span>
                            <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--forest)' }}>{d.value}</span>
                            {delivery && (
                              <span title={`${delivery.label} — ${delivery.detail}`} style={{ padding: '1px 6px', borderRadius: 4, fontSize: 9, fontWeight: 800, letterSpacing: '0.04em', background: DELIVERY_STYLE[delivery.code].bg, color: DELIVERY_STYLE[delivery.code].c }}>
                                {delivery.code}
                              </span>
                            )}
                            {(() => {
                              if (!sla) return null;
                              const tone = sla.overdue
                                ? { bg: '#F2DFD4', c: '#8E2E0A' }
                                : sla.dueSoon ? { bg: 'var(--amber-light)', c: '#93520F' } : { bg: '#E8EFE9', c: '#3F6B52' };
                              return (
                                <span
                                  className={sla.overdue ? 'sla-overdue' : undefined}
                                  title={`Target: act within ${sla.days} day${sla.days === 1 ? '' : 's'} of entering ${stage.name}`}
                                  style={{ display: 'inline-flex', alignItems: 'center', gap: 3, padding: '1px 6px', borderRadius: 999, fontSize: 9, fontWeight: 700, background: tone.bg, color: tone.c }}
                                >
                                  <svg width={8} height={8} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}><circle cx={12} cy={12} r={10} /><polyline points="12 6 12 12 16 14" /></svg>
                                  {sla.label}
                                </span>
                              );
                            })()}
                            {d.holdUntil && (
                              <span style={{ padding: '1px 6px', borderRadius: 999, fontSize: 9, fontWeight: 600, background: holdDue(d.holdUntil) ? '#F2DFD4' : 'var(--amber-light)', color: holdDue(d.holdUntil) ? '#8E2E0A' : '#93520F' }}>
                                {holdDue(d.holdUntil) ? 'Due' : d.holdUntil.slice(5)}
                              </span>
                            )}
                            {d.archived && <span style={{ padding: '1px 6px', borderRadius: 999, fontSize: 9, fontWeight: 600, background: 'var(--c-efede8)', color: 'var(--muted)' }}>Archived</span>}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <svg width={10} height={10} viewBox="0 0 24 24" fill="none" style={{ stroke: d.daysInStage > 4 ? '#B8410F' : 'var(--muted)' }} strokeWidth={2}><circle cx={12} cy={12} r={10} /><polyline points="12 6 12 12 16 14" /></svg>
                              <span style={{ fontSize: 9, fontWeight: 600, color: d.daysInStage > 4 ? '#B8410F' : 'var(--muted)' }}>{d.daysInStage}d</span>
                            </div>
                            <div style={{ width: 18, height: 18, borderRadius: 999, background: d.assigneeInit === '?' ? '#D5D3CC' : 'var(--sidebar)', display: 'grid', placeItems: 'center', fontSize: 7, fontWeight: 700, color: 'white' }}>{d.assigneeInit}</div>
                          </div>
                        </div>
                      );
                    })}
                    {cards.length === 0 && (dealsLoaded ? <div style={{ padding: '16px 8px', textAlign: 'center', fontSize: 10, color: 'var(--c-9aa39d)', fontStyle: 'italic' }}>No deals</div> : <Skeleton rows={2} height={48} label="Loading leads…" />)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Detail panel */}
      {selected && selectedStage && (
        <div style={isMobile
          ? { position: 'fixed', inset: 0, zIndex: 120, background: 'var(--surface)', display: 'flex', flexDirection: 'column', overflow: 'hidden', animation: 'fadeIn 0.2s ease' }
          : { position: 'relative', width: panelWidth, flexShrink: 0, borderLeft: '1px solid rgba(var(--rgb-shade), 0.06)', background: 'var(--surface)', display: 'flex', flexDirection: 'column', overflow: 'hidden', animation: 'fadeIn 0.2s ease' }}>
          {/* Drag handle — resize the panel by dragging its left edge */}
          {!isMobile && (
            <div onMouseDown={startResize} title="Drag to resize" style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: 8, cursor: 'ew-resize', zIndex: 5, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ width: 3, height: 34, borderRadius: 3, background: 'var(--c-d6e0d7)' }} />
            </div>
          )}
          {/* Scrollable content region */}
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
          {/* Dec 4 sync (Edward): on a computer the top of the lead (stages, name, tabs) stays put and only the rest scrolls; on a phone it scrolls away as before. */}
          <div className="lead-head" style={isMobile ? undefined : { position: 'sticky', top: 0, zIndex: 4, background: 'var(--surface)' }}>
          {/* Top bar */}
          <div style={{ padding: '14px 20px 0', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--muted)' }}>{selected.id} {DOT} {selected.source}</div>
            <div onClick={() => setSelectedId(null)} style={{ width: 28, height: 28, borderRadius: 8, display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
              <svg width={14} height={14} viewBox="0 0 24 24" fill="none" style={{ stroke: 'var(--muted)' }} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><line x1={18} y1={6} x2={6} y2={18} /><line x1={6} y1={6} x2={18} y2={18} /></svg>
            </div>
          </div>

          {/* Pipeline progress — Dec 4 sync (Edward): thicker stage buttons; click one to see what was
              collected there (the card stays put); each shows its days, red when over its target. */}
          {(() => {
            const days = stageDays(selected);
            const active = ACTIVE_STAGES;
            const curIdx = STAGE_KEYS.indexOf(selected.stage);
            return (
              <div style={{ padding: '10px 20px 12px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                <div style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)', marginBottom: 8 }}>Pipeline progress</div>
                <div className="lead-stages" style={{ display: 'flex', gap: 3, marginBottom: 6 }}>
                  {active.map((st, i) => {
                    const reached = curIdx < 0 ? i <= selected.stageIdx : i <= curIdx;
                    const d = days[st.key];
                    const target = Number(slaDays[st.key]) || 0;
                    const late = d != null && target > 0 && d > target;
                    const shown = shownKey === st.key;
                    return (
                      <button key={st.key} type="button" disabled={!reached} aria-pressed={shown}
                        title={`${st.name}${d != null ? ` — ${dayCount(d)} day${dayCount(d) === 1 ? '' : 's'}${target ? ` (target ${target})` : ''}` : ''}${reached ? ' · click to see what was collected' : ''}`}
                        onClick={() => { setViewStageKey(st.key === selected.stage ? null : st.key); setDetailTab('overview'); }}
                        style={{ flex: 1, minWidth: 0, padding: 0, border: 0, background: 'none', cursor: reached ? 'pointer' : 'default', display: 'grid', gap: 3 }}>
                        <span style={{ fontSize: 9.5, fontWeight: 700, color: late ? '#B3261E' : 'var(--muted)', height: 12, lineHeight: '12px' }}>{d != null && reached ? `${dayCount(d)}d` : ''}</span>
                        <span style={{ display: 'block', height: 14, borderRadius: 4, background: reached ? st.color : 'var(--c-d6e0d7)', outline: shown ? '2px solid var(--ink)' : 'none', outlineOffset: 1, opacity: reached ? 1 : 0.6 }} />
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5, color: 'var(--muted)', gap: 6 }}>
                  <span>{active[0]?.name}</span>
                  <span style={{ fontWeight: 700, color: (shownStage || selectedStage).color }}>{viewingPast ? `Viewing: ${shownStage!.name}` : STAGES[selected.stageIdx]?.name || selectedStage.name}</span>
                  <span>{active[active.length - 1]?.name}</span>
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--c-9aa39d)', marginTop: 4 }}>Select one to view in the Selected Stage Data window — the lead stays where it is.</div>
              </div>
            );
          })()}

          {/* Name + client + pills */}
          <div style={{ padding: '14px 20px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--ink)', lineHeight: 1.3 }}>{selected.name}</div>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--body)', margin: '4px 0 4px' }}>{[leadDetails[selected.id]?.firstName, leadDetails[selected.id]?.lastName].filter(Boolean).join(' ') || selected.client}</div>
            {(() => {
              const addr = leadAddress(leadDetails[selected.id]);
              return (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontSize: 12, color: 'var(--c-5c6b65)', margin: '0 0 10px' }}>
                  {addr ? <MapLink address={addr} /> : <span style={{ color: 'var(--c-9aa39d)' }}>No street address yet</span>}
                  {selected.phone && <PhoneLink phone={selected.phone} />}
                </div>
              );
            })()}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {/* Dec 4 sync (Edward): on schedule or delayed -- "in progress" didn't say much. Then the contract type. */}
              {(() => {
                const pd = proposalDates({ ...selected, createdAt: (selected as any).createdAt }, slaDays);
                const sla = slaState(selected, slaDays, selectedStage);
                if (selectedStage.isHold || selectedStage.isClosed) return <span style={{ padding: '3px 10px', borderRadius: 999, fontSize: 11, fontWeight: 600, background: (STATUS_STYLES[selected.status] || { bg: '#E8E8E8' }).bg, color: (STATUS_STYLES[selected.status] || { color: '#555' }).color }}>{(STATUS_STYLES[selected.status] || { label: selected.status }).label}</span>;
                const late = !!sla?.overdue || !!pd?.behind;
                return <span className="lead-schedule" title={late ? 'Behind the stage targets' : 'Within the stage targets'} style={{ padding: '3px 10px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: late ? '#F6DCD7' : 'var(--c-d2ead3)', color: late ? '#B3261E' : 'var(--success-deep)' }}>{late ? 'Delayed' : 'On schedule'}</span>;
              })()}
              {leadDetails[selected.id]?.contractType && <span title="Contract type" style={{ padding: '3px 10px', borderRadius: 999, fontSize: 11, fontWeight: 600, background: 'var(--c-efede8)', color: 'var(--ink)' }}>{leadDetails[selected.id]?.contractType}</span>}
              <span style={{ padding: '3px 10px', borderRadius: 999, fontSize: 11, fontWeight: 600, background: selectedStage.colorBg, color: selectedStage.color }}>{selectedStage.owner}: {selectedStage.name}</span>
              <span style={{ padding: '3px 10px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: 'var(--sand)', color: 'var(--ink)' }}>{selected.value}</span>
              {outcomeOf(selected) && REJECTION_STYLE[outcomeOf(selected)] && (
                <span style={{ padding: '3px 10px', borderRadius: 999, fontSize: 11, fontWeight: 600, background: REJECTION_STYLE[outcomeOf(selected)].bg, color: REJECTION_STYLE[outcomeOf(selected)].c }}>{REJECTION_STYLE[outcomeOf(selected)].label(selected)}</span>
              )}
              {selected.holdUntil && (
                <span title="When to pick this lead back up" style={{ padding: '3px 10px', borderRadius: 999, fontSize: 11, fontWeight: 600, background: holdDue(selected.holdUntil) ? '#F2DFD4' : 'var(--amber-light)', color: holdDue(selected.holdUntil) ? '#8E2E0A' : '#93520F' }}>
                  {holdDue(selected.holdUntil) ? 'Follow up now' : `Follow up ${selected.holdUntil}`}
                </span>
              )}
              {selected.archived && (
                <span style={{ padding: '3px 10px', borderRadius: 999, fontSize: 11, fontWeight: 600, background: 'var(--c-efede8)', color: 'var(--muted)' }}>Archived</span>
              )}
              <ClientScore compact score={(leadDetails[selected.id] as any)?.fitScore} />
              {/* Dec 4 sync (Edward): "right now I don't know how to add a task" -- one button on every lead. */}
              <button type="button" onClick={() => { setDetailTab('tasks'); setAddTaskNonce((n) => n + 1); }} title="New task on this lead — starts in To Do"
                style={{ marginLeft: 'auto', padding: '3px 12px', borderRadius: 999, border: 0, fontSize: 11.5, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', background: 'var(--forest)', color: '#fff' }}>+ Task</button>
            </div>
            {/* Dec 4 sync (Edward): the PC / PM chips were the same as the People tab -- removed. Instead, the proposal date: planned, and where it's trending. */}
            {(() => {
              const pd = proposalDates({ ...selected, createdAt: (selected as any).createdAt }, slaDays);
              if (!pd || selectedStage.isHold || selectedStage.isClosed) return null;
              const f = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
              return (
                <div className="lead-proposal" style={{ display: 'flex', gap: '4px 14px', flexWrap: 'wrap', marginTop: 8, fontSize: 11.5, color: 'var(--body)' }}>
                  <span title="When the lead came in plus each stage's target, up to Proposal Sent">Proposal planned <b>{f(pd.planned)}</b></span>
                  {pd.trending != null && <span title={pd.reached ? 'When it reached Proposal Sent' : 'Today plus what is left of this stage and the stages ahead'} style={{ color: pd.behind ? '#B3261E' : 'var(--success-deep)' }}>{pd.reached ? 'Sent' : 'Trending'} <b>{f(pd.trending)}</b>{pd.behind ? ` · ${Math.round((pd.trending - pd.planned) / 86400000)} day${Math.round((pd.trending - pd.planned) / 86400000) === 1 ? '' : 's'} behind` : ''}</span>}
                </div>
              );
            })()}
          </div>

          {/* Tabs -- Nov 28 deck: Project Programming is there at every stage, so it can be
              started early and looked back at after the lead moves on. */}
          <div style={{ display: 'flex', gap: 0, borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)', padding: '0 12px', overflowX: 'auto', scrollbarWidth: 'thin' }}>
            {(['overview', 'comms', 'tasks', 'client', 'programming', 'roles', 'details'] as const).map((t) => {
              // Special Actions holds the lead's tasks and its FYI notes (Oct 26 review notes).
              const on = detailTab === t || (t === 'tasks' && detailTab === 'notes') || (t === 'client' && detailTab === 'files');
              const count = t === 'tasks' ? (notesByDeal[selected.id] || []).length : t === 'client' ? leadFiles.files.length : 0;
              return (
                <div key={t} onClick={() => setDetailTab(t)} style={{ flexShrink: 0, padding: '11px 9px', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', borderBottom: '2px solid ' + (on ? 'var(--forest)' : 'transparent'), color: on ? 'var(--ink)' : 'var(--muted)', display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
                  {t === 'overview' ? 'Selected Stage Data' : t === 'comms' ? 'Comms' : t === 'client' ? 'Client' : t === 'tasks' ? 'Special Actions' : t === 'programming' ? 'Project Programming' : t === 'roles' ? 'People' : 'Full Details'}
                  {t === 'overview' && stageChange && <span className={stageFresh ? 'dot-new' : 'dot-changed'} title={stageFresh ? 'Changed since you last looked — take a look' : 'Something collected here was changed from the original'} style={{ width: 7, height: 7, borderRadius: 999, background: stageFresh ? NEW_DOT : CHANGE_DOT }} />}
                  {count > 0 && <span title={`${count} FYI note${count === 1 ? '' : 's'}`} style={{ fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 999, background: on ? 'var(--forest)' : 'var(--c-efede8)', color: on ? 'white' : 'var(--muted)' }}>{count}</span>}
                </div>
              );
            })}
          </div>

          </div>
          {detailTab === 'client' || detailTab === 'files' ? (
            <>
            {/* Dec 4 sync (Edward): one place for the client -- contact and profile (from Full Details), the client card, and the CRM files. */}
            <div style={{ padding: '14px 20px 0' }}><LeadFullDetails leadId={selected.id} stamp={leadDetails[selected.id]?.updatedAt} sections={leadSections(selected).filter((x) => CLIENT_SECTIONS.includes(x.key))} onEdit={(k) => void openEdit(selected, SECTION_TAB[k] || 1)} /></div>

            <div style={{ padding: '14px 20px 0' }}><ClientScore score={(leadDetails[selected.id] as any)?.fitScore} /></div>
                        <div style={{ padding: '18px 20px 0', fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 700, color: 'var(--ink)' }}>CRM files</div>

            <div style={{ padding: '16px 20px 0' }}><ClientWelcomeCard leadId={selected.id} defaultTo={leadDetails[selected.id]?.email || selected.email} homework={leadDetails[selected.id]?.homeworkCompleted || []} /></div>
            <div style={{ padding: '14px 20px 0' }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink)', marginBottom: 8 }}>Every file on this lead</div>
              <AllFiles leadId={selected.id} reloadKey={leadFiles.files.length} />
            </div>
            <div style={{ padding: '18px 20px 0', fontSize: 12.5, fontWeight: 700, color: 'var(--ink)' }}>Add files by stage</div>
            <LeadFilesTab leadId={selected.id} files={leadFiles.files} onChange={leadFiles.setFiles} stages={STAGES.map((s) => ({ key: s.key, name: s.name }))} currentStage={selected.stage} homework={leadDetails[selected.id]?.homeworkCompleted || []} />
                        </>
          ) : detailTab === 'comms' ? (
            <div className="lead-comms">
              {/* Dec 4 sync (Edward): talking to the client happens all along, not only at Contact Attempted --
                  every contact is logged here, with texting and emailing the client and the linked emails. */}
              <FollowUpPanel
                dealId={selected.id}
                followUps={(selected.followUps as FollowUp[]) || []}
                users={users}
                onLogged={(followUps, assignee) => {
                  setDeals((prev) => prev.map((d) => (d.id === selected.id
                    ? { ...d, followUps, ...(assignee ? { assignee, assignedRole: 'PM', status: 'awaiting_pm' as const } : {}) }
                    : d)));
                  toast(assignee ? `Handed to ${assignee}` : 'Contact logged');
                }}
                onCalledBack={selected.stage === 'contact_attempted' || selected.stage === 'new_lead' ? () => { moveTo(selected, 'initial_questions'); setViewStageKey(null); setDetailTab('overview'); toast('Initial Questions — go ahead'); } : undefined}
              />
              <div style={{ padding: '14px 20px', display: 'grid', gap: 10 }}>
                <TextClient entityType="lead" entityId={selected.id} phone={leadDetails[selected.id]?.phone || selected.phone}
                  clientName={leadDetails[selected.id]?.goByName || leadDetails[selected.id]?.firstName || selected.client} projectTitle={selected.name} />
                <ContactEmail email={leadDetails[selected.id]?.email || (selected as any).email} name={leadDetails[selected.id]?.goByName || selected.client} />
                <LinkedMail entityType="lead" entityId={selected.id} />
              </div>
            </div>
          ) : detailTab === 'notes' ? (
            <>
            <div role="tablist" aria-label="Special actions" style={{ display: 'flex', gap: 6, padding: '12px 20px 0' }}>
              {([['tasks', 'Tasks'], ['notes', `FYI · ${(notesByDeal[selected.id] || []).length}`]] as const).map(([k, label]) => (
                <button key={k} type="button" role="tab" aria-selected={detailTab === k} onClick={() => setDetailTab(k)}
                  style={{ padding: '5px 12px', borderRadius: 999, border: '1px solid ' + (detailTab === k ? 'var(--forest)' : 'rgba(var(--rgb-shade), 0.12)'), background: detailTab === k ? 'var(--forest)' : 'var(--surface)', color: detailTab === k ? '#fff' : 'var(--body)', fontFamily: 'inherit', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>{label}</button>
              ))}
            </div>
            <div style={{ padding: '16px 20px 24px' }}>
              <div style={{ background: 'var(--surface)', border: '1px solid rgba(var(--rgb-shade), 0.09)', borderRadius: 'var(--r-12)', padding: '12px 14px' }}>
                <div style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)', marginBottom: 6 }}>
                  {editingNoteId ? 'Edit FYI note' : `New FYI note · ${selectedStage.name}`}
                </div>
                <textarea
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') submitNote(selected.id, selectedStage.name); }}
                  placeholder="Anything useful — what they said, what to remember, what's next…"
                  rows={4}
                  style={{ ...inputStyle, resize: 'vertical' }}
                />
                <div style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center' }}>
                  <div onClick={() => submitNote(selected.id, selectedStage.name)} style={{ padding: '7px 16px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: noteDraft.trim() ? 'pointer' : 'not-allowed', background: noteDraft.trim() ? 'var(--forest)' : 'var(--c-d6ded8)', color: noteDraft.trim() ? 'white' : 'var(--c-9aa39d)' }}>{editingNoteId ? 'Save note' : 'Add note'}</div>
                  {editingNoteId && <div onClick={() => { setEditingNoteId(null); setNoteDraft(''); }} style={{ padding: '7px 14px', borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: 'pointer', border: '1px solid rgba(var(--rgb-shade), 0.12)' }}>Cancel</div>}
                  <span style={{ marginLeft: 'auto', fontSize: 10.5, color: 'var(--c-9aa39d)' }}>Ctrl + Enter to add</span>
                </div>
              </div>

              <div style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)', margin: '18px 0 8px' }}>
                {(notesByDeal[selected.id] || []).length} note{(notesByDeal[selected.id] || []).length === 1 ? '' : 's'} · newest first
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(notesByDeal[selected.id] || []).length === 0 && <div style={{ fontSize: 12, color: 'var(--c-9aa39d)', fontStyle: 'italic' }}>No notes yet — the first one you add shows here.</div>}
                {newestFirst(notesByDeal[selected.id] || []).map((n) => (
                  <div key={n.id} style={{ background: editingNoteId === n.id ? 'var(--mist)' : 'var(--panel)', borderRadius: 10, padding: '10px 12px', border: '1px solid ' + (editingNoteId === n.id ? 'var(--c-b9cdbd)' : 'transparent') }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 9, fontWeight: 700, color: 'var(--success)', background: 'var(--c-d2ead3)', padding: '1px 6px', borderRadius: 999 }}>{n.stageName}</span>
                      <span style={{ fontSize: 10.5, color: 'var(--muted)' }}>{n.date}{n.by ? ` · ${n.by}` : ''}{n.editedAt ? ' · edited' : ''}</span>
                      <span style={{ marginLeft: 'auto', display: 'flex', gap: 10 }}>
                        <span onClick={() => editNote(n)} style={{ fontSize: 11, color: 'var(--forest)', cursor: 'pointer', fontWeight: 600 }}>Edit</span>
                        <span onClick={() => deleteNote(selected.id, n.id)} style={{ fontSize: 11, color: '#8E2E0A', cursor: 'pointer', fontWeight: 600 }}>Delete</span>
                      </span>
                    </div>
                    <ClampText text={n.text} lines={2} style={{ fontSize: 12.5, color: 'var(--body)', lineHeight: 1.55 }} />
                    <button type="button" onClick={() => setNoteTask({ dealId: selected.id, dealName: selected.name, stageName: n.stageName, text: n.text })} style={{ marginTop: 8, padding: 0, border: 0, background: 'transparent', fontFamily: 'inherit', fontSize: 11, color: 'var(--forest)', cursor: 'pointer', fontWeight: 600 }}>Convert to task</button>
                  </div>
                ))}
              </div>
            </div>
            </>
          ) : detailTab === 'tasks' ? (
            <>
            <div role="tablist" aria-label="Special actions" style={{ display: 'flex', gap: 6, padding: '12px 20px 0' }}>
              {([['tasks', 'Tasks'], ['notes', `FYI · ${(notesByDeal[selected.id] || []).length}`]] as const).map(([k, label]) => (
                <button key={k} type="button" role="tab" aria-selected={detailTab === k} onClick={() => setDetailTab(k)}
                  style={{ padding: '5px 12px', borderRadius: 999, border: '1px solid ' + (detailTab === k ? 'var(--forest)' : 'rgba(var(--rgb-shade), 0.12)'), background: detailTab === k ? 'var(--forest)' : 'var(--surface)', color: detailTab === k ? '#fff' : 'var(--body)', fontFamily: 'inherit', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>{label}</button>
              ))}
            </div>
            <DealTasksPanel dealId={selected.id} dealName={selected.name} currentStageName={selectedStage.name} stages={STAGES.map((s) => s.name)} openTaskId={convertedTaskId} addNonce={addTaskNonce} />
            </>
          ) : detailTab === 'contacts' ? (
            (() => {
              const ld = leadDetails[selected.id];
              // A lead captured before the directory existed starts from its
              // primary and second contact rather than empty.
              const stored = (ld as any)?.contacts as LeadContact[] | undefined;
              const current = contactsByDeal[selected.id]
                ?? (stored?.length ? stored : seedContactsFromLead({ ...(ld || {}), leadName: selected.name, phone: selected.phone, email: selected.email }));
              return (
                <ContactsDirectory
                  leadId={selected.id}
                  dealId={selected.id}
                  leadName={selected.name}
                  phone={selected.phone}
                  contacts={current}
                  onChange={(next) => setContactsByDeal((p) => ({ ...p, [selected.id]: next }))}
                />
              );
            })()
          ) : detailTab === 'roles' ? (
            <RoleAssignments deal={selected} users={users} draft={rolesDraft[selected.id]} onChange={(r) => setRolesDraft((p) => ({ ...p, [selected.id]: r }))} onSaved={(roles) => { setDeals((prev) => prev.map((d) => d.id === selected.id ? { ...d, roles } : d)); toast('Role assignments saved'); }} />
          ) : detailTab === 'programming' ? (
            // Its own tab, independent of pipeline stage -- a programme can be
            // drafted, revised (multiple saved versions), and sent to the
            // client well before the lead converts into a project.
            <div style={{ padding: '20px 24px' }}>
              {(() => {
                const ld = leadDetails[selected.id] || baseLead(selected);
                return (
                  <ProjectProgram
                    leadId={selected.id}
                    projectName={selected.name}
                    defaultTo={selected.email || ld.email || ''}
                    prefill={buildPrefill({ name: selected.name }, ld)}
                    clientPersonality={ld.clientPersonality || ''}
                    clientName={ld.goByName || selected.name}
                  />
                );
              })()}
            </div>
          ) : detailTab === 'overview' ? (
            <>
              {(() => {
                // Nov 28 deck: the client suggested other times from their invite link.
                const rq = leadDetails[selected.id]?.rescheduleRequest;
                if (!rq?.times?.length) return null;
                const isSite = rq.kind === 'site';
                const local = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
                const done = () => api.leads.clearReschedule(selected.id).then(() => setLeadDetails((p) => ({ ...p, [selected.id]: { ...(p[selected.id] || baseLead(selected)), rescheduleRequest: null } as NewLead }))).catch(() => toast('⚠ Could not clear the request'));
                return (
                  <div role="status" style={{ margin: '12px 20px 0', padding: '12px 14px', borderRadius: 10, background: 'var(--amber-light)', color: 'var(--c-8a6d12)', fontSize: 12.5, lineHeight: 1.5 }}>
                    <b>The client asked to move the {isSite ? 'site visit' : 'virtual meeting'}.</b>{rq.note ? <> “{rq.note}”</> : null}
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8, alignItems: 'center' }}>
                      {rq.times.map((t) => (
                        <button key={t} type="button" className="ak-btn" style={{ height: 30 }}
                          onClick={() => {
                            if (isSite) setVisitWhen(local(t)); else setMeetWhen(local(t));
                            setViewStageKey(isSite ? 'site_visit' : 'virtual_ff');
                            void done();
                            toast(`Time filled in — press “Save & ${isSite ? 'update invite' : 'update'}” to send the new invite`);
                          }}>
                          Use {new Date(t).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                        </button>
                      ))}
                      <button type="button" onClick={() => void done()} style={{ border: 0, background: 'transparent', color: 'inherit', textDecoration: 'underline', cursor: 'pointer', fontSize: 12, fontFamily: 'inherit' }}>Handled another way</button>
                    </div>
                  </div>
                );
              })()}
              {viewingPast && (
                <div role="status" style={{ margin: '12px 20px 0', padding: '10px 12px', borderRadius: 10, background: shownStage!.colorBg, color: shownStage!.color, fontSize: 12.5, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ flex: '1 1 200px' }}>Showing what was collected at <b>{shownStage!.name}</b>{pastEdit ? ' — editing; changes are tracked' : ' (read-only — press Edit to change it)'}. The lead stays in <b>{selectedStage?.name}</b>.</span>
                  <button type="button" className={pastEdit ? 'ak-btn' : 'ak-btn is-dark'} style={{ height: 28 }} aria-pressed={pastEdit} onClick={() => setPastEdit((x) => !x)}>{pastEdit ? 'Done editing' : 'Edit'}</button>
                  <button type="button" className="ak-btn" style={{ height: 28 }} onClick={() => setViewStageKey(null)}>Back to {selectedStage?.name}</button>
                  {STAGE_KEYS.indexOf(shownStage!.key) >= 0 && STAGE_KEYS.indexOf(shownStage!.key) < STAGE_KEYS.indexOf(selected.stage) && !blockedFor(selected.id, shownStage!.key) && (
                    <button type="button" className="ak-btn" style={{ height: 28 }} onClick={() => { if (window.confirm(`Move ${selected.name} back to ${shownStage!.name}?`)) { moveBack(selected, { key: shownStage!.key, idx: STAGE_KEYS.indexOf(shownStage!.key), name: shownStage!.name }); setViewStageKey(null); } }}>Move the lead back here</button>
                  )}
                </div>
              )}
              {/* Nov 28 deck (slide 20): a past stage shows what was collected, read-only until Edit is pressed. */}
              <fieldset disabled={viewingPast && !pastEdit} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
              {shownKey === 'initial_questions' ? (
                (() => {
                  const ld = leadDetails[selected.id] || baseLead(selected);
                  const up = (k: keyof NewLead, v: string | string[]) => setLeadDetails((p) => {
                    const prevLead = p[selected.id] || baseLead(selected);
                    const next = { ...prevLead, [k]: v } as NewLead;
                    // Same rule as the intake form: only auto-fill Lead Name from
                    // First/Last while it's blank -- a saved value is never overwritten.
                    if ((k === 'firstName' || k === 'lastName') && !prevLead.leadName?.trim()) {
                      next.leadName = composeLeadName(next.firstName, next.lastName, '');
                    }
                    if (k === 'potentialProjectType') Object.assign(next, projectTypePatch(String(v), next.projectVision));
                    if (k === 'preferredContactMatrix') next.preferredContactMethod = primaryContactMethod(next.preferredContactMatrix);
                    if (k === 'projectCity') { const c = countyForCity(String(v)); if (c) next.countyLocation = c; }
                    return { ...p, [selected.id]: next };
                  });
                  // Every question must be answered before the stage can be saved.
                  // A section that doesn't apply (no second contact) only requires
                  // the question that gates it.
                  const missing = LEAD_SECTIONS.flatMap((sec) => {
                    const gateMet = !sec.gate || (ld[sec.gate.key as keyof NewLead] as string) === sec.gate.value;
                    return sec.fields
                      .filter((f) => !f.when || f.when(ld))
                      .filter((f) => (sec.gate && !gateMet ? f.key === sec.gate.key : true))
                      .filter((f) => !isAnswered(ld[f.key]))
                      .map((f) => ({ sec, f }));
                  });
                  const requiredCount = LEAD_SECTIONS.reduce((n, sec) => {
                    const gateMet = !sec.gate || (ld[sec.gate.key as keyof NewLead] as string) === sec.gate.value;
                    return n + (sec.gate && !gateMet ? 1 : sec.fields.length);
                  }, 0);
                  return (
                    <div style={{ padding: '14px 20px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                      <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--forest)', marginBottom: 4 }}>Initial Questions — Lead Intake</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
                        <div style={{ fontSize: 10.5, color: 'var(--muted)', flex: '1 1 200px' }}>Fill these in during the call — answers save as you type. “Save Lead Details” marks this step done.</div>
                        <SaveBar auto={iqAuto} />
                      </div>
                      {LEAD_SECTIONS.map((sec) => {
                        const gateMet = !sec.gate || (ld[sec.gate.key as keyof NewLead] as string) === sec.gate.value;
                        // Explicit clicks win; otherwise a gated section follows its answer.
                        const open = leadSectionOpen[sec.title] ?? gateMet;
                        return (
                        <div key={sec.title} style={{ marginBottom: 14 }}>
                          <div
                            onClick={sec.gate ? () => setLeadSectionOpen((p) => ({ ...p, [sec.title]: !open })) : undefined}
                            style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)', marginBottom: 8, cursor: sec.gate ? 'pointer' : 'default' }}
                          >
                            {sec.gate && (
                              <span style={{ display: 'inline-block', transition: 'transform 0.15s', transform: open ? 'rotate(90deg)' : 'none', fontSize: 9, color: 'var(--c-9aa39d)' }}>▶</span>
                            )}
                            <span>{sec.title}</span>
                            {sec.gate && !open && (
                              <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500, color: 'var(--c-9aa39d)' }}>· {sec.gate.emptyLabel}</span>
                            )}
                          </div>
                          <div style={{ display: open ? 'flex' : 'none', flexDirection: 'column', gap: 10 }}>
                            {sec.fields.filter((f) => !f.when || f.when(ld)).map((f) => {
                              const value = ld[f.key];
                              const answered = isAnswered(value);
                              const na = Array.isArray(value) ? value[0] === NOT_APPLICABLE : value === NOT_APPLICABLE;
                              return (
                              <div key={f.key}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                                  <span style={{ fontSize: 10.5, fontWeight: 600, color: answered ? 'var(--muted)' : '#8E2E0A' }}>
                                    {f.label}{!answered && ' *'}
                                  </span>
                                  <span
                                    onClick={() => up(f.key, na ? (f.kind === 'pills' ? [] : '') : (f.kind === 'pills' ? [NOT_APPLICABLE] : NOT_APPLICABLE))}
                                    title={na ? 'Clear' : "Mark this question as not applicable"}
                                    style={{
                                      marginLeft: 'auto', fontSize: 9.5, fontWeight: 700, padding: '2px 8px', borderRadius: 999,
                                      cursor: 'pointer', border: '1px solid ' + (na ? 'var(--forest)' : 'rgba(var(--rgb-shade), 0.14)'),
                                      background: na ? 'var(--forest)' : 'var(--surface)', color: na ? 'white' : 'var(--muted)',
                                    }}
                                  >
                                    N/A
                                  </span>
                                </div>
                                {f.kind === 'select' ? (
                                  <>
                                    <select value={(ld[f.key] as string) || ''} onChange={(e) => up(f.key, e.target.value)} style={inputStyle}><option value="">Select…</option>{optionsWith(LEAD_DROPDOWN_OPTIONS[f.optKey!] || [], ld[f.key] as string).map((o) => <option key={o}>{o}</option>)}</select>
                                    <OtherDetail value={ld[f.key] as string} field={f.key} details={ld.otherDetails} onChange={(d) => up('otherDetails', d as never)} />
                                  </>
                                ) : f.kind === 'textarea' ? (
                                  <textarea value={(ld[f.key] as string) || ''} onChange={(e) => up(f.key, e.target.value)} rows={3} style={{ ...inputStyle, resize: 'vertical' }} />
                                ) : f.kind === 'matrix' ? (
                                  <ContactMethodMatrix value={ld.preferredContactMatrix} onChange={(m) => up('preferredContactMatrix', m as never)} />
                                ) : f.kind === 'checkbox' ? (
                                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--ink)', cursor: 'pointer' }}>
                                    <input type="checkbox" checked={ld[f.key] === 'Yes'} onChange={(e) => up(f.key, e.target.checked ? 'Yes' : 'No')} />
                                    Yes, this property is in an HOA
                                  </label>
                                ) : f.kind === 'pills' ? (
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{(LEAD_DROPDOWN_OPTIONS[f.optKey!] || []).map((o) => { const arr = (ld[f.key] as string[]) || []; const on = arr.includes(o); return <div key={o} onClick={() => up(f.key, on ? arr.filter((x) => x !== o) : [...arr, o])} style={{ padding: '5px 10px', borderRadius: 6, fontSize: 11, cursor: 'pointer', border: '1px solid ' + (on ? 'var(--success)' : 'rgba(var(--rgb-shade), 0.1)'), background: on ? 'var(--c-d2ead3)' : 'var(--surface)', color: on ? 'var(--forest)' : 'var(--ink)', fontWeight: on ? 600 : 400, userSelect: 'none' }}>{o}</div>; })}</div>
                                ) : (
                                  <input type={f.kind} value={(ld[f.key] as string) || ''} onChange={(e) => up(f.key, e.target.value)} placeholder={f.ph} style={inputStyle} />
                                )}
                              </div>
                              );
                            })}
                            {sec.title === '1. Contact' && (
                              <>
                                {(ld.additionalContacts || []).map((c, i) => (
                                  <div key={c.id} style={{ paddingTop: 10, marginTop: 4, borderTop: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                                      <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--forest)' }}>Additional Contact {i + 1}</span>
                                      <span
                                        onClick={() => up('additionalContacts', (ld.additionalContacts || []).filter((x) => x.id !== c.id) as never)}
                                        style={{ fontSize: 10, fontWeight: 600, color: '#8E2E0A', cursor: 'pointer' }}
                                      >
                                        Remove
                                      </span>
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                      {([
                                        ['First Name', 'firstName', 'text'], ['Last Name', 'lastName', 'text'],
                                        ['Go-By Name', 'goByName', 'text'], ['Pronouns', 'pronouns', 'select'], ['Relationship to the lead', 'relationship', 'select'],
                                        ['Name Pronunciation', 'namePronunciation', 'text'], ['Phone Number', 'phone', 'tel'],
                                        ['Email', 'email', 'email'],
                                      ] as [string, keyof AdditionalContact, string][]).map(([label, key, kind]) => (
                                        <div key={key}>
                                          <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--c-9aa39d)', display: 'block', marginBottom: 3 }}>{label}</span>
                                          {kind === 'select' ? (
                                            <select
                                              value={c[key] as string}
                                              onChange={(e) => up('additionalContacts', (ld.additionalContacts || []).map((x) => (x.id === c.id ? { ...x, [key]: e.target.value } : x)) as never)}
                                              style={inputStyle}
                                            >
                                              <option value="">Select…</option>
                                              {(key === 'pronouns' ? OPT.pronouns : key === 'relationship' ? OPT.relationshipOfSecondContact : OPT.preferredContactMethod).map((o) => <option key={o}>{o}</option>)}
                                            </select>
                                          ) : (
                                            <input
                                              type={kind}
                                              value={c[key] as string}
                                              onChange={(e) => up('additionalContacts', (ld.additionalContacts || []).map((x) => (x.id === c.id ? { ...x, [key]: e.target.value } : x)) as never)}
                                              style={inputStyle}
                                            />
                                          )}
                                        </div>
                                      ))}
                                      <div>
                                        <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--c-9aa39d)', display: 'block', marginBottom: 3 }}>Preferred Contact Method</span>
                                        <ContactMethodMatrix
                                          value={c.preferredContactMatrix || {}}
                                          onChange={(mx) => up('additionalContacts', (ld.additionalContacts || []).map((x) => (x.id === c.id ? { ...x, preferredContactMatrix: mx, preferredContactMethod: primaryContactMethod(mx) } : x)) as never)}
                                        />
                                      </div>
                                    </div>
                                  </div>
                                ))}
                                <div
                                  onClick={() => up('additionalContacts', [...(ld.additionalContacts || []), blankAdditionalContact()] as never)}
                                  style={{ fontSize: 11, fontWeight: 700, color: 'var(--forest)', cursor: 'pointer', paddingTop: 4 }}
                                >
                                  + Add another contact
                                </div>
                              </>
                            )}
                            <SectionExtras
                              notes={ld.sectionNotes?.[sec.key] || ''}
                              fields={ld.sectionCustomFields?.[sec.key] || []}
                              onNoteChange={(v) => up('sectionNotes', { ...(ld.sectionNotes || {}), [sec.key]: v } as never)}
                              onAddField={() => up('sectionCustomFields', { ...(ld.sectionCustomFields || {}), [sec.key]: [...(ld.sectionCustomFields?.[sec.key] || []), blankCustomField()] } as never)}
                              onFieldChange={(id, patch) => up('sectionCustomFields', { ...(ld.sectionCustomFields || {}), [sec.key]: (ld.sectionCustomFields?.[sec.key] || []).map((f) => (f.id === id ? { ...f, ...patch } : f)) } as never)}
                              onRemoveField={(id) => up('sectionCustomFields', { ...(ld.sectionCustomFields || {}), [sec.key]: (ld.sectionCustomFields?.[sec.key] || []).filter((f) => f.id !== id) } as never)}
                            />
                          </div>
                        </div>
                        );
                      })}
                      {missing.length > 0 && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 11px', borderRadius: 9, background: '#F7E4DB', marginBottom: 8 }}>
                          <span style={{ width: 6, height: 6, borderRadius: 999, background: '#8E2E0A', flexShrink: 0 }} />
                          <span style={{ fontSize: 10.5, fontWeight: 600, color: '#8E2E0A', lineHeight: 1.5 }}>
                            {requiredCount - missing.length} of {requiredCount} answered — {missing.length} still need an answer or N/A
                          </span>
                        </div>
                      )}
                      <div onClick={() => {
                        if (missing.length) {
                          // Reveal any collapsed section holding an unanswered question.
                          setLeadSectionOpen((prev) => {
                            const next = { ...prev };
                            missing.forEach(({ sec }) => { if (sec.gate) next[sec.title] = true; });
                            return next;
                          });
                          toast(`⚠ ${missing.length} question${missing.length === 1 ? '' : 's'} still unanswered — use N/A if one doesn't apply`);
                          return;
                        }
                        const cur = leadDetails[selected.id] || baseLead(selected);
                        // Name the fields that changed, so an edit is not just
                        // "lead details saved" with no way to see what moved.
                        const before = leadBaseline[selected.id];
                        const changed = before
                          ? (Object.keys(cur) as (keyof NewLead)[]).filter((k) => JSON.stringify(cur[k] ?? '') !== JSON.stringify(before[k] ?? ''))
                          : [];
                        if (changed.length) {
                          logEvent(selected.id, `Lead details edited: ${changed.join(', ')}`);
                          setLeadBaseline((p) => ({ ...p, [selected.id]: { ...cur } }));
                        }
                        setDeals((prev) => prev.map((d) => d.id === selected.id ? { ...d, name: cur.leadName || d.name, client: (cur.businessName || '').trim() || cur.leadName || d.client, phone: cur.phone, email: cur.email, source: cur.leadSource || d.source, notes: cur.projectVision } : d));
                        logEvent(selected.id, `${selectedStage.name} completed — lead details saved`);
                        // The answers go through the same autosave (one request at a time, only what changed).
                        iqAuto.saveNow().then((ok) => {
                          if (!ok) { toast(iqAuto.error.includes('updated by someone else') ? `⚠ ${iqAuto.error}` : '⚠ Failed to save lead'); return; }
                          setLeadBaseline((p) => ({ ...p, [selected.id]: { ...cur } }));
                          toast('Lead details saved');
                        });
                      }} style={{ padding: '10px 16px', borderRadius: 999, fontSize: 12, fontWeight: 700, textAlign: 'center', cursor: 'pointer', background: missing.length ? 'var(--c-9ab0a4)' : 'var(--forest)', color: 'white' }}>Save Lead Details</div>
                    </div>
                  );
                })()
              ) : shownKey === 'virtual_ff' ? (
                <div style={{ padding: '14px 20px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)', background: 'var(--mist)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                    <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="#173326" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M23 7l-7 5 7 5V7z" /><rect x={1} y={5} width={15} height={14} rx={2} ry={2} /></svg>
                    <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--forest)' }}>Virtual F &amp; F — Schedule the meeting</span>
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--muted)', marginBottom: 10 }}>PC schedules the meeting. Full lead details are in the “Full Details” tab.</div>
                  {meetByDeal[selected.id] && (() => {
                    const missed = new Date(meetByDeal[selected.id].when).getTime() < Date.now();
                    return (
                      <div style={{ fontSize: 11.5, fontWeight: 600, color: missed ? '#8E2E0A' : 'var(--forest)', marginBottom: 8 }}>
                        {missed ? '⚠ Missed — ' : 'Scheduled: '}
                        {new Date(meetByDeal[selected.id].when).toLocaleString()} ({meetingType === 'phone' ? 'Phone call' : 'Video call'})
                        {missed && <span style={{ fontWeight: 500, color: 'var(--muted)' }}> — pick a new time below and save to reschedule</span>}
                      </div>
                    );
                  })()}

                  <div style={{ display: 'flex', gap: 4, marginBottom: 8, background: 'var(--surface)', padding: 3, borderRadius: 999, width: 'fit-content' }}>
                    {(['video', 'phone'] as const).map((t) => (
                      <div
                        key={t}
                        onClick={() => setMeetingType(t)}
                        style={{ padding: '5px 12px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', background: meetingType === t ? 'var(--forest)' : 'transparent', color: meetingType === t ? 'white' : 'var(--muted)' }}
                      >
                        {t === 'video' ? 'Video call' : 'Phone call'}
                      </div>
                    ))}
                  </div>

                  <input type="datetime-local" value={meetWhen} onChange={(e) => { setMeetWhen(e.target.value); setAvailFor('meet'); }} style={{ ...inputStyle, marginBottom: 8 }} />

                  <textarea
                    value={meetingAgenda}
                    onChange={(e) => setMeetingAgenda(e.target.value)}
                    placeholder={meetingType === 'phone' ? 'Agenda — what this call needs to cover' : 'Agenda — what this meeting needs to cover'}
                    rows={2}
                    style={{ ...inputStyle, marginBottom: 8, resize: 'vertical' }}
                  />

                  {availabilityStrip(meetWhen, 30)}

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <div onClick={() => saveMeet(selected, selectedStage.name)} style={{ padding: '8px 14px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: meetWhen ? 'pointer' : 'not-allowed', background: meetWhen ? 'var(--success)' : 'var(--c-d6ded8)', color: meetWhen ? 'white' : 'var(--c-9aa39d)' }}>Save schedule</div>
                    <div onClick={() => !creatingMeet && scheduleMeet(selected, selectedStage.name)} style={{ padding: '8px 14px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: meetWhen && !creatingMeet ? 'pointer' : 'not-allowed', background: meetWhen ? 'var(--forest)' : 'var(--c-d6ded8)', color: meetWhen ? 'white' : 'var(--c-9aa39d)' }}>
                      {creatingMeet ? 'Creating…' : meetingType === 'video' ? 'Save & create Google Meet' : 'Save & add to calendar'}
                    </div>
                    {meetingType === 'video' && <a href="https://meet.google.com/new" target="_blank" rel="noopener noreferrer" style={{ padding: '8px 14px', borderRadius: 999, fontSize: 12, fontWeight: 600, textDecoration: 'none', border: '1px solid rgba(var(--rgb-shade), 0.12)', color: 'var(--forest)' }}>Start instant Meet</a>}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--muted)', fontStyle: 'italic', marginTop: 6 }}>
                    {meetingType === 'video'
                      ? 'Creates a real calendar event with a Google Meet link and invites the lead. Logged to Activity.'
                      : 'Creates a real calendar event and invites the lead — no video link, no location. Logged to Activity.'}
                  </div>
                </div>
              ) : shownKey === 'site_visit' ? (
                (() => {
                  const ld = leadDetails[selected.id];
                  const addr = leadAddress(ld);
                  return (
                    <div style={{ padding: '14px 20px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)', background: 'var(--mist)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                        <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="#173326" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" /><circle cx={12} cy={10} r={3} /></svg>
                        <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--forest)' }}>Site Visit — Schedule On-Site</span>
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--muted)', marginBottom: 10 }}>PC schedules the on-site visit. Full lead details are in the “Full Details” tab.</div>
                      <div style={{ fontSize: 11, fontWeight: 600, color: addr ? 'var(--forest)' : 'var(--c-9aa39d)', marginBottom: 8 }}>{addr ? <>Location: <MapLink address={addr} pin={false} /></> : 'No project address on file — add it in Full Details / Edit Lead.'}</div>
                      {visitByDeal[selected.id] && <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--forest)', marginBottom: 8 }}>Scheduled: {new Date(visitByDeal[selected.id].when).toLocaleString()}</div>}
                      <input type="datetime-local" value={visitWhen} onChange={(e) => { setVisitWhen(e.target.value); setAvailFor('visit'); }} aria-label="Site visit date and time" style={{ ...inputStyle, marginBottom: 10 }} />
                      {availabilityStrip(visitWhen, 60)}
                      <div style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)', marginBottom: 6 }}>Who's invited</div>
                      <SiteVisitGuests guests={visitGuests} onChange={setVisitGuests} lockedEmail={selected.email} />
                      <div style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)', margin: '12px 0 6px' }}>Agenda</div>
                      <textarea value={visitAgenda ?? siteAgenda} onChange={(e) => setVisitAgenda(e.target.value)} rows={2} aria-label="Site visit agenda" style={{ ...inputStyle, resize: 'vertical' }} />
                      <div style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)', margin: '12px 0 6px' }}>Preliminary info (optional)</div>
                      <textarea value={visitNotes} onChange={(e) => setVisitNotes(e.target.value)} rows={2} placeholder="Gate code, parking, what to bring…" aria-label="Preliminary info" style={{ ...inputStyle, resize: 'vertical' }} />
                      {(() => {
                        const filled = zoningSections(ZONING_FORM, parseZA(ld?.zoningAnalysis)).reduce((n, sec) => n + sec.rows.length, 0);
                        return (
                          <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, color: filled ? 'var(--ink)' : 'var(--c-9aa39d)', margin: '10px 0', cursor: filled ? 'pointer' : 'default' }}>
                            <input type="checkbox" checked={visitZoning && !!filled} disabled={!filled} onChange={(e) => setVisitZoning(e.target.checked)} />
                            {filled ? `Include the Zoning Analysis (${filled} field${filled === 1 ? '' : 's'})` : 'Include the Zoning Analysis — none saved yet'}
                          </label>
                        );
                      })()}
                      <details style={{ marginBottom: 10 }}>
                        <summary style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--forest)', cursor: 'pointer' }}>Preview the invite description</summary>
                        <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 11.5, lineHeight: 1.5, color: 'var(--body)', background: 'var(--surface)', borderRadius: 8, padding: 10, margin: '6px 0 0' }}>{siteVisitText(selected)}</pre>
                      </details>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <div onClick={() => saveVisit(selected, selectedStage.name)} style={{ padding: '8px 14px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: visitWhen ? 'pointer' : 'not-allowed', background: visitWhen ? 'var(--success)' : 'var(--c-d6ded8)', color: visitWhen ? 'white' : 'var(--c-9aa39d)' }}>Save schedule</div>
                        <button type="button" disabled={!visitWhen || creatingVisit} onClick={() => void scheduleSiteVisit(selected, selectedStage.name)} style={{ padding: '8px 14px', borderRadius: 999, border: 0, fontFamily: 'inherit', fontSize: 12, fontWeight: 700, cursor: visitWhen && !creatingVisit ? 'pointer' : 'not-allowed', background: visitWhen ? 'var(--forest)' : 'var(--c-d6ded8)', color: visitWhen ? 'white' : 'var(--c-9aa39d)' }}>
                          {creatingVisit ? 'Sending…' : ld?.siteVisitEventId ? 'Save & update invite' : 'Save & send invite'}
                        </button>
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--muted)', fontStyle: 'italic', marginTop: 6 }}>Sends a Google Calendar invite from your calendar to everyone above, with the project address as the location. Change the default team in Settings → Calendars. Logged to Activity.</div>
                    </div>
                  );
                })()
              ) : shownKey === 'proposal' ? (
                <ProposalPanel dealId={selected.id} dealName={selected.name} dealEmail={selected.email}
                  onAmountSaved={(value) => setDeals((prev) => prev.map((d) => (d.id === selected.id ? { ...d, value } : d)))} />
              ) : shownKey === 'project_fit' ? (
                (() => {
                  const sel = fitByDeal[selected.id] || {};
                  const score = scoreFor(scoringTemplate, sel);
                  const maxTotal = totalPossible(scoringTemplate);
                  return (
                    <div style={{ padding: '14px 20px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)', background: 'var(--mist)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                        <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="#173326" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" /></svg>
                        <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--forest)' }}>Project Fit — Qualification Score</span>
                      </div>
                      <div style={{ fontSize: 10.5, color: '#5C7169', marginBottom: 10 }}>Score the lead against the checklist. Edit the template in Settings.</div>
                      {scoringTemplate.length === 0 ? (
                        <div style={{ fontSize: 12, color: '#8E2E0A', fontStyle: 'italic' }}>No scoring template found. Configure it in Settings → Lead Scoring Template.</div>
                      ) : (
                        <>
                          {scoringTemplate.map((c) => (
                            <div key={c.key} style={{ marginBottom: 10 }}>
                              <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--forest)', marginBottom: 4 }}>{c.order}. {c.name} <span style={{ color: 'var(--muted)', fontWeight: 500 }}>· {c.subCriteria} · max {c.maxPoints}</span></div>
                              <select value={sel[c.key] || ''} onChange={(e) => setFit(selected.id, c.key, e.target.value)} style={inputStyle}>
                                <option value="">Select…</option>
                                {c.options.map((o) => <option key={o.label} value={o.label}>{o.label} ({o.points >= 0 ? '+' : ''}{o.points})</option>)}
                              </select>
                            </div>
                          ))}
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, padding: '10px 14px', background: 'var(--surface)', borderRadius: 10, border: '1px solid rgba(var(--rgb-shade), 0.08)' }}>
                            <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)' }}>Total Score</span>
                            <span style={{ fontFamily: BG, fontWeight: 800, fontSize: 22, color: 'var(--forest)' }}>{score} <span style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 600 }}>/ {maxTotal}</span></span>
                          </div>
                          <div onClick={() => saveFit(selected)} style={{ marginTop: 10, padding: '10px 16px', borderRadius: 999, fontSize: 12, fontWeight: 700, textAlign: 'center', cursor: 'pointer', background: 'var(--forest)', color: 'white' }}>Save Fit Score</div>
                        </>
                      )}
                    </div>
                  );
                })()
              ) : shownKey === 'contact_attempted' || shownKey === 'new_lead' ? (
                // While a lead is being chased, the chase is the useful thing
                // to see — the client grid is mostly blanks at this point.
                <FollowUpPanel
                  dealId={selected.id}
                  followUps={(selected.followUps as FollowUp[]) || []}
                  users={users}
                  onLogged={(followUps, assignee) => {
                    setDeals((prev) => prev.map((d) => (d.id === selected.id
                      ? { ...d, followUps, ...(assignee ? { assignee, assignedRole: 'PM', status: 'awaiting_pm' as const } : {}) }
                      : d)));
                    toast(assignee ? `Handed to ${assignee}` : 'Attempt logged');
                  }}
                  onCalledBack={selected.stage === 'contact_attempted' || selected.stage === 'new_lead' ? () => { moveTo(selected, 'initial_questions'); setViewStageKey(null); setDetailTab('overview'); toast('Initial Questions — go ahead'); } : undefined}
                />
              ) : (
                <div style={{ padding: '14px 20px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                  <div style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)', marginBottom: 8 }}>Client</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    {(() => {
                      const ld = leadDetails[selected.id];
                      const vv = (x?: string) => (x && x.trim() ? x : '—');
                      const fields: [string, string][] = [
                        ['Phone', vv(selected.phone)], ['Email', vv(selected.email)],
                        ['Lead Source', vv(ld?.leadSource || selected.source)], ['Preferred Contact', vv(ld?.preferredContactMethod)],
                        ['Primary Contact', vv(ld?.primaryPointOfContact)], ['Decision Makers', vv(ld?.decisionMakers)],
                        ['Budget Position', vv(ld?.budgetPosition)], ['Funding Status', vv(ld?.fundingStatus)],
                        ['Desired Start', vv(ld?.desiredStart)], ['Property Type', vv(ld?.propertyType)],
                      ];
                      return fields.map(([label, value]) => (
                        <div key={label} style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--panel)', minWidth: 0 }}>
                          <div style={{ fontSize: 9.5, fontWeight: 600, color: 'var(--muted)', marginBottom: 2 }}>{label}</div>
                          <div style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label === 'Phone' ? <PhoneLink phone={value} /> : label === 'Email' ? <EmailLink email={value} /> : value}</div>
                        </div>
                      ));
                    })()}
                  </div>
                </div>
              )}

              {/* Who a referred lead was handed to, or how a rejection went */}
              {outcomeOf(selected) && (() => {
                const st = REJECTION_STYLE[outcomeOf(selected)];
                const contact = (selected.referredToContact || '').trim();
                const href = /@/.test(contact) ? `mailto:${contact}` : /\d{3}/.test(contact) ? `tel:${contact.replace(/[^\d+]/g, '')}` : '';
                const rows: [string, ReactNode][] = selected.rejectionType === 'referred'
                  ? [
                      ['Referred to', selected.referredToName || '—'],
                      ['Company / Firm', selected.referredToCompany || '—'],
                      ['Phone or email', contact ? (href ? <a href={href} style={{ color: st.c, fontWeight: 600 }}>{contact}</a> : contact) : '—'],
                    ]
                  : [];
                if (selected.lossReason) rows.push(['Why it was lost', selected.lossReason]);
                if (selected.rejectionReason) rows.push([selected.lossReason ? 'Note' : 'Reason', selected.rejectionReason]);
                return (
                  <div style={{ padding: '14px 20px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                    <div style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)', marginBottom: 8 }}>
                      {selected.rejectionType === 'referred' ? 'Referral' : 'Outcome'}
                    </div>
                    <div style={{ borderRadius: 10, background: st.bg, padding: '10px 12px' }}>
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: st.c, marginBottom: rows.length ? 8 : 0 }}>{st.label(selected)}</div>
                      {rows.length > 0 && (
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                          {rows.map(([label, value]) => (
                            <div key={label} style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.7)', minWidth: 0, gridColumn: label === 'Reason' ? '1 / -1' : undefined }}>
                              <div style={{ fontSize: 9.5, fontWeight: 600, color: 'var(--muted)', marginBottom: 2 }}>{label}</div>
                              <div style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', overflowWrap: 'anywhere' }}>{value}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Zoning Analysis — image uploads */}
              {shownKey === 'zoning' && (() => {
                const imgs = parseImgs(leadDetails[selected.id]?.zoningImages);
                return (
                  <div style={{ padding: '14px 20px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)', background: 'var(--mist)' }}>
                    <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--forest)', marginBottom: 8 }}>Zoning Images ({imgs.length})</div>
                    <label style={{ display: 'inline-block', padding: '8px 14px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer', background: 'var(--forest)', color: 'white' }}>
                      + Upload images
                      <input type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={(e) => { addZoningFiles(selected, e.target.files); e.currentTarget.value = ''; }} />
                    </label>
                    <span style={{ fontSize: 10, color: 'var(--muted)', marginLeft: 10 }}>Up to 2MB each · saved to the lead.</span>
                    {imgs.length > 0 && (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(90px, 1fr))', gap: 8, marginTop: 10 }}>
                        {imgs.map((im, i) => (
                          <div key={i} style={{ position: 'relative', borderRadius: 8, overflow: 'hidden', border: '1px solid rgba(var(--rgb-shade), 0.08)' }}>
                            <a href={im.dataUrl} target="_blank" rel="noopener noreferrer"><img src={im.dataUrl} alt={im.name} style={{ width: '100%', height: 70, objectFit: 'cover', display: 'block' }} /></a>
                            <div onClick={() => removeZoningImage(selected, i)} title="Remove" style={{ position: 'absolute', top: 3, right: 3, width: 18, height: 18, borderRadius: 999, background: 'rgba(0,0,0,0.6)', color: 'white', display: 'grid', placeItems: 'center', fontSize: 12, cursor: 'pointer' }}>×</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Zoning Code Analysis — structured research form */}
              {shownKey === 'zoning' && (() => {
                const za = parseZA(leadDetails[selected.id]?.zoningAnalysis);
                return (
                  <div style={{ padding: '14px 20px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--forest)' }}>Zoning Code Analysis</div>
                      <div onClick={() => saveZoningAnalysis(selected)} style={{ padding: '7px 14px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer', background: 'var(--forest)', color: 'white' }}>Save Analysis</div>
                    </div>
                    {ZONING_FORM.map((cat) => (
                      <div key={cat.title} style={{ marginBottom: 14 }}>
                        <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--ink)', padding: '6px 10px', background: 'var(--mist)', borderRadius: 8, marginBottom: 8 }}>{cat.title}</div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 9, paddingLeft: 2 }}>
                          {cat.fields.map((f) => f.heading ? (
                            <div key={f.label} style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginTop: 2 }}>{f.label}</div>
                          ) : (
                            <div key={f.key} style={{ paddingLeft: 4 }}>
                              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--body)', marginBottom: 3 }}>{f.label}</div>
                              {f.options ? (
                                <>
                                  <input list={`za-${f.key}`} value={za[f.key!] || ''} onChange={(e) => setZAField(selected, f.key!, e.target.value)} placeholder="Type or select…" autoComplete="off" style={inputStyle} />
                                  <datalist id={`za-${f.key}`}>{f.options.map((o) => <option key={o} value={o} />)}</datalist>
                                </>
                              ) : (
                                <input value={za[f.key!] || ''} onChange={(e) => setZAField(selected, f.key!, e.target.value)} placeholder="—" style={inputStyle} />
                              )}
                              {f.hint && <div style={{ fontSize: 9.5, color: 'var(--c-9aa39d)', marginTop: 3, lineHeight: 1.35 }}>{f.hint}</div>}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                    <div onClick={() => saveZoningAnalysis(selected)} style={{ display: 'inline-block', padding: '9px 18px', borderRadius: 999, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', background: 'var(--forest)', color: 'white' }}>Save Analysis</div>
                  </div>
                );
              })()}

              {/* Files for the stage it's on (Site Visit photos, surveys, plans) */}
              {(shownKey === 'initial_questions' || shownKey === 'virtual_ff') && (
                <div style={{ padding: '14px 20px 0' }}>
                  <ClientWelcomeCard leadId={selected.id} defaultTo={leadDetails[selected.id]?.email || selected.email} homework={leadDetails[selected.id]?.homeworkCompleted || []} />
                </div>
              )}
              {selectedStage && (
                <div style={{ paddingTop: 14, borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                  <LeadStageFiles leadId={selected.id} stage={shownStage!.key} stageName={shownStage!.name} files={leadFiles.files} onChange={leadFiles.setFiles} onShowAll={() => setDetailTab('files')} />
                </div>
              )}
              </fieldset>

              {/* Latest note -- the full list and the composer live on the Notes tab */}
              <div style={{ padding: '14px 20px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                <div style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}>
                  <div style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)', flex: 1 }}>Latest note</div>
                  <span onClick={() => setDetailTab('notes')} style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--forest)', cursor: 'pointer' }}>
                    {(notesByDeal[selected.id] || []).length ? `All notes (${(notesByDeal[selected.id] || []).length}) →` : '+ Add a note →'}
                  </span>
                </div>
                {(() => {
                  const latest = newestFirst(notesByDeal[selected.id] || [])[0];
                  if (!latest) return <div style={{ fontSize: 12, color: 'var(--c-9aa39d)', fontStyle: 'italic' }}>No notes yet.</div>;
                  return (
                    <div onClick={() => setDetailTab('notes')} style={{ background: 'var(--panel)', borderRadius: 8, padding: '10px 12px', cursor: 'pointer' }}>
                      <div style={{ fontSize: 10, color: 'var(--muted)', marginBottom: 4 }}>{latest.date}{latest.by ? ` · ${latest.by}` : ''}</div>
                      <div style={{ fontSize: 12, color: 'var(--body)', lineHeight: 1.5, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden', whiteSpace: 'pre-wrap' }}>{latest.text}</div>
                    </div>
                  );
                })()}
              </div>

              {/* Audit trail (stage moves, archives, role changes, notes). Nov 28 deck: under a third of
                  the work area's height -- it scrolls inside; email lives on Comms. */}
              <div style={{ padding: '14px 20px' }}>
                <div style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)', marginBottom: 4 }}>Audit Trail</div>
                <div style={{ fontSize: 10.5, color: 'var(--c-9aa39d)', marginBottom: 12, lineHeight: 1.5 }}>Who did what, and when, newest first, in your local time. <b style={{ color: 'var(--muted)' }}>Automatic</b> entries were made by the app itself (or before sign-in was required).</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 0, maxHeight: '30vh', overflowY: 'auto', paddingRight: 4 }}>
                  {(() => {
                    const noteList = notesByDeal[selected.id] || [];
                    // Timeline events and notes come from two separately-ordered
                    // arrays -- concatenating them and reversing the whole thing
                    // put every note above every timeline entry regardless of
                    // when either actually happened. Give each entry a real
                    // sortable timestamp instead: a note's id is already a
                    // Date.now() epoch; a timeline entry's `date` is a
                    // formatted "22 Sept 2026, 18:43" string that Date.parse
                    // round-trips. Anything that fails to parse sorts to the
                    // bottom rather than floating to the top.
                    // Server entries now carry `at` (the real moment); their `date`
                    // text is in the server's zone (UTC), which mixed badly with
                    // entries written in the browser and scrambled the order.
                    const trail = selected.timeline.map((t) => ({ ...t, _at: t.at ? Date.parse(t.at) : Date.parse(t.date) }));
                    // Saving a note already writes a "Note added" entry -- only notes
                    // from before that have to be listed separately.
                    const logged = trail.map((t) => t.action).join('\n');
                    const combined = [
                      ...trail,
                      ...noteList.filter((n) => !logged.includes(n.text)).map((n) => ({ date: n.date, at: n.at, action: `Note (${n.stageName}): ${n.text}`, role: n.by || 'Note', type: 'pc' as const, kind: 'note', _at: n.at ? Date.parse(n.at) : Number(n.id) })),
                    ];
                    const kindOf = (t: any): 'person' | 'note' | 'auto' => (t.kind === 'note' || /^note\b/i.test(t.action) ? 'note' : !t.role || t.role === 'System' ? 'auto' : 'person');
                    const KIND = { person: { c: 'var(--success)', b: 'var(--c-d2ead3)' }, note: { c: '#3C5C8A', b: '#D8E2F0' }, auto: { c: 'var(--c-8a6d12)', b: 'var(--amber-light)' } };
                    const when = (t: any) => (t.at ? new Date(t.at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : t.date);
                    const PER_PAGE = 10;
                    const rows = combined
                      .slice()
                      .sort((a, b) => (Number.isFinite(b._at) ? b._at : 0) - (Number.isFinite(a._at) ? a._at : 0));
                    const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
                    // A lead with a shorter history than the page you were on
                    // must not render blank.
                    const page = Math.min(auditPage, pages - 1);
                    const start = page * PER_PAGE;
                    const shown = rows.slice(start, start + PER_PAGE);
                    const pageBtn = (n: number, labelText: string, disabled: boolean, active = false) => (
                      <span
                        key={labelText + n}
                        onClick={disabled ? undefined : () => setAuditPage(n)}
                        style={{
                          minWidth: 22, textAlign: 'center', padding: '3px 7px', borderRadius: 7, fontSize: 10.5,
                          fontWeight: 700, cursor: disabled ? 'default' : 'pointer',
                          background: active ? 'var(--forest)' : 'transparent',
                          color: active ? 'white' : disabled ? 'var(--c-c9cdc9)' : 'var(--muted)',
                          border: '1px solid ' + (active ? 'var(--forest)' : 'rgba(var(--rgb-shade), 0.09)'),
                        }}
                      >{labelText}</span>
                    );
                    return (
                      <>
                        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 10, color: 'var(--muted)', marginBottom: 10 }}>
                          {(['person', 'note', 'auto'] as const).map((k) => (
                            <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <span style={{ width: 8, height: 8, borderRadius: 99, background: KIND[k].b, border: '2px solid ' + KIND[k].c }} />
                              {k === 'person' ? 'Done by a person' : k === 'note' ? 'Note' : 'Automatic'}
                            </span>
                          ))}
                        </div>
                        {shown.map((t, i) => (
                          <div key={start + i} style={{ display: 'flex', gap: 10, paddingBottom: 12 }}>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 16, flexShrink: 0 }}>
                              <div style={{ width: 10, height: 10, borderRadius: 999, background: KIND[kindOf(t)].b, border: '2px solid ' + KIND[kindOf(t)].c, flexShrink: 0 }} />
                              {i < shown.length - 1 && <div style={{ width: 1, flex: 1, background: 'var(--c-d6e0d7)', marginTop: 3 }} />}
                            </div>
                            <div style={{ flex: 1 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                                <span style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--c-c9cdc9)', flexShrink: 0 }}>{start + i + 1}</span>
                                <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--muted)' }}>{when(t)}</span>
                                <span style={{ fontSize: 8, fontWeight: 700, padding: '1px 5px', borderRadius: 999, background: KIND[kindOf(t)].b, color: KIND[kindOf(t)].c }}>{kindOf(t) === 'auto' ? 'Automatic' : t.role}</span>
                              </div>
                              <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--ink)', lineHeight: 1.45, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{t.action}</div>
                            </div>
                          </div>
                        ))}
                        {rows.length > PER_PAGE && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', paddingTop: 4, borderTop: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                            <span style={{ fontSize: 10, color: 'var(--c-9aa39d)', marginRight: 'auto' }}>
                              {start + 1}–{start + shown.length} of {rows.length}
                            </span>
                            {pageBtn(page - 1, '‹', page === 0)}
                            {Array.from({ length: pages }, (_, n) => pageBtn(n, String(n + 1), false, n === page))}
                            {pageBtn(page + 1, '›', page >= pages - 1)}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>
            </>
          ) : (
            <div style={{ padding: '14px 20px' }}>
              {/* Dec 4 sync (Edward): editing the lead lives here, with its details. */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}><button type="button" className="ak-btn" onClick={() => openEdit(selected)}>Edit lead</button></div>
              {(() => {
                const ld = leadDetails[selected.id];
                // Dec 4: the client's contact and profile moved to the Client tab.
                const sections = leadSections(selected).filter((x) => !CLIENT_SECTIONS.includes(x.key));
                if (sections.length === 0) return <div style={{ fontSize: 12, color: 'var(--c-9aa39d)', fontStyle: 'italic' }}>No additional details captured yet. Use "Edit Lead" to complete the intake form.</div>;
                return <LeadFullDetails leadId={selected.id} stamp={ld?.updatedAt} sections={sections} onEdit={(k) => void openEdit(selected, SECTION_TAB[k] || 1)} />;
              })()}
            </div>
          )}
          </div>
          {/* End scrollable content region */}

          {/* Move to any stage without dragging (Oct 26 review notes) */}
          <div style={{ padding: '10px 20px 0', borderTop: '1px solid rgba(var(--rgb-shade), 0.06)', flexShrink: 0, background: 'var(--surface)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <label htmlFor="lead-move-to" style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)', whiteSpace: 'nowrap' }}>Move to</label>
            <select id="lead-move-to" value="" onChange={(e) => { moveTo(selected, e.target.value); e.target.value = ''; }}
              style={{ flex: 1, minWidth: 0, height: 32, borderRadius: 8, border: '1px solid rgba(var(--rgb-shade), 0.14)', background: 'var(--surface)', color: 'var(--body)', fontFamily: 'inherit', fontSize: 12.5, padding: '0 8px' }}>
              <option value="">{selectedStage.name} — pick a stage…</option>
              <optgroup label="Active">
                {STAGES.filter((st) => !st.isHold && !st.isClosed && st.key !== 'referred_monitoring').map((st) => <option key={st.key} value={st.key} disabled={st.key === selected.stage || blockedFor(selected.id, st.key)}>{st.name}</option>)}
              </optgroup>
              <optgroup label="On hold">
                {STAGES.filter((st) => st.isHold).map((st) => <option key={st.key} value={st.key} disabled={st.key === selected.stage}>{st.name}</option>)}
              </optgroup>
              <optgroup label="Dead or referred">
                {STAGES.filter((st) => (st.isClosed && !st.isHold) || st.key === 'referred_monitoring').map((st) => <option key={st.key} value={st.key} disabled={st.key === selected.stage}>{st.name}</option>)}
              </optgroup>
            </select>
          </div>
          {/* Actions */}
          {selectedStage.isDecision ? (
            <div style={{ padding: '14px 20px', borderTop: '1px solid rgba(var(--rgb-shade), 0.06)', flexShrink: 0, background: 'var(--surface)' }}>
              <div style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)', marginBottom: 8 }}>PM Decision — Does this project fit?</div>
              {!rejectChoice ? (<>
                <div style={{ display: 'flex', gap: 8 }}>
                  <div onClick={() => applyOverride(selected.id, { stage: 'site_visit', stageIdx: stageIndex('site_visit'), daysInStage: 0, status: 'in_progress' })} style={{ flex: 1, padding: 9, borderRadius: 999, fontSize: 12, fontWeight: 600, textAlign: 'center', cursor: 'pointer', background: 'var(--success)', color: 'white' }}>✓ Approve — Good Fit</div>
                  <div onClick={() => setRejectChoice('choosing')} style={{ flex: 1, padding: 9, borderRadius: 999, fontSize: 12, fontWeight: 600, textAlign: 'center', cursor: 'pointer', background: '#F2DFD4', color: '#8E2E0A' }}>✗ Reject — Not a Fit</div>
                </div>
                {prevStageFor(selected) && (
                  <div onClick={() => moveBack(selected, prevStageFor(selected))} style={{ marginTop: 8, padding: 7, borderRadius: 999, fontSize: 11.5, fontWeight: 600, textAlign: 'center', cursor: 'pointer', color: 'var(--muted)' }}>
                    ← Back to {prevStageFor(selected)!.name}
                  </div>
                )}
              </>) : rejectChoice === 'choosing' ? (
                <div>
                  <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 8 }}>What happened to this lead?</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div onClick={() => confirmReject(selected, 'internal')} style={{ padding: 9, borderRadius: 999, fontSize: 12, fontWeight: 600, textAlign: 'center', cursor: 'pointer', background: '#F2DFD4', color: '#8E2E0A' }}>We Pass — not referring it</div>
                    <div onClick={() => confirmReject(selected, 'client')} style={{ padding: 9, borderRadius: 999, fontSize: 12, fontWeight: 600, textAlign: 'center', cursor: 'pointer', background: '#F6E0C4', color: '#93520F' }}>Cancelled</div>
                    <div onClick={() => setRejectChoice({ name: '', company: '', contact: '' })} style={{ padding: 9, borderRadius: 999, fontSize: 12, fontWeight: 600, textAlign: 'center', cursor: 'pointer', background: '#D8E2F0', color: '#3C5C8A' }}>Referred Out</div>
                    <div onClick={() => setRejectChoice(null)} style={{ padding: 7, borderRadius: 999, fontSize: 11.5, fontWeight: 600, textAlign: 'center', cursor: 'pointer', color: 'var(--muted)' }}>Cancel</div>
                  </div>
                </div>
              ) : (
                <div>
                  <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 8 }}>Who was this lead referred to?</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 8 }}>
                    <input value={rejectChoice.name} onChange={(e) => setRejectChoice({ ...rejectChoice, name: e.target.value })} placeholder="Name" style={inputStyle} />
                    <input value={rejectChoice.company} onChange={(e) => setRejectChoice({ ...rejectChoice, company: e.target.value })} placeholder="Company / Firm" style={inputStyle} />
                    <input value={rejectChoice.contact} onChange={(e) => setRejectChoice({ ...rejectChoice, contact: e.target.value })} placeholder="Phone or email" style={inputStyle} />
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <div onClick={() => setRejectChoice('choosing')} style={{ padding: '8px 14px', borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: 'pointer', border: '1px solid rgba(var(--rgb-shade), 0.12)', color: 'var(--forest)' }}>Back</div>
                    <div onClick={() => confirmReject(selected, 'referred', rejectChoice)} style={{ flex: 1, padding: '8px 14px', borderRadius: 999, fontSize: 12, fontWeight: 700, textAlign: 'center', cursor: rejectChoice.name.trim() ? 'pointer' : 'not-allowed', background: rejectChoice.name.trim() ? '#3C5C8A' : 'var(--c-d6ded8)', color: rejectChoice.name.trim() ? 'white' : 'var(--c-9aa39d)' }}>Confirm Referral</div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div style={{ padding: '14px 20px', borderTop: '1px solid rgba(var(--rgb-shade), 0.06)', display: 'flex', flexWrap: 'wrap', gap: 8, flexShrink: 0, background: 'var(--surface)' }}>
              {selected.stage === 'referred_monitoring' ? (
                <div onClick={() => applyOverride(selected.id, { stage: 'rejected', stageIdx: stageIndex('rejected'), daysInStage: 0 })} style={{ flex: '1 1 100%', padding: 9, borderRadius: 999, fontSize: 12, fontWeight: 600, textAlign: 'center', cursor: 'pointer', background: 'var(--forest)', color: 'white' }}>
                  Close monitoring — mark as rejected
                </div>
              ) : (
                <div onClick={() => { const next = nextStageFor(selected); if (next) applyOverride(selected.id, { stage: next.key, stageIdx: next.idx, daysInStage: 0, status: 'in_progress' }); }} style={{ flex: '1 1 100%', padding: 9, borderRadius: 999, fontSize: 12, fontWeight: 600, textAlign: 'center', cursor: 'pointer', background: 'var(--forest)', color: 'white' }}>{nextStageFor(selected) ? 'Move to ' + nextStageFor(selected)!.name : '✓ Complete'}</div>
              )}
              {selected.stageIdx >= stageIndex('client_approval') && !selectedStage.isHold && !selectedStage.isClosed && !selected.convertedProjectId && (
                <div onClick={() => setConverting(selected)} style={{ flex: '1 1 100%', textAlign: 'center', padding: '9px 14px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer', background: 'var(--success)', color: 'white' }}>
                  → Convert to Project
                </div>
              )}
              {selected.convertedProjectId && (
                <div onClick={() => navigate('/projects')} style={{ flex: '1 1 100%', textAlign: 'center', padding: '9px 14px', borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: 'pointer', border: '1px solid rgba(var(--rgb-shade), 0.1)', color: 'var(--success)' }}>
                  Converted — open project #{selected.convertedProjectId}
                </div>
              )}
              {/* Nov 23 ("organize buttons"): Edit shown, the rest under More ▾. */}
              <div style={{ flex: '1 1 100%', display: 'flex', justifyContent: 'flex-end' }}>
                <ButtonBar
                  items={[
                    { label: selected.archived ? 'Restore from archive' : 'Archive', hidden: !(selectedStage.isHold || selectedStage.isClosed), onClick: () => archiveDeal(selected, !selected.archived) },
                    { label: 'Delete lead', danger: true, onClick: () => deleteLead(selected.id) },
                  ]} />
              </div>
            </div>
          )}
        </div>
      )}


      {converting && (
        <ConvertLeadDialog
          deal={converting}
          contractType={leadDetails[converting.id]?.contractType}
          onCancel={() => setConverting(null)}
          onConverted={(project) => {
            // The card is archived server-side, so drop it from the board here.
            setDeals((prev) => prev.filter((d) => d.id !== converting.id));
            setConverting(null);
            setSelectedId(null);
            toast(`${project.name} created in ${stageLabel(project.stage)}`);
          }}
        />
      )}

      {/* Lead Intake drawer */}
      {showNew && (
        <div onClick={closeLeadForm} style={{ position: 'fixed', inset: 0, background: 'rgba(var(--rgb-shade), 0.5)', zIndex: 200, animation: 'fadeIn 0.15s ease' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, background: 'var(--surface)', width: 720, maxWidth: '96vw', display: 'flex', flexDirection: 'column', boxShadow: '-24px 0 60px rgba(var(--rgb-shade), 0.2)', animation: 'scaleIn 0.2s ease' }}>
            <div style={{ padding: '20px 28px 14px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.08)', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexShrink: 0 }}>
              <div>
                <div style={{ fontFamily: BG, fontWeight: 700, fontSize: 20, letterSpacing: '-0.02em' }}>{editingId ? 'Edit Lead' : 'New Lead Intake'}</div>
                <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 3 }}>{editingId ? 'Changes save as you go — Save saves right away.' : 'Saved as soon as it has a project name, then as you go. Enters the board at "New Lead".'}</div>
              </div>
              <div onClick={closeLeadForm} style={{ width: 32, height: 32, borderRadius: 8, display: 'grid', placeItems: 'center', cursor: 'pointer', color: 'var(--muted)', fontSize: 18 }}>×</div>
            </div>

            <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
              {/* Left section nav */}
              <div style={{ width: 180, flexShrink: 0, borderRight: '1px solid rgba(var(--rgb-shade), 0.06)', overflowY: 'auto', padding: '12px 0' }}>
                {TABS.map((t) => {
                  const left = missingIntake(nl as unknown as Record<string, unknown>).filter((f) => f.tab === t.id).length;
                  return (
                    <div key={t.id} onClick={() => setFormTab(t.id)} style={{ padding: '10px 20px', fontSize: 12, fontWeight: formTab === t.id ? 700 : 500, cursor: 'pointer', color: formTab === t.id ? 'var(--forest)' : 'var(--muted)', background: formTab === t.id ? 'var(--mist)' : 'transparent', borderLeft: formTab === t.id ? '3px solid var(--success)' : '3px solid transparent', transition: 'all 0.15s', display: 'flex', gap: 6, alignItems: 'center' }}>
                      <span style={{ flex: 1 }}>{t.label}</span>
                      {left > 0 && <span title={`${left} still to answer`} style={{ fontSize: 10, fontWeight: 700, minWidth: 16, textAlign: 'center', padding: '1px 5px', borderRadius: 999, background: '#F2DFD4', color: '#8E2E0A' }}>{left}</span>}
                    </div>
                  );
                })}
              </div>

              {/* Right form content */}
              <IntakeCtx.Provider value={{ value: (k) => (nl as unknown as Record<string, unknown>)[k], set: (k, v) => setField(k as never, v as never) }}>
              <div style={{ flex: 1, overflowY: 'auto', padding: '20px 28px' }}>
                {formTab === 1 && (<>
                  <SectionTitle>1. Contact Information</SectionTitle>
                  <FormGrid>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <FormField label="Project Name" hint="Defaults from First + Last Name below, but can be edited on its own.">
                        <input value={nl.leadName} onChange={(e) => setField('leadName', e.target.value)} placeholder="e.g. Perez Cottage or 1311 Countryside Ct" style={inputStyle} />
                      </FormField>
                    </div>
                    <FormField field="firstName" label="First Name" hint="Given name of the primary person who contacted us."><input value={nl.firstName} onChange={(e) => setField('firstName', e.target.value)} placeholder="First name" style={inputStyle} /></FormField>
                    <FormField field="lastName" label="Last Name" hint="Family name."><input value={nl.lastName} onChange={(e) => setField('lastName', e.target.value)} placeholder="Last name" style={inputStyle} /></FormField>
                    <FormField field="goByName" label="Go-By Name" hint="What they prefer to be called, if it isn't their first name."><input value={nl.goByName} onChange={(e) => setField('goByName', e.target.value)} placeholder="e.g. Kate for Katherine" style={inputStyle} /></FormField>
                    <FormField field="pronouns" label="Pronouns" hint="How to refer to them in writing."><select value={nl.pronouns} onChange={(e) => setField('pronouns', e.target.value)} style={inputStyle}><option value="">Select...</option>{OPT.pronouns.map((o) => <option key={o}>{o}</option>)}</select><OtherDetail value={nl.pronouns} field="pronouns" details={nl.otherDetails} onChange={(d) => setField('otherDetails', d)} /></FormField>
                    <FormField field="namePronunciation" label="Name Pronunciation" hint="Phonetic spelling if difficult to pronounce."><input value={nl.namePronunciation} onChange={(e) => setField('namePronunciation', e.target.value)} placeholder="e.g. Mah-REE-ah" style={inputStyle} /></FormField>
                    <FormField field="phone" label="Phone Number" hint="Primary lead's best phone number."><input type="tel" value={nl.phone} onChange={(e) => setField('phone', e.target.value)} placeholder="(555) 123-4567" style={inputStyle} /></FormField>
                    <FormField field="email" label="Email" hint="Primary lead's preferred email address."><input type="email" value={nl.email} onChange={(e) => setField('email', e.target.value)} placeholder="email@example.com" style={inputStyle} /></FormField>
                    <FormField field="primaryPointOfContact" label="Primary Point of Contact"><select value={nl.primaryPointOfContact} onChange={(e) => setField('primaryPointOfContact', e.target.value)} style={inputStyle}><option value="">Select...</option>{OPT.primaryPointOfContact.map((o) => <option key={o}>{o}</option>)}</select></FormField>
                    <div style={{ gridColumn: '1 / -1' }}><ContactMethodMatrix value={nl.preferredContactMatrix} onChange={(mx) => setField('preferredContactMatrix', mx)} /></div>
                    <RoleAssignmentTable
                      assignments={nl.roleAssignments || {}}
                      onChange={(next) => setField('roleAssignments', next)}
                      primaryName={[nl.firstName, nl.lastName].filter(Boolean).join(' ') || nl.goByName}
                    />
                  </FormGrid>

                  {/* Secondary contact (Oct 27 backlog): the section stays closed unless there is one. */}
                  <div style={{ marginTop: 16 }}>
                    <FormGrid>
                      <FormField field="secondPointOfContact" label="Is there a secondary contact?" hint="A spouse, partner, owner's rep or anyone else we should talk to.">
                        <div style={{ display: 'flex', gap: 6 }}>
                          {['Yes', 'No'].map((o) => (
                            <button type="button" key={o} aria-pressed={nl.secondPointOfContact === o}
                              onClick={() => { setField('secondPointOfContact', o as never); if (o === 'Yes' && !(nl.additionalContacts || []).length) addContact(); }}
                              style={{ padding: '7px 16px', borderRadius: 999, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', border: '1px solid ' + (nl.secondPointOfContact === o ? 'var(--forest)' : 'rgba(var(--rgb-shade), 0.14)'), background: nl.secondPointOfContact === o ? 'var(--forest)' : 'var(--surface)', color: nl.secondPointOfContact === o ? 'white' : 'var(--ink)' }}>{o}</button>
                          ))}
                        </div>
                      </FormField>
                    </FormGrid>
                    {nl.secondPointOfContact !== 'Yes' && (nl.additionalContacts || []).length > 0 && (
                      <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 8 }}>{(nl.additionalContacts || []).length} more contact{(nl.additionalContacts || []).length === 1 ? '' : 's'} on file — choose Yes to see {(nl.additionalContacts || []).length === 1 ? 'it' : 'them'}.</div>
                    )}
                  </div>

                  {nl.secondPointOfContact === 'Yes' && (nl.additionalContacts || []).map((c, i) => (
                    <div key={c.id} style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid rgba(var(--rgb-shade), 0.08)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--forest)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Additional Contact {i + 1}</div>
                        <div onClick={() => removeContact(c.id)} style={{ fontSize: 11.5, fontWeight: 600, color: '#8E2E0A', cursor: 'pointer' }}>Remove</div>
                      </div>
                      <FormGrid>
                        <FormField label="First Name"><input value={c.firstName} onChange={(e) => updateContact(c.id, { firstName: e.target.value })} placeholder="First name" style={inputStyle} /></FormField>
                        <FormField label="Last Name"><input value={c.lastName} onChange={(e) => updateContact(c.id, { lastName: e.target.value })} placeholder="Last name" style={inputStyle} /></FormField>
                        <FormField label="Go-By Name"><input value={c.goByName} onChange={(e) => updateContact(c.id, { goByName: e.target.value })} placeholder="e.g. Kate for Katherine" style={inputStyle} /></FormField>
                        <FormField label="Pronouns"><select value={c.pronouns} onChange={(e) => updateContact(c.id, { pronouns: e.target.value })} style={inputStyle}><option value="">Select...</option>{OPT.pronouns.map((o) => <option key={o}>{o}</option>)}</select></FormField>
                        <FormField label="Relationship to the lead"><select value={c.relationship || ''} onChange={(e) => updateContact(c.id, { relationship: e.target.value })} style={inputStyle}><option value="">Select...</option>{OPT.relationshipOfSecondContact.map((o) => <option key={o}>{o}</option>)}</select></FormField>
                        <FormField label="Name Pronunciation"><input value={c.namePronunciation} onChange={(e) => updateContact(c.id, { namePronunciation: e.target.value })} placeholder="e.g. Mah-REE-ah" style={inputStyle} /></FormField>
                        <FormField label="Phone Number"><input type="tel" value={c.phone} onChange={(e) => updateContact(c.id, { phone: e.target.value })} placeholder="(555) 123-4567" style={inputStyle} /></FormField>
                        <FormField label="Email"><input type="email" value={c.email} onChange={(e) => updateContact(c.id, { email: e.target.value })} placeholder="email@example.com" style={inputStyle} /></FormField>
                        <div style={{ gridColumn: '1 / -1' }}><ContactMethodMatrix value={c.preferredContactMatrix} onChange={(mx) => updateContact(c.id, { preferredContactMatrix: mx, preferredContactMethod: primaryContactMethod(mx) })} /></div>
                        <RoleAssignmentTable
                          assignments={c.roleAssignments || {}}
                          onChange={(next) => updateContact(c.id, { roleAssignments: next })}
                          primaryName={[c.firstName, c.lastName].filter(Boolean).join(' ') || c.goByName || `Contact ${i + 1}`}
                        />
                      </FormGrid>
                    </div>
                  ))}
                  {nl.secondPointOfContact === 'Yes' && (
                    <div onClick={addContact} style={{ marginTop: 14, display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: 'var(--forest)', cursor: 'pointer' }}>
                      + Add another contact
                    </div>
                  )}
                  <SectionExtras {...sectionExtrasProps('contact')} />
                </>)}
                {formTab === 2 && (<>
                  <SectionTitle>2. Source</SectionTitle>
                  <FormGrid>
                    <FormField field="leadSource" label="Lead Source" hint="How the lead first heard about or was referred to us."><select value={nl.leadSource} onChange={(e) => setField('leadSource', e.target.value)} style={inputStyle}><option value="">Select...</option>{optionsWith(OPT.leadSource, nl.leadSource).map((o) => <option key={o}>{o}</option>)}</select><OtherDetail value={nl.leadSource} field="leadSource" details={nl.otherDetails} onChange={(d) => setField('otherDetails', d)} /></FormField>
                    {(() => {
                      const d = sourceDetailLabel(nl.leadSource);
                      return (
                        <>
                          <FormField field="leadSourceReferrerName" label={d.label} hint={d.hint}>
                            <input value={nl.leadSourceReferrerName} onChange={(e) => setField('leadSourceReferrerName', e.target.value)} placeholder={d.ph} style={inputStyle} />
                          </FormField>
                          {isReferralSource(nl.leadSource) && (
                            <FormField field="leadSourceReferrerPhone" label="Referrer Phone" hint="How to reach the person who referred them.">
                              <input type="tel" value={nl.leadSourceReferrerPhone} onChange={(e) => setField('leadSourceReferrerPhone', e.target.value)} placeholder="(555) 123-4567" style={inputStyle} />
                            </FormField>
                          )}
                          {isEventSource(nl.leadSource) && (
                            <FormField field="leadSourceEventDetail" label="Where It Was" hint="Which event, or where the networking happened.">
                              <input value={nl.leadSourceEventDetail} onChange={(e) => setField('leadSourceEventDetail', e.target.value)} placeholder="Event or networking group" style={inputStyle} />
                            </FormField>
                          )}
                        </>
                      );
                    })()}
                  </FormGrid>
                  <SectionExtras {...sectionExtrasProps('source')} />
                </>)}
                {formTab === 3 && (<>
                  <SectionTitle>3. Project Location</SectionTitle>
                  <FormGrid>
                    <FormField label="Region" hint="Narrows City and County below to speed up finding one. Doesn't change what's saved.">
                      <select value={regionFilter} onChange={(e) => setRegionFilter(e.target.value as Region | 'All')} style={inputStyle}>
                        <option value="All">All regions</option>
                        <option value="NorCal">Northern California</option>
                        <option value="CentralValley">Central Valley</option>
                        <option value="SoCal">Southern California</option>
                      </select>
                    </FormField>
                    <div />
                    <FormField field="projectStreetAddress" label="Project Street Address" hint="Street number. Leave blank if no exact address."><input value={nl.projectStreetAddress} onChange={(e) => setField('projectStreetAddress', e.target.value)} placeholder="Street number" style={inputStyle} /></FormField>
                    <FormField field="projectStreetName" label="Project Street Name"><input value={nl.projectStreetName} onChange={(e) => setField('projectStreetName', e.target.value)} placeholder="Street name" style={inputStyle} /></FormField>
                    <FormField field="projectAddress2" label="Address 2" hint="Unit, suite or floor."><input value={nl.projectAddress2} onChange={(e) => setField('projectAddress2', e.target.value)} placeholder="e.g. Suite 400" style={inputStyle} /></FormField>
                    <FormField field="projectCity" label="Project City">
                      <select value={nl.projectCity} onChange={(e) => setField('projectCity', e.target.value)} style={inputStyle}>
                        <option value="">Select city...</option>
                        {OPT.projectCity.filter((o) => regionFilter === 'All' || regionForCounty(countyForCity(o)) === regionFilter).map((o) => <option key={o}>{o}</option>)}
                      </select>
                    </FormField>
                    <FormField field="projectZipCode" label="Project ZIP Code"><input value={nl.projectZipCode} onChange={(e) => setField('projectZipCode', e.target.value)} placeholder="5-digit ZIP" maxLength={5} style={inputStyle} /></FormField>
                    <FormField field="hasHOA" label="Property has an HOA" hint="Work in an HOA needs association approval."><label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--ink)', cursor: 'pointer', padding: '9px 0' }}><input type="checkbox" checked={nl.hasHOA === 'Yes'} onChange={(e) => setField('hasHOA', e.target.checked ? 'Yes' : 'No')} />Yes, this property is in an HOA</label></FormField>
                    <FormField field="countyLocation" label="County">
                      <select value={nl.countyLocation} onChange={(e) => setField('countyLocation', e.target.value)} style={inputStyle}>
                        <option value="">Select county...</option>
                        {OPT.countyLocation.filter((o) => regionFilter === 'All' || REGION_BY_COUNTY[o.replace(/^County of /, '')] === regionFilter).map((o) => <option key={o}>{o}</option>)}
                      </select>
                    </FormField>
                    <FormField field="occupancyStatus" label="Owner or Tenant" hint="Who the client is to the property. It decides whose approval the work needs."><select value={nl.occupancyStatus} onChange={(e) => setField('occupancyStatus', e.target.value)} style={inputStyle}><option value="">Select...</option>{OPT.occupancyStatus.map((o) => <option key={o}>{o}</option>)}</select><OtherDetail value={nl.occupancyStatus} field="occupancyStatus" details={nl.otherDetails} onChange={(d) => setField('otherDetails', d)} /></FormField>
                  </FormGrid>

                  <SectionTitle>Business Mailing Address</SectionTitle>
                  <div style={{ fontSize: 11.5, color: 'var(--muted)', marginBottom: 10, marginTop: -6 }}>
                    Where correspondence goes for the legal entity — not always the same as where the work is.
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--ink)', cursor: 'pointer', marginBottom: 12 }}>
                    <input
                      type="checkbox"
                      checked={!!nl.addresses?.businessMailing?.sameAsProject}
                      onChange={(e) => {
                        const on = e.target.checked;
                        const current = nl.addresses?.businessMailing || blankAddress();
                        setField('addresses', {
                          ...(nl.addresses || {}),
                          // Ticking copies the project address (and keeps following it); unticking keeps the copy, now editable.
                          businessMailing: on ? mailingFromProject(nl) : { ...current, sameAsProject: false },
                        });
                      }}
                    />
                    Same as project address
                    {nl.addresses?.businessMailing?.sameAsProject && <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>— follows the project address; untick to enter a different one</span>}
                  </label>
                  {(() => {
                    const addr: Address = nl.addresses?.businessMailing || blankAddress();
                    const setAddr = (patch: Partial<Address>) => setField('addresses', { ...(nl.addresses || {}), businessMailing: { ...addr, ...patch } });
                    return (
                      <FormGrid>
                        <FormField label="Street"><input disabled={!!addr.sameAsProject} value={addr.street} onChange={(e) => setAddr({ street: e.target.value })} style={inputStyle} /></FormField>
                        <FormField label="Unit"><input disabled={!!addr.sameAsProject} value={addr.unit} onChange={(e) => setAddr({ unit: e.target.value })} style={inputStyle} /></FormField>
                        <FormField label="City"><input disabled={!!addr.sameAsProject} value={addr.city} onChange={(e) => setAddr({ city: e.target.value })} style={inputStyle} /></FormField>
                        <FormField label="State"><input disabled={!!addr.sameAsProject} value={addr.state} onChange={(e) => setAddr({ state: e.target.value })} style={inputStyle} /></FormField>
                        <FormField label="ZIP"><input disabled={!!addr.sameAsProject} value={addr.zip} onChange={(e) => setAddr({ zip: e.target.value })} style={inputStyle} /></FormField>
                        <FormField label="County"><input disabled={!!addr.sameAsProject} value={addr.county} onChange={(e) => setAddr({ county: e.target.value })} style={inputStyle} /></FormField>
                      </FormGrid>
                    );
                  })()}
                  <SectionExtras {...sectionExtrasProps('location')} />
                </>)}
                {formTab === 4 && (<>
                  <SectionTitle>4. Project Details</SectionTitle>
                  <FormGrid>
                    <FormField field="propertyType" label="Property Type"><select value={nl.propertyType} onChange={(e) => setField('propertyType', e.target.value)} style={inputStyle}><option value="">Select...</option>{OPT.propertyType.map((o) => <option key={o}>{o}</option>)}</select><OtherDetail value={nl.propertyType} field="propertyType" details={nl.otherDetails} onChange={(d) => setField('otherDetails', d)} /></FormField>
                    <FormField field="potentialProjectType" label="Potential Project Type" hint="Sets the property type and fills in the standard scope for that code."><select value={nl.potentialProjectType} onChange={(e) => setField('potentialProjectType', e.target.value)} style={inputStyle}><option value="">Select...</option>{PROJECT_TYPE_GROUPS.map((g) => (<optgroup key={g} label={g}>{PROJECT_TYPES.filter((t) => t.group === g).map((t) => <option key={t.code} value={projectTypeLabel(t)}>{projectTypeLabel(t)}</option>)}</optgroup>))}</select><OtherDetail value={nl.potentialProjectType} field="potentialProjectType" details={nl.otherDetails} onChange={(d) => setField('otherDetails', d)} /></FormField>
                    <FormField field="contractType" label="Contract Type" hint={findContractType(nl.contractType)?.detail || 'How the work is delivered: design only, build only, or design-build.'}><select value={nl.contractType} onChange={(e) => setField('contractType', e.target.value)} style={inputStyle}><option value="">Select...</option>{CONTRACT_TYPES.map((c) => <option key={c.code} value={contractTypeLabel(c)}>{contractTypeLabel(c)}</option>)}</select></FormField>
                    <FormField field="website" label="Website" hint="Project or business website, if there is one."><input value={nl.website || ''} onChange={(e) => setField('website', e.target.value)} placeholder="https://example.com" style={inputStyle} /></FormField>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>Homework Completed</div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {OPT.homeworkCompleted.map((o) => { const on = nl.homeworkCompleted.includes(o); return <div key={o} onClick={() => toggleHomework(o)} style={{ padding: '5px 10px', borderRadius: 6, fontSize: 11, cursor: 'pointer', border: '1px solid ' + (on ? 'var(--success)' : 'rgba(var(--rgb-shade), 0.1)'), background: on ? 'var(--c-d2ead3)' : 'var(--surface)', color: on ? 'var(--forest)' : 'var(--ink)', fontWeight: on ? 600 : 400, userSelect: 'none' }}>{o}</div>; })}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--c-9aa39d)', fontStyle: 'italic', marginTop: 6 }}>Select all preliminary work the client has already completed.</div>
                    </div>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: 4 }}>Project Vision / Scope<IntakeMark field="projectVision" /></div>
                        {findProjectType(nl.potentialProjectType) && (
                          // Appends rather than replaces, so nothing already written is lost.
                          <span
                            onClick={() => setField('projectVision', appendScope(nl.projectVision, findProjectType(nl.potentialProjectType)!.scope))}
                            style={{ marginLeft: 'auto', fontSize: 10.5, fontWeight: 700, color: 'var(--forest)', cursor: 'pointer' }}
                          >
                            + Standard scope for {findProjectType(nl.potentialProjectType)!.code}
                          </span>
                        )}
                      </div>
                      {isNA(nl.projectVision) ? <NaBox field="projectVision" /> : <textarea value={nl.projectVision} onChange={(e) => setField('projectVision', e.target.value)} placeholder="Describe what the client wants to accomplish..." rows={5} style={{ ...inputStyle, resize: 'vertical', minHeight: 96 }} />}
                      <div style={{ fontSize: 10, color: 'var(--c-9aa39d)', fontStyle: 'italic', marginTop: 4 }}>The standard scope for the selected project type is filled in automatically. Add the specifics for this client.</div>
                    </div>
                  </FormGrid>
                  <SectionExtras {...sectionExtrasProps('project')} />
                </>)}
                {formTab === 5 && (<>
                  <SectionTitle>5. Budget & Timeline</SectionTitle>
                  <FormGrid>
                    <FormField field="reasonForProject" label="Reason for Project"><select value={nl.reasonForProject} onChange={(e) => setField('reasonForProject', e.target.value)} style={inputStyle}><option value="">Select...</option>{OPT.reasonForProject.map((o) => <option key={o}>{o}</option>)}</select><OtherDetail value={nl.reasonForProject} field="reasonForProject" details={nl.otherDetails} onChange={(d) => setField('otherDetails', d)} /></FormField>
                    <FormField field="budgetPosition" label="Budget Position" hint="How the client currently thinks about budget."><select value={nl.budgetPosition} onChange={(e) => setField('budgetPosition', e.target.value)} style={inputStyle}><option value="">Select...</option>{OPT.budgetPosition.map((o) => <option key={o}>{o}</option>)}</select></FormField>
                    <FormField field="fundingStatus" label="Funding Status" hint="How prepared the client is to fund the project."><select value={nl.fundingStatus} onChange={(e) => setField('fundingStatus', e.target.value)} style={inputStyle}><option value="">Select...</option>{OPT.fundingStatus.map((o) => <option key={o}>{o}</option>)}</select></FormField>
                    <FormField field="desiredStart" label="Desired Start"><select value={nl.desiredStart} onChange={(e) => setField('desiredStart', e.target.value)} style={inputStyle}><option value="">Select...</option>{OPT.desiredStart.map((o) => <option key={o}>{o}</option>)}</select></FormField>
                    <FormField field="designDuration" label="Design Duration" hint="How long the client expects design to take — their expectation, not our schedule."><select value={nl.designDuration} onChange={(e) => setField('designDuration', e.target.value)} style={inputStyle}><option value="">Select...</option>{OPT.designDuration.map((o) => <option key={o}>{o}</option>)}</select></FormField>
                    <FormField field="constructionDuration" label="Construction Duration" hint="How long the client expects construction to take."><select value={nl.constructionDuration} onChange={(e) => setField('constructionDuration', e.target.value)} style={inputStyle}><option value="">Select...</option>{OPT.constructionDuration.map((o) => <option key={o}>{o}</option>)}</select></FormField>
                    {nl.expectedDuration && <FormField field="expectedDuration" label="Expected Duration (earlier, overall)" hint="From before design and construction were asked separately."><select value={nl.expectedDuration} onChange={(e) => setField('expectedDuration', e.target.value)} style={inputStyle}><option value="">Select...</option>{OPT.expectedDuration.map((o) => <option key={o}>{o}</option>)}</select></FormField>}
                    <FormField field="expectedLengthOfOwnership" label="Expected Length of Ownership"><select value={nl.expectedLengthOfOwnership} onChange={(e) => setField('expectedLengthOfOwnership', e.target.value)} style={inputStyle}><option value="">Select...</option>{OPT.expectedLengthOfOwnership.map((o) => <option key={o}>{o}</option>)}</select></FormField>
                  </FormGrid>
                  <SectionExtras {...sectionExtrasProps('budget')} />
                </>)}
                {formTab === 6 && (<>
                  <SectionTitle>6. Client Profile</SectionTitle>
                  <FormGrid>
                    <FormField field="decisionMakers" label="Decision Makers" hint="Who makes final decisions about scope, budget, and design."><select value={nl.decisionMakers} onChange={(e) => setField('decisionMakers', e.target.value)} style={inputStyle}><option value="">Select...</option>{optionsWith(OPT.decisionMakers, nl.decisionMakers).map((o) => <option key={o}>{o}</option>)}</select><OtherDetail value={nl.decisionMakers} field="decisionMakers" details={nl.otherDetails} onChange={(d) => setField('otherDetails', d)} /></FormField>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 4 }}>Client Personality<IntakeMark field="clientPersonality" /></div>
                      {isNA(nl.clientPersonality) ? <NaBox field="clientPersonality" /> : <select value={nl.clientPersonality} onChange={(e) => setField('clientPersonality', e.target.value)} style={inputStyle}><option value="">Select...</option>{OPT.clientPersonality.map((o) => <option key={o}>{o}</option>)}</select>}
                      <div style={{ fontSize: 10, color: 'var(--c-9aa39d)', fontStyle: 'italic', marginTop: 6 }}>Based on the first conversation, select the personality style that most closely reflects how the client communicates and makes decisions.</div>
                    </div>
                  </FormGrid>
                  <SectionExtras {...sectionExtrasProps('clientProfile')} />
                  {/* Nov 28 deck (slide 16): the Client Card lives in the Client Profile. It saves as you type. */}
                  <div style={{ marginTop: 18, borderTop: '1px solid rgba(var(--rgb-shade), 0.08)' }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--forest)', padding: '14px 0 0' }}>Client card — who they are</div>
                    {editingId ? (
                      <div style={{ margin: '0 -20px' }}>
                        <ClientBackgroundPanel
                          leadId={editingId}
                          clientName={[nl.firstName, nl.lastName].filter(Boolean).join(' ').trim() || nl.leadName || 'the client'}
                          value={(leadDetails[editingId] as any)?.clientBackground as ClientBackground | undefined}
                          version={() => leadStamp(editingId, leadDetailsRef.current[editingId]?.updatedAt)}
                          onSaved={(bg, updatedAt) => setLeadDetails((p) => ({ ...p, [editingId]: { ...(p[editingId] || nl), clientBackground: bg, ...(updatedAt ? { updatedAt } : {}) } as NewLead }))}
                        />
                      </div>
                    ) : <div style={{ fontSize: 12, color: 'var(--c-9aa39d)', fontStyle: 'italic', paddingTop: 6 }}>Save the lead first (add a project name) — then the client card can be filled in here.</div>}
                  </div>
                </>)}
              </div>
              </IntakeCtx.Provider>
            </div>

            {/* Footer */}
            <div style={{ padding: '14px 28px 18px', borderTop: '1px solid rgba(var(--rgb-shade), 0.08)', display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'flex-end', flexShrink: 0 }}>
              {(() => {
                const missing = missingIntake(nl as unknown as Record<string, unknown>);
                return missing.length ? (
                  <button type="button" onClick={() => setFormTab(missing[0].tab)} title={`Every field needs an answer or N/A before the lead moves past New Lead: ${missing.map((f) => f.label).join(', ')}`}
                    style={{ border: 0, background: 'transparent', padding: 0, font: 'inherit', fontSize: 12, fontWeight: 600, color: '#8E2E0A', cursor: 'pointer', textAlign: 'left' }}>
                    {missing.length} to answer or N/A →
                  </button>
                ) : <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--success)' }}>Intake complete</span>;
              })()}
              <div style={{ flex: 1, minWidth: 0 }}><SaveBar auto={leadAuto} blocked={leadNameOk ? undefined : 'Add a project name (2+ letters) to save'} /></div>
              <div onClick={closeLeadForm} style={{ padding: '10px 18px', borderRadius: 999, fontSize: 13, fontWeight: 600, cursor: 'pointer', border: '1px solid rgba(var(--rgb-shade), 0.12)', background: 'var(--surface)' }}>{leadAuto.dirty && !leadNameOk && !editingId ? 'Discard' : 'Done'}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const inputStyle: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 8, border: '1px solid rgba(var(--rgb-shade), 0.12)', background: 'var(--panel)', fontSize: 13, fontFamily: 'inherit', color: 'var(--ink)', outline: 'none' };
function SectionTitle({ children }: { children: React.ReactNode }) { return <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--forest)', marginBottom: 14, paddingBottom: 8, borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>{children}</div>; }
function FormGrid({ children }: { children: React.ReactNode }) { return <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px 20px' }}>{children}</div>; }
/** The New Lead intake's values, for the required marks and N/A buttons (Oct 27 backlog). */
const IntakeCtx = createContext<{ value: (k: string) => unknown; set: (k: string, v: unknown) => void } | null>(null);

/** Required mark and the N/A switch for one intake field. */
function IntakeMark({ field }: { field: string }) {
  const ctx = useContext(IntakeCtx);
  if (!ctx) return null;
  const v = ctx.value(field);
  const na = isNA(v);
  return (
    <>
      {!intakeAnswered(v) && <span title="Needs an answer, or N/A" style={{ color: '#8E2E0A' }}> *</span>}
      <button type="button" onClick={() => ctx.set(field, na ? '' : NA_VALUE)} title={na ? 'Clear N/A' : 'Not applicable to this lead'} aria-pressed={na}
        style={{ marginLeft: 'auto', fontSize: 9.5, fontWeight: 700, padding: '2px 8px', borderRadius: 999, cursor: 'pointer', textTransform: 'none', letterSpacing: 0, border: '1px solid ' + (na ? 'var(--forest)' : 'rgba(var(--rgb-shade), 0.14)'), background: na ? 'var(--forest)' : 'var(--surface)', color: na ? 'white' : 'var(--muted)' }}>
        N/A
      </button>
    </>
  );
}

const NaBox = ({ field }: { field: string }) => {
  const ctx = useContext(IntakeCtx);
  return <div style={{ padding: '9px 11px', borderRadius: 9, background: 'var(--panel)', fontSize: 13, color: 'var(--muted)' }}>Not applicable <button type="button" onClick={() => ctx?.set(field, '')} style={{ border: 0, background: 'transparent', padding: 0, marginLeft: 6, font: 'inherit', fontSize: 12, fontWeight: 700, color: 'var(--forest)', cursor: 'pointer' }}>Answer it</button></div>;
};

function FormField({ label, hint, field, children }: { label: string; hint?: string; field?: string; children: React.ReactNode }) {
  const ctx = useContext(IntakeCtx);
  const na = !!field && !!ctx && isNA(ctx.value(field));
  return (
    <div>
      <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 4 }}>{label}{field && <IntakeMark field={field} />}</div>
      {na ? <NaBox field={field!} /> : children}
      {hint && !na && <div style={{ fontSize: 10, color: 'var(--c-9aa39d)', fontStyle: 'italic', marginTop: 4 }}>{hint}</div>}
    </div>
  );
}

/**
 * One row per role: either the primary contact holds it too, or someone
 * else does, typed in by name -- matches the office's own roster sheet
 * (role, how many, who) rather than asking for a full contact card per
 * person just to note who's the Approver.
 */
function RoleAssignmentTable({
  assignments, onChange, primaryName,
}: {
  assignments: Record<string, { sameAsPrimary: boolean; name: string }>;
  onChange: (next: Record<string, { sameAsPrimary: boolean; name: string }>) => void;
  primaryName: string;
}) {
  const row = (code: string) => assignments[code] || { sameAsPrimary: false, name: '' };
  const patch = (code: string, p: Partial<{ sameAsPrimary: boolean; name: string }>) =>
    onChange({ ...assignments, [code]: { ...row(code), ...p } });
  const roles = CONTACT_ROLES.filter((r) => r.code !== 'PC');
  const allSame = roles.every((r) => row(r.code).sameAsPrimary);

  return (
    <div style={{ gridColumn: '1 / -1' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Roles</span>
        {/* Dec 3 (Edward): one tick when the same person holds every role, instead of ticking each one. */}
        <label style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 600, color: 'var(--forest)', cursor: 'pointer' }}>
          <input type="checkbox" aria-label="Same person for every role" checked={allSame}
            onChange={(e) => onChange(Object.fromEntries(roles.map((r) => [r.code, { sameAsPrimary: e.target.checked, name: e.target.checked ? '' : row(r.code).name }])))} />
          {primaryName.trim() || 'Primary Contact'} for every role
        </label>
      </div>
      <div style={{ border: '1px solid rgba(var(--rgb-shade), 0.08)', borderRadius: 10, overflow: 'hidden' }}>
        {roles.map((r, i) => {
          const a = row(r.code);
          return (
            <div key={r.code} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', borderTop: i ? '1px solid rgba(var(--rgb-shade), 0.05)' : 'none', flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 170px', minWidth: 150 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink)' }}>{r.label}</span>
                {r.required && <span style={{ color: '#8E2E0A' }}> *</span>}
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--body)', cursor: 'pointer', flexShrink: 0 }}>
                <input type="checkbox" checked={a.sameAsPrimary} onChange={(e) => patch(r.code, { sameAsPrimary: e.target.checked, name: e.target.checked ? '' : a.name })} />
                Same as {primaryName.trim() || 'Primary Contact'}
              </label>
              {!a.sameAsPrimary && (
                <input
                  value={a.name}
                  onChange={(e) => patch(r.code, { name: e.target.value })}
                  placeholder="Person's name"
                  style={{ ...inputStyle, flex: '1 1 160px', width: 'auto', padding: '6px 9px' }}
                />
              )}
            </div>
          );
        })}
      </div>
      <div style={{ fontSize: 10, color: 'var(--c-9aa39d)', marginTop: 5, lineHeight: 1.5 }}>Roles marked <b>*</b> are required somewhere on the lead before it converts. Full contact details for anyone named here can be filled in on the Contacts tab once the lead is saved.</div>
    </div>
  );
}

/**
 * Every section's escape hatch: a free-text Notes box plus any number of
 * ad-hoc label/value fields, for whatever this section's fixed questions
 * don't cover -- a gate code, a special instruction, anything.
 */
function SectionExtras({ notes, fields, onNoteChange, onAddField, onFieldChange, onRemoveField }: {
  notes: string;
  fields: CustomField[];
  onNoteChange: (v: string) => void;
  onAddField: () => void;
  onFieldChange: (id: string, patch: Partial<CustomField>) => void;
  onRemoveField: (id: string) => void;
}) {
  return (
    <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid rgba(var(--rgb-shade), 0.08)' }}>
      <FormField label="Notes" hint="Anything else worth capturing for this section.">
        <textarea value={notes} onChange={(e) => onNoteChange(e.target.value)} rows={2} placeholder="Optional notes…" style={{ ...inputStyle, resize: 'vertical' }} />
      </FormField>
      {fields.map((f) => (
        <div key={f.id} style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'flex-end' }}>
          <div style={{ flex: 1 }}><FormField label="Field label"><input value={f.label} onChange={(e) => onFieldChange(f.id, { label: e.target.value })} placeholder="e.g. Gate code" style={inputStyle} /></FormField></div>
          <div style={{ flex: 1 }}><FormField label="Value"><input value={f.value} onChange={(e) => onFieldChange(f.id, { value: e.target.value })} style={inputStyle} /></FormField></div>
          <div onClick={() => onRemoveField(f.id)} style={{ paddingBottom: 9, fontSize: 11.5, fontWeight: 600, color: '#8E2E0A', cursor: 'pointer', whiteSpace: 'nowrap' }}>Remove</div>
        </div>
      ))}
      <div onClick={onAddField} style={{ marginTop: 10, display: 'inline-flex', alignItems: 'center', fontSize: 12, fontWeight: 700, color: 'var(--forest)', cursor: 'pointer' }}>
        + Add custom field
      </div>
    </div>
  );
}
