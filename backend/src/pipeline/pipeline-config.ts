import { STAGES } from '../seed-data/pipeline';
import { readMeetingTexts, type MeetingTextsConfig } from '../sms/meeting-texts';

/**
 * Dec 4 sync (Edward): "I1 and I2" -- admin and principal -- change the CRM
 * stages themselves: each bucket's name (e.g. "Contact attempted" → "First
 * contact"), who is responsible (PC or PM), its response-time target, and the
 * default agenda for a first meeting. Stages keep their keys, so leads, tasks
 * and files filed under a stage stay where they are when it is renamed.
 */
export interface PipelineConfig {
  slaDays: Record<string, number>;
  stageNames: Record<string, string>;
  stageOwners: Record<string, 'PC' | 'PM'>;
  defaultAgenda: string;
  siteVisitAgenda: string;
  welcomeEmail: WelcomeEmailTemplate;
  /** Dec 3: the automatic text to the client before their virtual meeting and site visit. */
  meetingTexts: MeetingTextsConfig;
}

/**
 * Dec 4 sync (Edward): the client welcome email -- the one asking for
 * as-builts and other documents -- is edited by the office, not a developer.
 * {project} and {days} are filled in when it is sent. Each requested document
 * can carry a one-line explanation, because clients don't know what an
 * "as-built" is.
 */
export interface WelcomeEmailTemplate {
  subject: string;
  intro: string;
  documentsHeading: string;
  /** Nov 28 deck: two groups -- what the client said they have, then the rest "if you happen to have any". */
  haveIntro: string;
  othersHeading: string;
  othersIntro: string;
  /** Used instead of othersIntro when the client said they have none of the documents. */
  noneYet: string;
  definitions: Record<string, string>;
  moreDocuments: string;
  closing: string;
  /** Dec 3 (Edward): a short note on how their information is used. Empty leaves it out. */
  privacy: string;
}

export const DEFAULT_WELCOME: WelcomeEmailTemplate = {
  subject: 'Thank you — next steps for {project}',
  intro: 'Here’s a summary of what you told us, and what would help us most next.',
  documentsHeading: 'Documents you have',
  haveIntro: 'We understand you have the following. Please upload them at your convenience — they help us understand your vision.',
  othersHeading: 'Other documents that would help',
  othersIntro: 'If you happen to have any of these, please feel free to share them too. They help us understand your vision and the current condition of your property.',
  noneYet: 'We understand you may not have any of these files at this time, but if you happen to find any, please share them with us.',
  definitions: {
    'As-Builts': 'Drawings of the property as it stands today — floor plans, elevations and sections. If you don’t have them, older plans, permit drawings or a real-estate floor plan help too.',
    'Survey': 'A land or boundary survey showing property lines, setbacks, easements and levels.',
    'Soils / Geotechnical Report': 'An engineer’s report on the ground under the building, used to design foundations and additions.',
    'Hazardous Materials Report': 'A test for asbestos, lead paint or mold — usually needed before demolition in an older building.',
    'Seismic Report': 'An engineer’s review of how the building holds up in an earthquake, and any upgrades it needs.',
    'Inspection Files': 'Home or building inspection reports, for example from when you bought the property.',
    'Disclosures': 'The seller’s disclosure documents from your purchase.',
    'Permit Set': 'Drawings and approvals from earlier permits on the property.',
    'Renderings': 'Any 3D images or visualisations you already have.',
    'Lease': 'For a tenant improvement: the lease, or the landlord’s work letter and rules.',
    'Finish Selections': 'Materials, fixtures and finishes you have already picked.',
    'Inspiration Images': 'Photos or links of spaces you like.',
    'Sketches': 'Your own sketches or notes — hand-drawn is fine.',
  },
  moreDocuments: 'Anything else you have is welcome too — old plans, permits, reports, warranties, photos of the property, or notes.',
  closing: 'Upload whatever you have with the button below — photos from your phone are fine. The link is private to you and works for {days} days; no account needed.',  privacy: 'We use what you share with us only to plan and run your project. We never sell or rent your personal information, and you can ask us to delete it at any time.',
};

export const DEFAULT_AGENDA = '5-minute introductions, then a walkthrough of the project and next steps.';
export const DEFAULT_SITE_AGENDA = 'Walk the property together, look at the areas you want to change, take measurements and photos, then agree the next steps.';
export const CONFIG_KEYS = { slaDays: 'pipeline.slaDays', stageNames: 'pipeline.stageNames', stageOwners: 'pipeline.stageOwners', defaultAgenda: 'pipeline.defaultAgenda', siteVisitAgenda: 'pipeline.siteVisitAgenda', welcomeEmail: 'pipeline.welcomeEmail', meetingTexts: 'pipeline.meetingTexts' } as const;
const KEYS = new Set(STAGES.map((s) => s.key));
const parse = (v: string | null | undefined) => { try { const o = JSON.parse(v || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };

/** Only known stages; names trimmed to 40 characters; owners PC or PM; days 0–90 in half days. */
export function cleanConfig(input: Partial<Record<keyof PipelineConfig, unknown>>): Partial<PipelineConfig> {
  const out: Partial<PipelineConfig> = {};
  if (input.stageNames !== undefined) {
    const o: Record<string, string> = {};
    for (const [k, v] of Object.entries((input.stageNames as Record<string, unknown>) || {})) {
      const name = String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
      const base = STAGES.find((s) => s.key === k);
      if (KEYS.has(k) && name && name !== base?.name) o[k] = name;
    }
    const names = new Set<string>();
    for (const s of STAGES) {
      const n = (o[s.key] || s.name).toLowerCase();
      if (names.has(n)) throw new Error(`Two stages can’t both be called “${o[s.key] || s.name}”.`);
      names.add(n);
    }
    out.stageNames = o;
  }
  if (input.stageOwners !== undefined) {
    const o: Record<string, 'PC' | 'PM'> = {};
    for (const [k, v] of Object.entries((input.stageOwners as Record<string, unknown>) || {})) {
      const base = STAGES.find((s) => s.key === k);
      if (base && (v === 'PC' || v === 'PM') && v !== base.owner) o[k] = v;
    }
    out.stageOwners = o;
  }
  if (input.slaDays !== undefined) {
    const o: Record<string, number> = {};
    for (const [k, v] of Object.entries((input.slaDays as Record<string, unknown>) || {})) {
      const n = Math.round(Number(v) * 2) / 2;
      if (KEYS.has(k) && Number.isFinite(n) && n >= 0 && n <= 90) o[k] = n;
    }
    out.slaDays = o;
  }
  if (input.defaultAgenda !== undefined) out.defaultAgenda = String(input.defaultAgenda ?? '').trim().slice(0, 1000);
  if (input.siteVisitAgenda !== undefined) out.siteVisitAgenda = String(input.siteVisitAgenda ?? '').trim().slice(0, 1000);
  // null puts the standard wording back.
  if (input.welcomeEmail !== undefined) out.welcomeEmail = input.welcomeEmail === null ? (null as any) : cleanWelcome(input.welcomeEmail);
  if (input.meetingTexts !== undefined) out.meetingTexts = readMeetingTexts(JSON.stringify(input.meetingTexts ?? {}));
  return out;
}

export function readConfig(get: Record<string, string | null | undefined>): PipelineConfig {
  return {
    slaDays: parse(get[CONFIG_KEYS.slaDays]),
    stageNames: parse(get[CONFIG_KEYS.stageNames]),
    stageOwners: parse(get[CONFIG_KEYS.stageOwners]),
    defaultAgenda: (get[CONFIG_KEYS.defaultAgenda] || '').trim() || DEFAULT_AGENDA,
    siteVisitAgenda: (get[CONFIG_KEYS.siteVisitAgenda] || '').trim() || DEFAULT_SITE_AGENDA,
    welcomeEmail: readWelcome(get[CONFIG_KEYS.welcomeEmail]),
    meetingTexts: readMeetingTexts(get[CONFIG_KEYS.meetingTexts]),
  };
}

/** The stage a task's "section:<name>" label points at -- by key, today's name, or the original name. */
export function stageOfSection(name: string, cfg?: Pick<PipelineConfig, 'stageNames'> | null) {
  const n = name.trim().toLowerCase();
  return STAGES.find((s) => s.key === n || s.name.toLowerCase() === n || (cfg?.stageNames?.[s.key] || '').toLowerCase() === n) || null;
}

const text = (v: unknown, max: number) => String(v ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);

/** Saved as given (empty fields fall back to the default when read); up to 60 document explanations. */
export function cleanWelcome(v: unknown): WelcomeEmailTemplate {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const defs: Record<string, string> = {};
  for (const [k, d] of Object.entries((o.definitions as Record<string, unknown>) || {}).slice(0, 60)) {
    const key = text(k, 80).replace(/\s+/g, ' ');
    if (key) defs[key] = text(d, 400);
  }
  return {
    subject: text(o.subject, 150).replace(/\s+/g, ' '),
    intro: text(o.intro, 2000),
    documentsHeading: text(o.documentsHeading, 80),
    haveIntro: text(o.haveIntro, 600),
    othersHeading: text(o.othersHeading, 80),
    othersIntro: text(o.othersIntro, 600),
    noneYet: text(o.noneYet, 600),
    definitions: defs,
    moreDocuments: text(o.moreDocuments, 1000),
    privacy: text(o.privacy, 600),
    closing: text(o.closing, 1000),
  };
}

/** What's saved, with the default for anything left empty. An explanation or the "anything else" line saved empty means none. */
export function readWelcome(raw: string | null | undefined): WelcomeEmailTemplate {
  const saved = parse(raw) as Partial<WelcomeEmailTemplate>;
  const pick = (k: Exclude<keyof WelcomeEmailTemplate, 'definitions'>) => (typeof saved[k] === 'string' && saved[k] ? saved[k] as string : DEFAULT_WELCOME[k]);
  return {
    subject: pick('subject'), intro: pick('intro'), documentsHeading: pick('documentsHeading'), closing: pick('closing'),
    othersHeading: pick('othersHeading'), noneYet: pick('noneYet'),
    // The two group intros can be switched off by clearing them.
    haveIntro: typeof saved.haveIntro === 'string' ? saved.haveIntro : DEFAULT_WELCOME.haveIntro,
    othersIntro: typeof saved.othersIntro === 'string' ? saved.othersIntro : DEFAULT_WELCOME.othersIntro,
    // The "anything else" line can be switched off by clearing it.
    moreDocuments: typeof saved.moreDocuments === 'string' ? saved.moreDocuments : DEFAULT_WELCOME.moreDocuments,
    privacy: typeof saved.privacy === 'string' ? saved.privacy : DEFAULT_WELCOME.privacy,
    definitions: saved.definitions && typeof saved.definitions === 'object' ? saved.definitions : { ...DEFAULT_WELCOME.definitions },
  };
}

/** {project} and {days} in a template line. */
export const fillTemplate = (t: string, vars: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
