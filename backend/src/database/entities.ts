import type { PendingNotice } from '../notifications/pending-notices';
import { Column, Entity, Index, PrimaryColumn, PrimaryGeneratedColumn, VersionColumn } from 'typeorm';
import type { TaskAttachment, TaskComment, ChecklistItem, ActivityEvent, DerivedRef } from './task.types';

const TEXT = { type: 'nvarchar', length: 'MAX' } as const;

@Entity('projects')
export class ProjectEntity {
  @PrimaryColumn('int') id!: number;
  /** Buildings on the lot (Batch 6), e.g. Main house and ADU, each with its own phases; empty = one building. */
  @Column({ type: 'simple-json', nullable: true }) structures!: { key: string; name: string }[] | null;
  @Column() priority!: string;
  @Column() name!: string;
  @Column() location!: string;
  @Column() typeOfWork!: string;
  @Column() contractType!: string;
  @Column() contractAmt!: string;
  @Column() estStart!: string;
  @Column() duration!: string;
  @Column(TEXT) scope!: string;
  @Column() stage!: string;
  @Column('int') progress!: number;
  @Column({ nullable: true }) referral!: string;
  @Column() contactedBy!: string;
  @Column() imgColor!: string;
  @Column(TEXT) img!: string;
  // Set by dragging on the Design board. Overrides the phase derived from
  // task progress, so a team can park a project where they say it is.
  @Column({ nullable: true }) designPhase!: string;
  /** High Viz (Oct 20): a project the team wants everyone following High Viz to hear about. */
  @Column({ type: 'bit', nullable: true }) highViz!: boolean | null;
  /** Prefix for its task numbers (NARV-T-2026-0001); blank = made from the name (see database/serials.ts). */
  @Column({ type: 'nvarchar', length: 12, nullable: true }) code!: string | null;
  /** Pricing (LS, T&M, T&M NTE, CS) and labour (PW, CP) codes, shown as badges on the dashboard. */
  @Column({ type: 'nvarchar', length: 20, nullable: true }) pricing!: string | null;
  @Column({ type: 'nvarchar', length: 20, nullable: true }) labor!: string | null;
  @Column({ nullable: true }) leadId!: string; // links to the originating LeadEntity (intake questionnaire)
  @Column({ type: 'nvarchar', length: 1000, nullable: true }) siteAccess!: string; // lockbox / gate codes, how to get on site
  @Column({ nullable: true }) fileRoomSyncedAt!: string; // ISO time the File Room last pulled this project's Drive folder
  /** Top-level File Room folders that make up the build set (drawings, selections, specs): the project's Plan & File Room under Construction shows these (Oct 30 sync). */
  @Column({ type: 'simple-json', nullable: true }) buildSetFolders!: string[] | null;
  /** Its backup Google Sheet (Tasks, RFIs, change orders, FOR RECORD, meetings), refreshed nightly (Oct 30 sync). */
  @Column({ type: 'nvarchar', length: 120, nullable: true }) backupSheetId!: string | null;
  @Column({ nullable: true }) introLetterSentAt!: string; // ISO timestamp when the Introduction Letter was sent
  // The composed Introduction Letter, saved as a draft before it's sent --
  // separate from the plain-text template default, so an edit survives a
  // reload instead of re-merging from the template every time the tab opens.
  @Column({ nullable: true }) introLetterSubject!: string;
  @Column({ type: 'nvarchar', length: 'MAX', nullable: true }) introLetterHtml!: string;
  // Set once the client has signed. Locks the AEC Team roster in the Project
  // Program against further edits -- it's assembled provisionally during
  // programming, but who's actually on the job is only final once there's a
  // signed contract to hold them to.
  @Column({ type: 'bit', nullable: true }) contractApproved!: boolean | null;
  // Which entry of the programme template library (settings key
  // 'programme.templates') this project's Phase Board is built from -- a
  // kitchen remodel and a ground-up build don't share one shape. Unset falls
  // back to the library's first entry.
  @Column({ nullable: true }) templateKey!: string;
  /** Who fills each role on this project (Nov 13): role key (projectManager...) -> users.id. Copied from the CRM deal when converted. */
  @Column({ type: 'simple-json', nullable: true }) roles!: Record<string, string> | null;
  /** client (default) or internal, e.g. business development (Nov 13): internal ones are never shown to clients or subs. */
  @Column({ type: 'nvarchar', length: 20, nullable: true }) kind!: string | null;
  /** When the stage last changed (Nov 13): closed-out / cancelled projects are archived 10 days after. */
  @Column({ type: 'nvarchar', length: 40, nullable: true }) stageChangedAt!: string | null;
  /** Set when archived (automatically or by hand); empty = active. */
  @Column({ type: 'nvarchar', length: 40, nullable: true }) archivedAt!: string | null;
  @Column({ nullable: true }) website!: string; // rolls over from the originating lead at conversion
  /** True when the project doesn't use the Project Program workbook (outsourced, software, small jobs); its answers are kept. */
  @Column({ nullable: true, default: false }) programOff!: boolean;
  /** Nov 28 deck: the week this project's daily logs roll up by (sun-sat default, mon-sun, mon-fri, sat-fri). */
  @Column({ type: 'nvarchar', length: 10, nullable: true }) weekSpan!: string | null;
  // On hold: parked without leaving its stage, with a follow-up task (holdTaskId)
  // for whoever picks it back up on holdUntil. Empty holdSince = active.
  @Column({ nullable: true }) holdSince!: string;
  @Column({ nullable: true }) holdUntil!: string;
  @Column({ type: 'nvarchar', length: 'MAX', nullable: true }) holdReason!: string;
  @Column({ nullable: true }) holdBy!: string;
  @Column({ nullable: true }) holdTaskId!: string;
  /** Every hold, change and resume, oldest first. */
  @Column({ type: 'simple-json', nullable: true }) holdHistory!: { action: 'hold' | 'changed' | 'resumed'; at: string; by: string; until?: string; reason?: string; followUp?: string }[] | null;
}

@Entity('people')
export class PersonEntity {
  @PrimaryColumn('int') id!: number;
  /** Photos of their business card, front and back (Drive files), kept with the contact. */
  @Column({ type: 'simple-json', nullable: true }) businessCards!: { front?: TaskAttachment | null; back?: TaskAttachment | null } | null;
  @Column() name!: string;
  @Column() role!: string;
  @Column() company!: string;
  @Column({ type: 'nvarchar', length: 255, nullable: true }) contact!: string | null;
  @Column() kind!: string;
  /** For internal people (kind Staff): Executive | Staff | Super | Foreman | Labor. Empty = worked out from their role. */
  @Column({ nullable: true }) internalLevel!: string;
  @Column() tier!: string;
  @Column() phone!: string;
  @Column() email!: string;
  @Column('simple-json') projects!: string[];
  /** The projects they're on, by id (Nov 13): the record once set; `projects` keeps the names in step. Null = not moved yet (names are matched). */
  @Column({ type: 'simple-json', nullable: true }) projectIds!: number[] | null;
  /** Which phases they work on, per project (Oct 26 review notes): { "HOM Cafe": ["design", "construction"] }. */
  @Column({ type: 'simple-json', nullable: true }) projectPhases!: Record<string, string[]> | null;
  @Column('int') openTasks!: number;
  /** Set for staff and contractor workers: the Manpower employee this entry is (one record, two views). */
  @Column({ nullable: true }) employeeId!: string;
  /** Set for a subcontracting company: the Manpower contractor this entry is (one record, two views). */
  @Column({ nullable: true }) contractorId!: string;
  /** Their sign-in to the platform (users.id), given from this record. */
  @Column({ nullable: true }) userId!: string;
  @Column() since!: string;
  @Column({ type: 'simple-json', nullable: true }) comply!: unknown;
  @Column() last!: string;
  /** Active / Review / Expired. Review comes on its own after 12 months with no activity; Expired is set by hand. */
  @Column({ nullable: true }) contactStatus!: string;
  @Column({ nullable: true }) contactStatusAt!: string;
  @Column({ nullable: true }) contactStatusReason!: string;
  /** Last time anything touched this contact: an edit, a task, a file sent to them. */
  @Column({ nullable: true }) lastActivityAt!: string;
  /** Other People records that are the same person (confirmed when the duplicate warning came up). Shown read-only under Reference. */
  @Column({ type: 'simple-json', nullable: true }) sameAsIds!: number[] | null;
  /** Connections: companies they used to work at (the record there, when it's in People). */
  /** The point of contact for their company (one per company). */
  @Column({ type: 'bit', nullable: true }) pointOfContact!: boolean | null;
  @Column({ type: 'simple-json', nullable: true }) formerCompanies!: { company: string; personId?: number | null; role?: string | null; until?: string | null }[] | null;

  // --- Profile ---
  // `name` stays the display name; these are the parts it is composed from.
  @Column({ nullable: true }) firstName!: string;
  @Column({ nullable: true }) lastName!: string;
  @Column({ nullable: true }) goByName!: string;
  @Column({ nullable: true }) pronouns!: string;
  @Column({ nullable: true }) gender!: string;          // Male | Female | Unknown
  // Which directories this person belongs to. Someone on staff who also runs a
  // consultancy is both, so this is a list rather than the single `kind`.
  @Column({ type: 'simple-json', nullable: true }) categories!: string[];
  // { project, billing, home, business, businessMailing }, each with its parts
  // and a notApplicable flag.
  @Column({ type: 'simple-json', nullable: true }) addresses!: Record<string, unknown>;
  // Websites, social, business phone and email.
  @Column({ type: 'simple-json', nullable: true }) contactInfo!: Record<string, unknown>;
  // Every licence held, of any discipline and any state — people hold several.
  @Column({ type: 'simple-json', nullable: true }) licenses!: unknown[];
  @Column({ type: 'simple-json', nullable: true }) insurance!: Record<string, unknown>;
  // A designer who may take residential work but not commercial.
  @Column({ type: 'bit', nullable: true }) notLicensedDesigner!: boolean | null;
}

/**
 * A call, email, meeting or note with a contact (Oct 27 backlog, Contacts:
 * Activity). Logged by hand; keeps the contact's "last known interaction" honest.
 */
@Entity('contact_interactions')
@Index('IX_contact_interactions_person', ['personId'])
export class ContactInteractionEntity {
  @PrimaryColumn({ type: 'nvarchar', length: 64 }) id!: string;
  @Column('int') personId!: number;
  /** call | email | meeting | site_visit | note */
  @Column({ type: 'nvarchar', length: 20 }) kind!: string;
  /** The day it happened (YYYY-MM-DD). */
  @Column({ type: 'nvarchar', length: 10 }) at!: string;
  @Column({ type: 'nvarchar', length: 2000, nullable: true }) note!: string | null;
  @Column({ type: 'nvarchar', length: 64, nullable: true }) byId!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) byName!: string | null;
  @Column({ type: 'nvarchar', length: 40 }) createdAt!: string;
}

/**
 * A text sent to a client from a lead, contact or project (Oct 27 backlog item
 * 11), sent or failed -- the record's "Texts" list and an audit of what went out.
 */
/** A phone number's text choices (Nov 13): STOP replies and the preferences page. */
@Entity('sms_preferences')
export class SmsPreferenceEntity {
  /** E.164, e.g. +14155550100. */
  @PrimaryColumn({ type: 'nvarchar', length: 20 }) phone!: string;
  /** Stopped everything (STOP, or "no texts" on the page). */
  @Column({ type: 'bit', default: false }) stopAll!: boolean;
  /** Kinds turned off: updates | announcements. */
  @Column({ type: 'simple-json', nullable: true }) off!: string[] | null;
  @Column({ type: 'nvarchar', length: 40 }) updatedAt!: string;
  /** stop-reply | start-reply | page | admin */
  @Column({ type: 'nvarchar', length: 20 }) source!: string;
}

/** A mass text (Nov 13): one message sent to each person on their own. */
@Entity('sms_batches')
export class SmsBatchEntity {
  @PrimaryColumn({ type: 'nvarchar', length: 64 }) id!: string;
  @Column({ type: 'nvarchar', length: 40 }) at!: string;
  @Column({ type: 'nvarchar', length: 2000 }) body!: string;
  @Column({ type: 'nvarchar', length: 64, nullable: true }) byId!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) byName!: string | null;
  /** queued | sending | done | stopped */
  @Column({ type: 'nvarchar', length: 12 }) status!: string;
  /** Each recipient: who, their number, and what happened. */
  @Column({ type: 'simple-json' }) recipients!: { type: 'person' | 'lead'; id: string; name: string; phone: string; status: 'waiting' | 'sent' | 'failed' | 'skipped'; note?: string }[];
}

/**
 * Nov 20 ("monitor API usage"): what Origami used of each paid service, per
 * month -- texts (segments) and AI (tokens). OpenAI and Quo don't share the
 * credit left through their APIs, so Origami counts its own use.
 */
@Entity('api_usage')
export class ApiUsageEntity {
  /** `${service}|${month}` */
  @PrimaryColumn({ type: 'nvarchar', length: 40 }) id!: string;
  /** quo | twilio | openai */
  @Column({ type: 'nvarchar', length: 20 }) service!: string;
  /** yyyy-mm */
  @Column({ type: 'nvarchar', length: 7 }) month!: string;
  @Column({ type: 'int', default: 0 }) units!: number;
  @Column({ type: 'int', default: 0 }) calls!: number;
  @Column({ type: 'int', default: 0 }) failures!: number;
  @Column({ type: 'nvarchar', length: 500, nullable: true }) lastError!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) updatedAt!: string | null;
}

@Entity('sms_messages')
@Index('IX_sms_messages_entity', ['entityType', 'entityId'])
export class SmsMessageEntity {
  @PrimaryColumn({ type: 'nvarchar', length: 64 }) id!: string;
  @Column({ type: 'nvarchar', length: 40 }) at!: string;
  @Column({ type: 'nvarchar', length: 32 }) to!: string;
  @Column({ type: 'nvarchar', length: 2000 }) body!: string;
  /** twilio | quo */
  @Column({ type: 'nvarchar', length: 10 }) provider!: string;
  /** sent | failed */
  @Column({ type: 'nvarchar', length: 10 }) status!: string;
  @Column({ type: 'nvarchar', length: 500, nullable: true }) error!: string | null;
  @Column({ type: 'nvarchar', length: 100, nullable: true }) providerId!: string | null;
  /** lead | person | project */
  @Column({ type: 'nvarchar', length: 20, nullable: true }) entityType!: string | null;
  @Column({ type: 'nvarchar', length: 64, nullable: true }) entityId!: string | null;
  @Column({ type: 'nvarchar', length: 100, nullable: true }) templateKey!: string | null;
  @Column({ type: 'nvarchar', length: 64, nullable: true }) byId!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) byName!: string | null;
}

/**
 * A link in an email we track (Oct 27 backlog item 12): /api/d/:token counts
 * the open and forwards to the real target -- a change order's PDF, a shared
 * file. Scanner hits are counted apart, so "Opened" means a person.
 */
@Entity('tracked_links')
@Index('IX_tracked_links_ref', ['kind', 'refId'])
export class TrackedLinkEntity {
  @PrimaryColumn({ type: 'nvarchar', length: 64 }) token!: string;
  /** co | share */
  @Column({ type: 'nvarchar', length: 20 }) kind!: string;
  @Column({ type: 'nvarchar', length: 64 }) refId!: string;
  @Column({ type: 'int', nullable: true }) projectId!: number | null;
  @Column({ type: 'nvarchar', length: 300, nullable: true }) recipient!: string | null;
  @Column({ type: 'nvarchar', length: 2000 }) target!: string;
  @Column({ type: 'nvarchar', length: 300, nullable: true }) label!: string | null;
  @Column({ type: 'nvarchar', length: 40 }) createdAt!: string;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) firstOpenedAt!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) lastOpenedAt!: string | null;
  @Column({ type: 'int', nullable: true }) opens!: number | null;
  @Column({ type: 'int', nullable: true }) scannerHits!: number | null;
  @Column({ type: 'nvarchar', length: 300, nullable: true }) lastUserAgent!: string | null;
}

@Entity('tasks')
@Index('IX_tasks_assignedToId', ['assignedToId'])
@Index('IX_tasks_project', ['project'])
@Index('IX_tasks_meetingId', ['meetingId'])
export class TaskEntity {
  @PrimaryColumn() id!: string;
  /** Nov 27: repeats like a calendar invite -- one entry, its due date moving on each time it's done. */
  @Column({ type: 'simple-json', nullable: true }) repeat!: import('./task-repeat').RepeatRule | null;
  /** Nov 19 (Edward): a FOR RECORD entry the client approved and signed -- "codified" -- and in which bundle (AP-001). */
  @Column({ type: 'nvarchar', length: 40, nullable: true }) codifiedIn!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) codifiedAt!: string | null;
  /** Who entered it (users.id); '' when no one was recorded. */
  @Column({ nullable: true }) createdById!: string;
  /** How many comments it has, so lists can show the count without loading them. */
  @Column({ type: 'int', nullable: true }) commentCount!: number | null;
  /** Closed with "Close task": complete and archived at once. */
  @Column({ nullable: true }) closedAt!: string;
  /** Assignment / collaborator / done emails waiting for Save (see notifications/pending-notices.ts). */
  @Column({ type: 'simple-json', nullable: true }) pendingNotices!: PendingNotice[] | null;
  /** Why it's on hold (status On hold). */
  @Column({ type: 'nvarchar', length: 'MAX', nullable: true }) holdReason!: string;
  /** The lead it's for, when the work comes before a signed contract (the lead's / deal's id), and its name. */
  @Column({ nullable: true }) leadId!: string;
  @Column({ nullable: true }) leadName!: string;
  /** Serial number, per kind, project and year: T-2026-0142, FR-2026-0031, MTG-2026-0012. */
  @Column({ nullable: true }) serial!: string;
  /** Where it came from when it was converted or duplicated from another special action. */
  @Column({ nullable: true }) sourceType!: string;
  @Column({ nullable: true }) sourceId!: string;
  @Column({ nullable: true }) sourceLabel!: string;
  /** What was made from it (converted to / duplicated as). */
  @Column({ type: 'simple-json', nullable: true }) derivedRefs!: DerivedRef[] | null;
  @Column() tab!: string; // internal | owner | subcontractor
  @Column() meetingType!: string;
  @Column() meetingDate!: string;
  @Column({ nullable: true }) assignedTo!: string;
  @Column() status!: string;
  @Column({ nullable: true }) originator!: string;
  /** Emergency / Urgent / High / Medium / Low / Very Low, or empty for none -- the same scale as every special action. */
  @Column({ nullable: true }) priority!: string;
  @Column() topicType!: string;
  /** The task's name. Older tasks have none: their first description line serves as the name. */
  @Column({ nullable: true }) subject!: string;
  @Column(TEXT) description!: string;
  /** What was done -- required when it's marked complete. */
  @Column({ type: 'nvarchar', length: 'MAX', nullable: true }) completionNote!: string;
  /** Set the first time it goes In Progress (or by hand). */
  @Column({ nullable: true }) startDate!: string;
  @Column({ nullable: true }) dueDate!: string;
  // HH:mm, set when a task is created from a specific slot on My Calendar --
  // absent means "sometime that day", same as before this existed.
  @Column({ nullable: true }) dueTime!: string;
  @Column({ nullable: true }) dateClosed!: string;
  @Column('int') daysOpen!: number;
  @Column({ type: 'nvarchar', length: 'MAX', nullable: true }) resolution!: string;
  @Column({ nullable: true }) linkedFile!: string; // legacy free-text link; superseded by `attachments`
  @Column() project!: string;
  // --- Added with task attachments / real assignment ---
  @Column({ nullable: true }) assignedToId!: string;   // users.id — `assignedTo` stays as the display name
  /** People following the task without owning it ("Collaborative"): [{ id, name }]. */
  @Column({ type: 'simple-json', nullable: true }) collaborators!: { id: string; name: string }[];
  @Column({ type: 'simple-json', nullable: true }) attachments!: TaskAttachment[];
  @Column({ type: 'simple-json', nullable: true }) comments!: TaskComment[];
  @Column({ type: 'simple-json', nullable: true }) activity!: ActivityEvent[];
  @Column({ type: 'simple-json', nullable: true }) checklist!: ChecklistItem[];
  /** Its CSI code (Nov 3 sync). */
  @Column({ type: 'nvarchar', length: 40, nullable: true }) csiCodeId!: string | null;
  @Column({ type: 'simple-json', nullable: true }) labels!: string[];
  /** Access tags (internal, client, external, financial, crm, design, construction); see task.types cleanTags. */
  @Column({ type: 'simple-json', nullable: true }) tags!: string[] | null;
  /** Confirmed by whoever raised it; archived 7 days later. */
  @Column({ nullable: true }) confirmedAt!: string;
  @Column({ nullable: true }) archivedAt!: string;
  @Column({ nullable: true }) updatedAt!: string;
  /** The meeting this was raised in (MeetingEntity.id), when it came from one. */
  @Column({ nullable: true }) meetingId!: string;
  /**
   * FOR RECORD links (observations, FYIs and decisions): the Request Log tasks
   * this entry drove or is attached to -- kept on both entries -- and the change
   * orders (ChangeOrderEntity.id) it drove or backs up.
   */
  @Column({ type: 'simple-json', nullable: true }) linkedTaskIds!: string[] | null;
  @Column({ type: 'simple-json', nullable: true }) changeOrderIds!: string[] | null;
}

/**
 * A meeting -- internal, client, consultant, subcontractor or on site -- and what
 * came out of it. Tasks, FYIs and observations raised in it are Request Log
 * entries carrying its id (TaskEntity.meetingId); RFIs raised from it are listed
 * in rfiIds.
 */
@Entity('meetings')
export class MeetingEntity {
  @PrimaryColumn() id!: string;
  /** Serial number, per kind, project and year: T-2026-0142, FR-2026-0031, MTG-2026-0012. */
  @Column({ nullable: true }) serial!: string;
  /** Where it came from when it was converted or duplicated from another special action. */
  @Column({ nullable: true }) sourceType!: string;
  @Column({ nullable: true }) sourceId!: string;
  @Column({ nullable: true }) sourceLabel!: string;
  /** What was made from it (converted to / duplicated as). */
  @Column({ type: 'simple-json', nullable: true }) derivedRefs!: DerivedRef[] | null;
  /** History: created, converted / duplicated, links. */
  @Column({ type: 'simple-json', nullable: true }) activity!: ActivityEvent[] | null;
  @Column() title!: string;
  @Column({ default: 'Internal' }) type!: string; // Internal | Client | Consultant | Subcontractor | Site | Outside
  /** Outside meetings (someone else's invite -- the city on Teams, a consultant's Zoom): who set it up, their company, the platform, and the invite as pasted. */
  @Column({ type: 'nvarchar', length: 200, nullable: true }) organizer!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) organizerOrg!: string | null;
  @Column({ type: 'nvarchar', length: 30, nullable: true }) platform!: string | null;
  @Column({ ...TEXT, nullable: true }) invite!: string | null;
  @Column({ type: 'int', nullable: true }) projectId!: number | null;
  /** The project's name, as the Request Log stores it on each entry. */
  @Column({ nullable: true }) project!: string;
  @Column() date!: string; // yyyy-mm-dd
  @Column({ nullable: true }) time!: string; // HH:mm
  @Column({ nullable: true }) location!: string;
  @Column({ type: 'simple-json', nullable: true }) attendees!: { id?: string; name: string; email?: string }[] | null;
  @Column({ ...TEXT, nullable: true }) agenda!: string;
  @Column({ ...TEXT, nullable: true }) minutes!: string;
  /** scheduled | occurred | cancelled | rescheduled | reviewed | complete (older rows: held = occurred). See meetings/meeting-status.ts. */
  @Column({ default: 'scheduled' }) status!: string;
  /** virtual | call | text | in_person -- how it is held; `location` keeps the address or link. */
  @Column({ nullable: true }) locationType!: string;
  @Column({ type: 'simple-json', nullable: true }) rfiIds!: string[] | null;
  /** Change orders drafted from the meeting (ChangeOrderEntity.id). */
  @Column({ type: 'simple-json', nullable: true }) changeOrderIds!: string[] | null;
  /** The recording, and the transcript as a link and/or pasted text. */
  @Column({ type: 'nvarchar', length: 1000, nullable: true }) recordingUrl!: string;
  @Column({ type: 'nvarchar', length: 1000, nullable: true }) transcriptUrl!: string;
  @Column({ ...TEXT, nullable: true }) transcript!: string;
  /** Who went through the notes / transcript and pulled out the special actions, and when. */
  /** Notes pulled from Google (Nov 3 sync): the "Notes by Gemini" Doc, and when it was read. */
  @Column({ type: 'nvarchar', length: 120, nullable: true }) notesDocId!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) notesImportedAt!: string | null;
  /** Its Google Calendar event, when put on a calendar from Origami. */
  @Column({ type: 'nvarchar', length: 200, nullable: true }) calendarEventId!: string | null;
  /** Nov 19: archived (test meetings, empty records) -- hidden from Meetings, can be brought back. */
  @Column({ type: 'nvarchar', length: 40, nullable: true }) archivedAt!: string | null;
  @Column({ type: 'nvarchar', length: 120, nullable: true }) archivedBy!: string | null;
  /** Nov 20: who sorts this meeting's items -- the organiser by default; anyone with Meetings rights can take it over (organiser away). */
  @Column({ type: 'nvarchar', length: 64, nullable: true }) sortedById!: string | null;
  @Column({ type: 'nvarchar', length: 120, nullable: true }) sortedBy!: string | null;
  @Column({ nullable: true }) reviewedBy!: string;
  @Column({ nullable: true }) reviewedAt!: string;
  @Column({ nullable: true }) createdBy!: string;
  /** Who created it (Nov 10): they always see it, project or not. */
  @Column({ type: 'nvarchar', length: 64, nullable: true }) createdById!: string | null;
  @Column() createdAt!: string;
  @Column({ nullable: true }) updatedAt!: string;
}

@Entity('deals')
export class DealEntity {
  @PrimaryColumn() id!: string;
  // name/client/phone/email used to live here too, independently of the
  // matching LeadEntity row -- the two copies drifted out of sync whenever
  // one was updated without the other (the "Kellen Davies"/"Qamaria Coffee"/
  // "Neon Project" bug). The lead is now the sole source of truth for these
  // fields; PipelineService overlays them from the lead at read time.
  @Column() value!: string;
  @Column() stage!: string;
  @Column('int') stageIdx!: number;
  @Column() assignedRole!: string;
  @Column() assignee!: string;
  @Column() assigneeInit!: string;
  @Column('int') daysInStage!: number;
  @Column() nextAction!: string;
  @Column() nextDue!: string;
  @Column() source!: string;
  @Column() status!: string;
  @Column('simple-json') timeline!: unknown[];
  @Column(TEXT) notes!: string;
  // Set when the deal is parked on a hold stage: the date to pick it back up.
  // When the deal entered its current stage — the clock the response-time
  // target is measured from.
  @Column({ nullable: true }) stageEnteredAt!: string;
  @Column({ nullable: true }) holdUntil!: string;
  // Off the board without being destroyed. Only terminal stages are archivable.
  @Column({ type: 'bit', nullable: true }) archived!: boolean | null;
  @Column({ nullable: true }) archivedAt!: string;
  // Set once the lead becomes a project, so the card can leave the board.
  @Column({ type: 'int', nullable: true }) convertedProjectId!: number | null;
  // Internal team on this pursuit: { projectManager, superintendent, ... }
  @Column({ type: 'simple-json', nullable: true }) roles!: Record<string, string>;
  // Chases made on this lead: how, to whom, what came of it.
  @Column({ type: 'simple-json', nullable: true }) followUps!: unknown[];
  // Stage notes. Held here rather than only in the browser, which is where
  // they used to live -- and where they were lost on every reload.
  @Column({ type: 'simple-json', nullable: true }) stageNotes!: unknown[];
  // Set when a deal is closed as rejected -- which of the three outcomes, and
  // (for a referral) who the lead was handed off to. Nullable: only set once a
  // deal is actually rejected, and this table already has rows.
  @Column({ nullable: true }) rejectionType!: string; // 'internal' | 'client' | 'referred'
  @Column({ nullable: true }) rejectionReason!: string;
  /** Why a lost lead was lost (Oct 27 sync): one of LOSS_REASONS in pipeline/dead-leads.ts; the note is in rejectionReason. */
  @Column({ nullable: true }) lossReason!: string;
  /** Why it died, in full (Oct 26 review notes): Cold / Lost / Cancelled / Pass, the reasons, notes (pipeline/dead-leads.ts DeadReason). */
  @Column({ type: 'simple-json', nullable: true }) deadReason!: import('../pipeline/dead-leads').DeadReason | null;
  /** On hold: who picks it back up when the date comes (Oct 26 review notes), and the reminder task made for them. */
  @Column({ nullable: true }) followUpById!: string;
  @Column({ nullable: true }) followUpByName!: string;
  @Column({ nullable: true }) followUpTaskId!: string;
  /** Referred out: who keeps an eye on it and adds updates (the "Monitor"). */
  @Column({ nullable: true }) monitorId!: string;
  @Column({ nullable: true }) monitorName!: string;
  @Column({ nullable: true }) referredToName!: string;
  @Column({ nullable: true }) referredToCompany!: string;
  @Column({ nullable: true }) referredToContact!: string;
}

/**
 * The proposal/contract sent to a lead for e-signature -- one per deal.
 *
 * Signing it is the "formal contract signature" the rest of the CRM treats
 * as the moment a lead becomes a real job: the signing endpoint is what
 * triggers PipelineService.convertToProject. signedAt/signerIp/signerUserAgent
 * are always the server's own record of the request, never anything the
 * signer's browser claims.
 */
@Entity('proposals')
export class ProposalEntity {
  @PrimaryColumn() dealId!: string;
  @Column({ nullable: true }) subject!: string;
  @Column('nvarchar', { length: 'MAX', nullable: true }) html!: string;
  @Column({ nullable: true }) amount!: string;
  @Column({ nullable: true }) updatedAt!: string;
  @Column({ nullable: true }) updatedBy!: string;
  @Column({ nullable: true }) sentAt!: string;
  @Column({ nullable: true }) sentTo!: string;
  @Column({ nullable: true }) signedAt!: string;
  @Column({ nullable: true }) signedByName!: string;
  @Column({ nullable: true }) signedByEmail!: string;
  @Column('nvarchar', { length: 'MAX', nullable: true }) signatureImage!: string;
  @Column({ nullable: true }) signerIp!: string;
  @Column({ nullable: true }) signerUserAgent!: string;
  // Confirms the signer scrolled through and reviewed the whole document,
  // not just the signature block -- the checkbox alternative to a client
  // initialing every physical page (which a paginated PDF can't reliably ask
  // for, since exact page breaks aren't known until Google renders it).
  @Column({ type: 'bit', nullable: true }) reviewedAllPages!: boolean | null;
  // Set when sending, for an agreement that needs a second signatory (e.g. a
  // husband and wife) -- both signature fields below must be filled before
  // the agreement counts as signed.
  @Column({ type: 'bit', nullable: true }) requiresSecondSignatory!: boolean | null;
  @Column({ nullable: true }) signedAt2!: string;
  @Column({ nullable: true }) signedByName2!: string;
  @Column({ nullable: true }) signedByEmail2!: string;
  @Column('nvarchar', { length: 'MAX', nullable: true }) signatureImage2!: string;
  @Column({ nullable: true }) signerIp2!: string;
  @Column({ nullable: true }) signerUserAgent2!: string;
  /** When the client opened their signing page (Oct 27 backlog item 12): first, latest, and how many times. */
  @Column({ nullable: true }) firstViewedAt!: string;
  @Column({ nullable: true }) lastViewedAt!: string;
  @Column({ type: 'int', nullable: true }) viewCount!: number | null;
}

/**
 * A contract signed inside ODIN (Oct 27 backlog): GC, owner, sub, consultant,
 * and change orders with the owner or a sub. Each party signs from their own
 * link (initials on every marked section, then a signature); Origami signs
 * last, in the app. The signed PDF goes to the project's File Room.
 */
@Entity('contracts')
@Index('IX_contracts_project', ['projectId'])
export class ContractEntity {
  @PrimaryColumn({ type: 'nvarchar', length: 64 }) id!: string;
  /** CT-2026-0001 */
  @Column({ type: 'nvarchar', length: 30 }) number!: string;
  @Column({ type: 'int', nullable: true }) projectId!: number | null;
  /** gc | owner | sub | consultant | co_owner | co_sub */
  @Column({ type: 'nvarchar', length: 20 }) type!: string;
  @Column({ type: 'nvarchar', length: 300 }) title!: string;
  @Column({ type: 'nvarchar', length: 'MAX' }) html!: string;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) amount!: string | null;
  /** draft | sent | countersign | signed | void */
  @Column({ type: 'nvarchar', length: 20 }) status!: string;
  @Column({ type: 'simple-json' }) parties!: { key: string; role: string; label: string; name: string; email: string; personId?: number | null; internal?: boolean; sentAt?: string | null; viewedAt?: string | null; lastViewedAt?: string | null; views?: number | null; signedAt?: string | null; signedName?: string | null; initials?: string | null; signatureImage?: string | null; ip?: string | null; userAgent?: string | null }[];
  @Column({ type: 'simple-json', nullable: true }) attachments!: { fileId: string; name: string; kind: string }[] | null;
  /** The draw schedule (Nov 13, California rules): down payment, mobilization, progress milestones; placed by {{draw_schedule}}. */
  @Column({ type: 'simple-json', nullable: true }) drawSchedule!: { label: string; kind: 'down' | 'mobilization' | 'progress' | 'final'; mode: 'pct' | 'amt'; value: number; milestone?: string }[] | null;
  @Column({ type: 'nvarchar', length: 64, nullable: true }) templateId!: string | null;
  @Column({ type: 'nvarchar', length: 64, nullable: true }) changeOrderId!: string | null;
  @Column({ type: 'nvarchar', length: 64, nullable: true }) commitmentId!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) sentAt!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) signedAt!: string | null;
  /** The signed PDF in the project's File Room. */
  @Column({ type: 'nvarchar', length: 64, nullable: true }) signedFileId!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) voidedAt!: string | null;
  @Column({ type: 'nvarchar', length: 500, nullable: true }) voidReason!: string | null;
  @Column({ type: 'nvarchar', length: 64, nullable: true }) createdById!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) createdByName!: string | null;
  @Column({ type: 'nvarchar', length: 40 }) createdAt!: string;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) updatedAt!: string | null;
}

/** Settings -> Contract templates: the starting wording for each contract type, with {{merge}} fields and {{initials}} boxes. */
@Entity('contract_templates')
export class ContractTemplateEntity {
  @PrimaryColumn({ type: 'nvarchar', length: 64 }) id!: string;
  @Column({ type: 'nvarchar', length: 20 }) type!: string;
  @Column({ type: 'nvarchar', length: 200 }) name!: string;
  @Column({ type: 'nvarchar', length: 'MAX' }) html!: string;
  @Column({ type: 'bit', nullable: true }) isDefault!: boolean | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) updatedAt!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) updatedBy!: string | null;
}

@Entity('invoices')
export class InvoiceEntity {
  @PrimaryGeneratedColumn() pk!: number;
  @Column() invId!: string;
  @Column() kind!: string; // internal | client | consultant
  @Column() project!: string;
  @Column() month!: string;
  @Column() issued!: string;
  @Column('int') amount!: number;
  @Column('int') paid!: number;
}

@Entity('finance')
export class FinanceEntity {
  @PrimaryColumn() name!: string;
  @Column() exec!: string;
  @Column() contract!: string;
  @Column() labor!: string;
  @Column() phase!: string;
  @Column('int') base!: number;
  @Column('int') co!: number;
  @Column('int') reimb!: number;
  @Column('int') baseUsed!: number;
  @Column('int') coUsed!: number;
  @Column('int') reimbUsed!: number;
  @Column('int') timePct!: number;
}

/**
 * One save of a lead's details, as the fields it changed (Oct 26 review notes:
 * Full Details shows what changed, in orange, and each section's earlier versions).
 */
@Entity('lead_versions')
@Index('IX_lead_versions_lead', ['leadId'])
export class LeadVersionEntity {
  @PrimaryGeneratedColumn() id!: number;
  @Column() leadId!: string;
  @Column() at!: string;
  @Column({ nullable: true }) by!: string;
  /** field -> { from, to } for each field this save changed. */
  @Column({ type: 'simple-json' }) changes!: Record<string, { from: unknown; to: unknown }>;
}

@Entity('leads')
export class LeadEntity {
  @PrimaryColumn() id!: string;
  // The primary contact's name. `leadName` stays the composed display name so
  // everything downstream (deals, projects, letters) keeps working; the parts
  // are what the intake form actually collects.
  @Column() leadName!: string;
  // The business/entity this lead represents, distinct from the contact
  // person's name above. Optional -- blank falls back to leadName wherever
  // DealEntity.client is set, same as before this field existed.
  @Column({ nullable: true }) businessName!: string;
  @Column({ nullable: true }) firstName!: string;
  @Column({ nullable: true }) lastName!: string;
  @Column({ nullable: true }) goByName!: string;   // what they prefer to be called
  @Column({ nullable: true }) pronouns!: string;
  @Column({ nullable: true }) namePronunciation!: string;
  @Column() phone!: string;
  @Column({ nullable: true }) email!: string;
  @Column({ nullable: true }) primaryPointOfContact!: string;
  @Column({ nullable: true }) secondPointOfContact!: string;
  @Column({ nullable: true }) nameOfSecondContact!: string;
  @Column({ nullable: true }) phoneOfSecondContact!: string;
  @Column({ nullable: true }) emailOfSecondContact!: string;
  @Column({ nullable: true }) relationshipOfSecondContact!: string;
  // Each contact chooses how they want to be reached, so the second contact
  // has its own preference rather than inheriting the primary one.
  @Column({ nullable: true }) preferredContactMethodOfSecondContact!: string;
  @Column({ nullable: true }) pronounsOfSecondContact!: string;
  // The fixed "second contact" fields above are legacy -- kept so old leads
  // still read correctly, but no longer edited. Replaced by this repeatable
  // list: same columns as the primary contact, as many as the lead needs.
  @Column({ type: 'simple-json', nullable: true }) additionalContacts!: unknown[];
  // Roles the primary contact holds beyond just being the primary contact --
  // e.g. also the Owner, also the Approver -- picked at intake, same codes as
  // the Contacts tab's Roles picker.
  @Column({ type: 'simple-json', nullable: true }) primaryContactRoles!: string[];
  // Every intake section carries its own free-text notes and ad-hoc
  // label/value fields, keyed by the section's stable key (see LEAD_SECTIONS
  // on the frontend) rather than its numbered title.
  @Column({ type: 'simple-json', nullable: true }) sectionNotes!: Record<string, string>;
  @Column({ type: 'simple-json', nullable: true }) sectionCustomFields!: Record<string, unknown[]>;
  // Everyone involved in the project, each holding one or more roles
  // (PC, SC, OR, OC, ON, SH, FY, CA, C2, AD). A lead outgrows the single
  // primary/second contact pair as soon as owners and consultants appear.
  @Column({ type: 'simple-json', nullable: true }) contacts!: unknown[];
  /**
   * Who the client is, for rapport -- kept apart from project notes: a few
   * facts ({ business, family, from, interests, ... }) and dated notes
   * ([{ id, text, at, by }]). Raw notes stay as written; any AI summary is an
   * overlay on top, never a replacement.
   */
  @Column({ type: 'simple-json', nullable: true }) clientBackground!: { facts?: Record<string, string>; notes?: { id: string; text: string; at: string; by?: string }[] };
  @Column({ nullable: true }) decisionMakers!: string;
  @Column({ nullable: true }) preferredContactMethod!: string;
  // How they want to be reached, per method: Primary | Secondary | No.
  // preferredContactMethod stays the single headline answer derived from it.
  @Column({ type: 'simple-json', nullable: true }) preferredContactMatrix!: Record<string, string>;
  @Column({ nullable: true }) leadSource!: string;
  @Column({ nullable: true }) leadSourceReferrerName!: string;  // who made the referral
  @Column({ nullable: true }) leadSourceReferrerPhone!: string; // and how to reach them
  @Column({ nullable: true }) leadSourceEventDetail!: string;   // which event, or where the networking happened
  @Column({ nullable: true }) projectStreetAddress!: string;
  @Column({ nullable: true }) projectStreetName!: string;
  @Column({ nullable: true }) projectAddress2!: string;   // unit, suite, floor
  @Column({ nullable: true }) occupancyStatus!: string;   // owner, tenant, and so on
  @Column({ nullable: true }) projectCity!: string;
  @Column({ nullable: true }) projectZipCode!: string;
  @Column({ nullable: true }) countyLocation!: string;
  @Column({ nullable: true }) hasHOA!: string;   // 'Yes' | 'No'
  // A mailing address distinct from the project site -- the correspondence
  // address for the legal entity, not the work address. Keyed by kind
  // ('businessMailing', 'billing' for an optional third address), same shape
  // as PersonEntity.addresses below, reusing frontend's Address/ADDRESS_KINDS
  // rather than a second address type. The flat project-site fields above are
  // deliberately left alone -- this only covers the *new* mailing address.
  @Column({ type: 'simple-json', nullable: true }) addresses!: Record<string, unknown>;
  @Column({ nullable: true }) propertyType!: string;
  @Column({ nullable: true }) potentialProjectType!: string;
  @Column({ nullable: true }) contractType!: string;  // DO | BO | DB | PDB
  // Free text for any field answered 'Other', keyed by that field's name —
  // a column per dropdown would be six columns that are almost always null.
  @Column({ type: 'simple-json', nullable: true }) otherDetails!: Record<string, string>;
  @Column({ type: 'simple-json', nullable: true }) homeworkCompleted!: string[];
  @Column({ ...TEXT, nullable: true }) projectVision!: string;
  @Column({ nullable: true }) reasonForProject!: string;
  @Column({ nullable: true }) budgetPosition!: string;
  @Column({ nullable: true }) fundingStatus!: string;
  @Column({ nullable: true }) desiredStart!: string;
  @Column({ nullable: true }) expectedDuration!: string;
  /** Dec 3 (Edward): design and construction are timed separately; expectedDuration stays for older leads. */
  @Column({ nullable: true }) designDuration!: string;
  @Column({ nullable: true }) constructionDuration!: string;
  @Column({ nullable: true }) expectedLengthOfOwnership!: string;
  @Column({ nullable: true }) clientPersonality!: string;
  @Column({ nullable: true }) virtualMeetingAt!: string;
  @Column({ nullable: true }) siteVisitAt!: string;
  /** Dec 3: the meeting time an automatic 1-hour reminder text went out for (moving the meeting sends a new one). */
  @Column({ nullable: true }) virtualMeetingTextFor!: string;
  @Column({ nullable: true }) siteVisitTextFor!: string;
  // The virtual meeting's kind -- 'video' (the existing Google Meet flow) or
  // 'phone' (no video, no location, just a call and an agenda). Site visits
  // are always in person, so they don't need this.
  @Column({ nullable: true }) meetingType!: string;
  @Column({ ...TEXT, nullable: true }) meetingAgenda!: string;
  // The real Calendar event id once one is created -- lets a re-save update
  // the same event instead of leaving duplicates on the calendar.
  @Column({ nullable: true }) meetingEventId!: string;
  /** Nov 28 deck: the client asked for another time from their invite link (cleared when staff act on it). */
  @Column({ type: 'simple-json', nullable: true }) rescheduleRequest!: { kind: 'meeting' | 'site'; times: string[]; note: string; at: string } | null;
  /** The site visit's Google Calendar event, so a reschedule updates it instead of sending a second invite. */
  @Column({ nullable: true }) siteVisitEventId!: string;
  @Column({ type: 'int', nullable: true }) fitScore!: number;
  @Column({ type: 'simple-json', nullable: true }) fitSelections!: Record<string, string>;
  @Column({ ...TEXT, nullable: true }) zoningImages!: string; // JSON string of [{name,dataUrl}] (data URLs)
  @Column({ ...TEXT, nullable: true }) zoningAnalysis!: string; // JSON string of the Zoning Code Analysis field map
  @Column({ nullable: true }) website!: string;
  // Set on every successful write; compared against the client's
  // expectedUpdatedAt to catch a save that started from a stale copy.
  // Nullable so existing rows (written before this existed) don't fail
  // the check -- see LeadsService.update().
  @Column({ nullable: true }) updatedAt!: string;
  @Column() createdAt!: string;
}

@Entity('scoring_criteria')
export class ScoringCriterionEntity {
  @PrimaryColumn() key!: string;
  @Column('int') order!: number;
  @Column() name!: string;
  @Column({ nullable: true }) subCriteria!: string;
  @Column('int') maxPoints!: number;
  @Column('simple-json') options!: { label: string; points: number }[];
}

@Entity('roles')
export class RoleEntity {
  @PrimaryColumn() key!: string;
  @Column() name!: string;
  @Column({ nullable: true }) description!: string;
  @Column() tier!: string; // internal | client | consultant
  @Column('int') order!: number;
  @Column({ default: false }) isSystem!: boolean;
  // moduleKey -> { view, manage }
  @Column('simple-json') permissions!: Record<string, { view: boolean; manage: boolean }>;
}

@Entity('tickets')
export class TicketEntity {
  @PrimaryColumn() id!: string;
  @Column() subject!: string;
  @Column({ nullable: true }) category!: string;
  @Column({ nullable: true }) priority!: string; // Emergency | Urgent | High | Medium | Low | Very Low
  @Column(TEXT) message!: string;
  @Column({ nullable: true }) requesterName!: string;
  @Column({ nullable: true }) requesterEmail!: string;
  @Column() status!: string; // Open | In Progress | Resolved
  @Column() createdAt!: string;
}

@Entity('faqs')
export class FaqEntity {
  @PrimaryColumn() id!: string;
  @Column() question!: string;
  @Column(TEXT) answer!: string;
  @Column({ nullable: true }) category!: string;
  @Column('int') order!: number;
}

/**
 * Nov 17 sync: the company's standard documents -- SOPs, service levels,
 * disaster recovery -- listed under Help & Support -> Policies for the team.
 * Each is a link to the document (usually in Google Drive).
 */
@Entity('help_documents')
export class HelpDocumentEntity {
  @PrimaryColumn() id!: string;
  @Column({ type: 'nvarchar', length: 200 }) title!: string;
  /** sop | sla | disaster | policy | other */
  @Column({ type: 'nvarchar', length: 20, default: 'sop' }) kind!: string;
  @Column({ type: 'nvarchar', length: 1000 }) url!: string;
  @Column({ type: 'nvarchar', length: 1000, nullable: true }) summary!: string | null;
  @Column('int', { default: 0 }) order!: number;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) updatedBy!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) updatedAt!: string | null;
}

/**
 * Nov 17 sync (Edward): several RFIs, decisions, observations and change
 * orders sent to the client together, approved or declined one by one and
 * signed once online; the signed PDF is kept in the project's files.
 */
export interface BundleItem { kind: 'rfi' | 'record' | 'co'; id: string; label: string; summary: string; decision?: 'approved' | 'declined' | null; note?: string | null }
@Entity('client_approval_bundles')
export class ClientApprovalBundleEntity {
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  @Column({ type: 'nvarchar', length: 20 }) number!: string; // AP-001
  @Column({ type: 'nvarchar', length: 200 }) title!: string;
  @Column({ type: 'simple-json' }) items!: BundleItem[];
  /** draft | sent | signed */
  @Column({ type: 'nvarchar', length: 12, default: 'draft' }) status!: string;
  @Column({ type: 'nvarchar', length: 300, nullable: true }) sentTo!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) sentAt!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) sentBy!: string | null;
  @Column({ type: 'nvarchar', length: 2000, nullable: true }) message!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) signedName!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) signedEmail!: string | null;
  @Column({ type: 'nvarchar', length: 'MAX', nullable: true }) signatureImage!: string | null;
  @Column({ type: 'nvarchar', length: 64, nullable: true }) signedIp!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) signedAt!: string | null;
  @Column({ type: 'nvarchar', length: 80, nullable: true }) signedFileId!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) createdBy!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) createdAt!: string | null;
}

@Entity('consultants')
export class ConsultantEntity {
  @PrimaryColumn() id!: string;
  @Column() type!: string;
  @Column() firm!: string;
  @Column({ nullable: true }) address!: string;
  @Column({ nullable: true }) contact!: string;
  @Column({ nullable: true }) phone!: string;
  @Column({ nullable: true }) email!: string;
  @Column({ default: false }) rfpSent!: boolean;
  @Column({ default: false }) bidInterest!: boolean;
  @Column({ nullable: true }) proposalAmount!: string;
  @Column({ default: false }) signedContract!: boolean;
}

@Entity('email_templates')
export class EmailTemplateEntity {
  @PrimaryColumn() id!: string;
  @Column({ nullable: true }) key!: string;       // stable slug, e.g. introduction_letter
  @Column() name!: string;
  @Column({ ...TEXT, nullable: true }) subject!: string;
  @Column(TEXT) body!: string;                     // may contain {{token}} merge fields
  @Column({ nullable: true }) kind!: string;       // email | document
  @Column({ nullable: true }) category!: string;
  @Column({ nullable: true }) updatedAt!: string;
}

@Entity('workflows')
export class WorkflowEntity {
  @PrimaryColumn() id!: string;
  @Column({ type: 'int', nullable: true }) projectId!: number; // null = template / unassigned
  @Column() name!: string;
  @Column({ ...TEXT, nullable: true }) description!: string;
  @Column() status!: string; // Active | Draft | Archived
  @Column({ nullable: true }) owner!: string;
  @Column({ type: 'int', nullable: true }) estimatedDays!: number; // estimated time
  @Column({ nullable: true }) plannedStart!: string; // plan time
  @Column({ nullable: true }) plannedEnd!: string;   // plan time
  @Column({ nullable: true }) completedAt!: string;  // completed time
  @Column() createdAt!: string;
}

@Entity('workflow_items')
export class WorkflowItemEntity {
  @PrimaryColumn() id!: string;
  @Column() workflowId!: string;
  @Column() title!: string;
  @Column() status!: string; // Open | In Progress | Done
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column('int') order!: number;
  @Column({ type: 'int', nullable: true }) estimatedDays!: number; // estimated time
  @Column({ nullable: true }) plannedStart!: string; // plan time
  @Column({ nullable: true }) plannedEnd!: string;   // plan time
  @Column({ nullable: true }) completedAt!: string;  // completed time
  @Column() createdAt!: string;
}

@Entity('project_sections')
@Index('IX_project_sections_project', ['projectId'])
export class ProjectSectionEntity {
  @PrimaryColumn() id!: string;
  // Null = the "General Tasks" board's sections -- work not tied to any
  // client project, rather than only ever living project-scoped.
  @Column({ type: 'int', nullable: true }) projectId!: number | null;
  @Column() name!: string;
  @Column('int') order!: number;
}

@Entity('project_tasks')
@Index('IX_project_tasks_project', ['projectId'])
@Index('IX_project_tasks_section', ['sectionId'])
@Index('IX_project_tasks_parent', ['parentId'])
@Index('IX_project_tasks_assignee', ['assigneeId'])
@Index('IX_project_tasks_meetingId', ['meetingId'])
export class ProjectTaskEntity {
  @PrimaryColumn() id!: string;
  /** Nov 27 (Weekly Sync): the meeting it was raised in -- meeting tasks go on the board. */
  @Column({ type: 'nvarchar', length: 64, nullable: true }) meetingId!: string | null;
  /** How many comments it has, so lists can show the count without loading them. */
  @Column({ type: 'int', nullable: true }) commentCount!: number | null;
  /** Closed with "Close task": complete and archived at once. */
  @Column({ nullable: true }) closedAt!: string;
  /** Assignment / collaborator / done emails waiting for Save (see notifications/pending-notices.ts). */
  @Column({ type: 'simple-json', nullable: true }) pendingNotices!: PendingNotice[] | null;
  /** Why it's on hold (status On hold). */
  @Column({ type: 'nvarchar', length: 'MAX', nullable: true }) holdReason!: string;
  /** The lead it's for, when the work comes before a signed contract (the lead's / deal's id), and its name. */
  @Column({ nullable: true }) leadId!: string;
  @Column({ nullable: true }) leadName!: string;
  /** Serial number, per kind, project and year: T-2026-0142, FR-2026-0031, MTG-2026-0012. */
  @Column({ nullable: true }) serial!: string;
  /** Where it came from when it was converted or duplicated from another special action. */
  @Column({ nullable: true }) sourceType!: string;
  @Column({ nullable: true }) sourceId!: string;
  @Column({ nullable: true }) sourceLabel!: string;
  /** What was made from it (converted to / duplicated as). */
  @Column({ type: 'simple-json', nullable: true }) derivedRefs!: DerivedRef[] | null;
  // Null = a General Tasks board task, not tied to any client project.
  @Column({ type: 'int', nullable: true }) projectId!: number | null;
  @Column({ nullable: true }) sectionId!: string;
  @Column() title!: string;
  @Column({ ...TEXT, nullable: true }) description!: string;
  @Column({ nullable: true }) assignee!: string;
  @Column({ nullable: true }) dueDate!: string;
  @Column({ nullable: true }) priority!: string; // Emergency | Urgent | High | Medium | Low | Very Low
  @Column('int') order!: number;
  @Column({ default: false }) completed!: boolean;
  @Column({ nullable: true }) parentId!: string; // subtask -> parent task id
  /** Nov 17: the epic it belongs to (ProjectEpicEntity id); subtasks follow their parent's. */
  @Column({ type: 'nvarchar', length: 40, nullable: true }) epicId!: string | null;
  @Column({ type: 'simple-json', nullable: true }) attachments!: TaskAttachment[];
  @Column({ type: 'simple-json', nullable: true }) comments!: TaskComment[];
  @Column() createdAt!: string;
  // --- Added with task attachments / real assignment ---
  @Column({ nullable: true }) assigneeId!: string;     // users.id — `assignee` stays as the display name
  /** People following the task without owning it ("Collaborative"): [{ id, name }]. */
  @Column({ type: 'simple-json', nullable: true }) collaborators!: { id: string; name: string }[];
  @Column({ nullable: true }) status!: string;         // Not started (To Do) | Assigned | In progress | On hold | Done (Complete) | Confirmed
  @Column({ type: 'simple-json', nullable: true }) checklist!: ChecklistItem[];
  @Column({ type: 'simple-json', nullable: true }) labels!: string[];
  /** Standard (access) tags: internal, client, external, financial, crm, design, construction (Oct 30 sync). */
  @Column({ type: 'simple-json', nullable: true }) tags!: string[] | null;
  @Column({ type: 'simple-json', nullable: true }) activity!: ActivityEvent[];
  @Column({ nullable: true }) updatedAt!: string;
  // --- Phase Board ---
  @Column({ nullable: true }) phaseId!: string;        // null = ad-hoc task, lives on the kanban
  @Column({ nullable: true }) team!: string;           // Architecture, Permits & Compliance, ...
  @Column({ nullable: true, default: false }) auto!: boolean; // work that should eventually be automated
  @Column({ nullable: true }) autoLabel!: string;
  @Column({ nullable: true }) startDate!: string;      // ISO
  @Column({ nullable: true }) endDate!: string;        // ISO; '' when open-ended
  @Column({ type: 'int', nullable: true }) durationDays!: number;
  @Column({ type: 'simple-json', nullable: true }) dependsOn!: string[]; // task ids
  /** Nov 28 deck: typed links { id, type: FS | SS | FF, lag days }; dependsOn mirrors the ids. */
  @Column({ type: 'simple-json', nullable: true }) deps!: { id: string; type: 'FS' | 'SS' | 'FF'; lag: number }[] | null;
  /** scheduled | unscheduled | progress (milestone) | inspection (milestone); null = an ordinary task. */
  @Column({ type: 'nvarchar', length: 20, nullable: true }) taskType!: string | null;
  /** Actual dates from the internal team (the daily log's come from the logs themselves). */
  @Column({ type: 'nvarchar', length: 10, nullable: true }) actualStart!: string | null;
  @Column({ type: 'nvarchar', length: 10, nullable: true }) actualEnd!: string | null;
  /** Which date was kept when the daily log and the team disagreed: { start?: 'internal|log' pair }. */
  @Column({ type: 'simple-json', nullable: true }) actualPick!: { start?: string; end?: string } | null;
  /** Off the Gantt but still in the list. */
  @Column({ nullable: true, default: false }) deactivated!: boolean;
  /** This task's links before a predecessor was deactivated, to put back when it returns. */
  @Column({ type: 'simple-json', nullable: true }) depsSaved!: { by: string; deps: { id: string; type: 'FS' | 'SS' | 'FF'; lag: number }[] } | null;
  /** Nov 27: repeats like a calendar invite -- one task, its due date moving on each time it's done. */
  @Column({ type: 'simple-json', nullable: true }) repeat!: import('./task-repeat').RepeatRule | null;
  // --- Task buckets (To Do / Assigned / In progress / On hold / Complete / Confirmed) ---
  /** Who created it -- the originator, who confirms it once complete. */
  @Column({ nullable: true }) createdById!: string;
  @Column({ nullable: true }) createdByName!: string;
  /** Source: who asked for it (may differ from whoever entered it, the assigner). */
  @Column({ nullable: true }) requestedById!: string;
  @Column({ nullable: true }) requestedBy!: string;
  /** What was done -- required when it's marked complete. */
  @Column({ type: 'nvarchar', length: 'MAX', nullable: true }) completionNote!: string;
  /** Moved to Confirmed by the originator; 7 days later it's archived. */
  @Column({ nullable: true }) confirmedAt!: string;
  @Column({ nullable: true }) archivedAt!: string;
}

/**
 * An epic (Nov 17 sync): a named group that ties related tasks together on a
 * board ("Permits", "PG&E service"), with a colour, an optional target date
 * and progress from its tasks. projectId null = General Tasks.
 */
@Entity('project_epics')
export class ProjectEpicEntity {
  @PrimaryColumn() id!: string; // EP-<random>
  @Column('int', { nullable: true }) projectId!: number | null;
  @Column({ type: 'nvarchar', length: 120 }) name!: string;
  @Column({ type: 'nvarchar', length: 20, default: '#5B7C99' }) color!: string;
  @Column({ type: 'nvarchar', length: 10, nullable: true }) dueDate!: string | null;
  @Column('int', { default: 0 }) order!: number;
  @Column({ nullable: true }) createdAt!: string;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) archivedAt!: string | null;
}

/**
 * A stage of the delivery programme. Created empty for every project on first
 * view; tasks are added into it by the team running that project.
 */
@Entity('project_phases')
export class ProjectPhaseEntity {
  @PrimaryColumn() id!: string;      // PH-<projectId>-<key>
  @Column('int') projectId!: number;
  @Column() key!: string;
  @Column() name!: string;
  @Column() color!: string;
  /** Nov 23 (Edward p30): who pays for this billing milestone (a funding source) -- its invoices take it as "Paid from". */
  @Column({ type: 'nvarchar', length: 60, nullable: true }) fundingSourceId!: string | null;
  @Column('int') order!: number;
  @Column({ nullable: true }) startDate!: string;
  @Column({ nullable: true }) endDate!: string;
  // Set once the standard checklist has been laid down, so deliberately
  // clearing a phase is not undone on the next boot.
  @Column({ nullable: true }) seededAt!: string;
  // Fire-once stamps for the 50/90/100% completion notifications -- same
  // idiom as seededAt above. Null means that threshold hasn't been crossed
  // (or the notification hasn't been sent for it) yet; once stamped it never
  // refires, even if the phase later drops back under the threshold and
  // crosses it again.
  // Plain `string`, not `string | null` -- TypeORM reflects a union type as
  // "Object" and can't map that to a column type without an explicit `type`,
  // which is exactly what took the whole app down after this was shipped as
  // `string | null`. `nullable: true` alone gives the DB-level nullability;
  // every other nullable string column in this file follows that pattern.
  @Column({ nullable: true }) notified50!: string;
  @Column({ nullable: true }) notified90!: string;
  @Column({ nullable: true }) notified100!: string;
  /**
   * Set when a project doesn't use this phase (e.g. the design programme on a
   * software job). Hidden phases keep their tasks and can be shown again; the
   * row stays so the template never re-adds them.
   */
  @Column({ nullable: true }) hiddenAt!: string;
  /** Which structure it belongs to (Batch 6); empty = the main one. */
  @Column({ type: 'nvarchar', length: 40, nullable: true }) structureKey!: string | null;
}

/**
 * The Project Program a job's early work produces -- the workbook the office
 * used to keep per project, one wizard step per sheet.
 *
 * Stored as one JSON document rather than a column per question: the form is
 * edited in the app and grows a field at a time, and a hundred nullable
 * columns would need a schema change for each one.
 */
@Entity('project_programs')
export class ProjectProgramEntity {
  @PrimaryColumn('int') projectId!: number;
  @Column('nvarchar', { length: 'MAX', nullable: true }) data!: string;
  @Column({ nullable: true }) updatedAt!: string;
  @Column({ nullable: true }) updatedBy!: string;
  @Column({ nullable: true }) completedAt!: string;
  @Column({ nullable: true }) sentAt!: string;
  @Column({ nullable: true }) sentTo!: string;
  // The client's e-signature. Timestamp, IP and user agent are always the
  // server's own record of the request, never anything the client claims --
  // that's what makes this worth calling a certification.
  @Column({ nullable: true }) signedAt!: string;
  @Column({ nullable: true }) signedByName!: string;
  @Column({ nullable: true }) signedByEmail!: string;
  @Column('nvarchar', { length: 'MAX', nullable: true }) signatureImage!: string; // base64 PNG from the pad
  @Column({ nullable: true }) signerIp!: string;
  @Column({ nullable: true }) signerUserAgent!: string;
}

/**
 * The same Project Program document, held against a lead instead of a
 * project -- the programme is produced before a lead converts, so the
 * document needs a home on that side of the line too. A separate table
 * rather than reusing ProjectProgramEntity with a shared id space: leads use
 * string ids ('LD-001'), projects use numeric ones, and keeping them apart
 * means a project id can never collide with a lead id.
 */
@Entity('lead_programs')
export class LeadProgramEntity {
  @PrimaryColumn() leadId!: string;
  @Column('nvarchar', { length: 'MAX', nullable: true }) data!: string;
  @Column({ nullable: true }) updatedAt!: string;
  @Column({ nullable: true }) updatedBy!: string;
  @Column({ nullable: true }) completedAt!: string;
  @Column({ nullable: true }) sentAt!: string;
  @Column({ nullable: true }) sentTo!: string;
}

/**
 * A time-limited login granted to an external client or consultant, instead
 * of a permanent password account -- the office's alternative to emailing
 * out standing credentials. Logs in as a real (passwordless) UserEntity row
 * so the rest of the app needs no separate guest code path; expiry and
 * revocation are enforced here, off the grant, each time the link resolves.
 */
@Entity('guest_access')
export class GuestAccessEntity {
  @PrimaryGeneratedColumn() id!: number;
  @Column() userId!: string;
  @Column('int') projectId!: number;
  @Column() createdAt!: string;
  @Column() expiresAt!: string;
  @Column({ nullable: true }) createdBy!: string;
  @Column({ nullable: true }) revokedAt!: string;
  @Column({ nullable: true }) lastUsedAt!: string;
}

/**
 * A snapshot of a Project Program document taken on every save, so the
 * living document has a history as requirements evolve rather than only the
 * current answers. One table serves both projects and leads -- a version is
 * an inert timestamped copy, not a live row with its own foreign-key needs --
 * keyed by `ownerKey`: 'project:<id>' or 'lead:<id>'.
 */
@Entity('project_program_versions')
export class ProjectProgramVersionEntity {
  @PrimaryGeneratedColumn() id!: number;
  @Column() ownerKey!: string;
  @Column('nvarchar', { length: 'MAX', nullable: true }) data!: string;
  @Column() savedAt!: string;
  @Column({ nullable: true }) savedBy!: string;
}

@Entity('users')
export class UserEntity {
  @PrimaryColumn() id!: string;
  @Column() name!: string;
  @Column() email!: string;
  /** Other addresses that are also this person (Nov 13), e.g. apogeec.com and the Origami domain; sign-in and records match any. */
  @Column({ type: 'simple-json', nullable: true }) altEmails!: string[] | null;
  @Column() tier!: string; // internal | client | consultant
  @Column() roleKey!: string;
  @Column() status!: string; // pending | active | suspended
  @Column({ nullable: true }) lastLogin!: string;
  /** Two-step sign-in (Nov 13): the authenticator secret, sealed (auth/totp.ts); a pending one while being set up. */
  @Column({ type: 'nvarchar', length: 400, nullable: true }) totpSecret!: string | null;
  @Column({ type: 'nvarchar', length: 400, nullable: true }) totpPending!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) totpEnabledAt!: string | null;
  /** The last 30-second step used, so the same code can't be used twice. */
  @Column({ type: 'int', nullable: true }) totpLastStep!: number | null;
  /** One-time backup codes, hashed (scrypt). */
  @Column({ type: 'simple-json', nullable: true }) backupCodes!: string[] | null;
  /** Devices that skip the code for 30 days ("remember this device"): hashed tokens. */
  @Column({ type: 'simple-json', nullable: true }) trustedDevices!: { hash: string; expiresAt: string; addedAt: string; label?: string }[] | null;
  /** How their second step works (Nov 13): app (authenticator), sms (a code by text) or email; empty = app. */
  @Column({ type: 'nvarchar', length: 10, nullable: true }) twoFactorMethod!: string | null;
  /** The number codes are texted to. */
  @Column({ type: 'nvarchar', length: 20, nullable: true }) twoFactorPhone!: string | null;
  /** The live text / email code (hashed), when it runs out, and recent sends (for the rate limit). */
  @Column({ type: 'nvarchar', length: 100, nullable: true }) otpHash!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) otpExpiresAt!: string | null;
  @Column({ type: 'simple-json', nullable: true }) otpSends!: string[] | null;
  /** A method being switched to (with its number), until its first code proves it. */
  @Column({ type: 'simple-json', nullable: true }) otpPending!: { method: string; phone?: string | null } | null;
  @Column() createdAt!: string;
  // --- Authentication (never sent to the client; stripped in UsersService) ---
  @Column({ nullable: true }) passwordHash!: string;   // scrypt: salt:hash
  @Column({ nullable: true }) passwordSetAt!: string;
  @Column({ nullable: true }) googleId!: string;       // Google "sub" once they sign in with Google
  @Column({ type: 'nvarchar', length: 'MAX', nullable: true }) avatarUrl!: string;
  @Column({ nullable: true }) inviteToken!: string;    // sha256 of the emailed token
  @Column({ nullable: true }) inviteSentAt!: string;
  @Column({ nullable: true }) inviteExpiresAt!: string;
  /** This person's own access, changed from their role's default: data type -> { level, extent } (see users/access-levels.ts). */
  @Column({ type: 'simple-json', nullable: true }) permissionOverrides!: Record<string, { level?: string; extent?: string }> | null;
  // --- Preferences ---
  // Null means "not chosen", which reads as on: an existing account should keep
  // being told when work is assigned to them without opting in first.
  @Column({ type: 'bit', nullable: true }) notifyOnAssignment!: boolean | null;
  // Notification preferences beyond assignment -- flat nullable columns, one
  // bit per preference, matching notifyOnAssignment above rather than a JSON
  // blob (which would be the first of its kind on this entity). Null reads as
  // the documented default for each: on for email/overdue/milestone, off for
  // SMS (it costs money per message; nobody should be opted in silently).
  @Column({ type: 'bit', nullable: true }) notifyByEmail!: boolean | null;
  @Column({ type: 'bit', nullable: true }) notifyBySms!: boolean | null;
  @Column({ nullable: true }) digestFrequency!: string; // 'daily' | 'weekly' | 'off'
  @Column({ type: 'bit', nullable: true }) notifyOnOverdue!: boolean | null;
  @Column({ type: 'bit', nullable: true }) notifyOnMilestone!: boolean | null;
  /** For text notifications (falls back to their People record's phone). */
  @Column({ nullable: true }) phone!: string;
  /** Notification settings: event -> channels (text/email, now/daily/weekly). Null = the defaults. */
  @Column({ type: 'simple-json', nullable: true }) notificationMatrix!: Record<string, string[]> | null;
  // A staff member's OWN Google Calendar -- separate from the one shared
  // workspace connection everything else in this file (mail, Drive, the
  // office-wide calendars checked while booking) uses. Scoped to
  // calendar.events only: Origami can create/update events this person makes
  // from My Calendar, but never reads or touches their calendar list.
  // Never returned to the client -- see publicUser() in auth.service.
  @Column({ nullable: true }) calendarRefreshToken!: string;
  @Column({ nullable: true }) calendarEmail!: string;
  /** Their own Gmail (Nov 13): the refresh token sealed (auth/totp.ts sealSecret), the address, when connected. */
  @Column({ type: 'nvarchar', length: 1000, nullable: true }) mailRefreshToken!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) mailEmail!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) mailConnectedAt!: string | null;
  @Column({ nullable: true }) calendarConnectedAt!: string;
}


/** A checklist made in advance ("Pre-pour inspection") and added to any task in one go. */
@Entity('checklist_templates')
export class ChecklistTemplateEntity {
  @PrimaryColumn() id!: string;
  @Column() name!: string;
  @Column({ type: 'simple-json', nullable: true }) items!: { item: string }[] | null;
  /** Added by itself to new records of these kinds: task, record, record:Observation, label:Safety. */
  @Column({ type: 'simple-json', nullable: true }) autoFor!: string[] | null;
  /** general | qaqc (Nov 13): QA/QC checklists show on the QA/QC page and are added to programme tasks as they're set up. */
  @Column({ type: 'nvarchar', length: 20, default: 'general' }) kind!: string;
  @Column({ nullable: true }) createdById!: string;
  @Column({ nullable: true }) createdByName!: string;
  @Column() createdAt!: string;
  @Column({ nullable: true }) updatedAt!: string;
}

/** A person's own saved filter set on a list page ("My overdue RFIs"). Only its owner sees it. */
@Entity('user_views')
@Index('IX_user_views_user_page', ['userId', 'page'])
export class UserViewEntity {
  @PrimaryColumn() id!: string;
  @Column() userId!: string;
  /** Which list: "tasks.board", "rfis", "special-actions" … */
  @Column() page!: string;
  @Column() name!: string;
  @Column({ type: 'simple-json', nullable: true }) filters!: Record<string, unknown> | null;
  @Column() createdAt!: string;
}

/**
 * A markup drawn on one page of a PDF in the File Room (Oct 2026): a layer over
 * the drawing, which itself never changes. Points are page-relative (0-1) as
 * the page is shown, so they hold at any zoom; sizes are in PDF points.
 */
/**
 * A drawing symbol (Oct 31): a small image admins add to one shared library;
 * anyone marking up drops it on a drawing like a pin. Kept as a PNG/JPEG data
 * URL (the browser shrinks it to 256 px first), so it's small.
 */
@Entity('markup_symbols')
export class MarkupSymbolEntity {
  @PrimaryColumn() id!: string;
  @Column({ type: 'nvarchar', length: 80 }) name!: string;
  @Column({ type: 'nvarchar', length: 'MAX' }) image!: string;
  @Column({ type: 'int', nullable: true }) sortOrder!: number | null;
  @Column({ nullable: true }) createdBy!: string;
  @Column() createdAt!: string;
}

/**
 * Who sees a markup layer on one drawing (Oct 30 sync). No row = everyone who
 * can open the drawing. `internal` = our team only; `people` = our team plus
 * the listed people and companies (e.g. one sub).
 */
@Entity('markup_layers')
export class MarkupLayerEntity {
  /** `${fileId}|${layerKey}` */
  @PrimaryColumn({ type: 'nvarchar', length: 200 }) id!: string;
  @Column({ type: 'nvarchar', length: 80 }) fileId!: string;
  @Column({ type: 'nvarchar', length: 120 }) layerKey!: string;
  @Column({ type: 'nvarchar', length: 20 }) audience!: string;
  @Column({ type: 'simple-json', nullable: true }) people!: { type: 'user' | 'company'; id: string; name: string }[] | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) updatedBy!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) updatedAt!: string | null;
  /**
   * Nov 22 drawing sets (Edward p5-8): where a review layer stands -- private |
   * routed (asked to publish) | hold | approved | rejected | modified (Modified
   * Approved: i-1 / i-2's copy of someone's layer, shared back to them). Null on
   * layers outside drawing sets.
   */
  @Column({ type: 'nvarchar', length: 20, nullable: true }) state!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) stateBy!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) stateAt!: string | null;
  /** A Modified Approved copy: the layer it was made from. */
  @Column({ type: 'nvarchar', length: 120, nullable: true }) copyOf!: string | null;
}

@Entity('pdf_markups')
export class PdfMarkupEntity {
  @PrimaryColumn() id!: string;
  @Column() fileId!: string;
  @Column('int') page!: number;
  @Column({ type: 'nvarchar', length: 40 }) kind!: string;
  @Column({ type: 'simple-json' }) data!: Record<string, unknown>;
  @Column({ type: 'nvarchar', length: 80, nullable: true }) authorId!: string | null;
  @Column({ type: 'nvarchar', length: 200 }) authorName!: string;
  /** A private draft: only its author sees it. */
  @Column({ type: 'bit', default: false }) private!: boolean;
  /** Its named layer; null = its author's own layer. */
  @Column({ type: 'nvarchar', length: 60, nullable: true }) layer!: string | null;
  /** An RFI or task made from it. */
  @Column({ type: 'nvarchar', length: 20, nullable: true }) linkType!: string | null;
  @Column({ type: 'nvarchar', length: 80, nullable: true }) linkId!: string | null;
  @Column() createdAt!: string;
  @Column() updatedAt!: string;
}

/**
 * One notification for one person: what happened, and which digests (daily /
 * weekly, by email or text) it still goes into. Also their in-app feed.
 */
@Entity('notification_items')
export class NotificationItemEntity {
  @PrimaryColumn() id!: string;
  @Column() userId!: string;
  @Column() event!: string;
  @Column({ type: 'nvarchar', length: 500 }) title!: string;
  @Column({ type: 'nvarchar', length: 'MAX', nullable: true }) body!: string | null;
  @Column({ type: 'nvarchar', length: 500, nullable: true }) url!: string | null;
  @Column() at!: string;
  /** Digests it belongs in (email_daily, text_weekly, …) and the ones already sent. */
  @Column({ type: 'simple-json', nullable: true }) digests!: string[] | null;
  @Column({ type: 'simple-json', nullable: true }) sent!: string[] | null;
}

// Simple key/value store for workspace configuration (Google OAuth credentials,
// the app base URL, the signing secret …). Secrets are never returned in full.
@Entity('app_settings')
export class AppSettingEntity {
  @PrimaryColumn() key!: string;
  @Column({ type: 'nvarchar', length: 'MAX', nullable: true }) value!: string;
  @Column({ nullable: true }) updatedAt!: string;
}

/**
 * A file in the File Room. The bytes live in the connected Google Drive; this
 * row holds where it sits in the folder tree and which version group it belongs
 * to. `folderPath` excludes the project itself — ['Drawings & Plans', 'Rev 4'].
 */

/** A dated progress update for one category of a project: how far along, its state, and what's happening. */
@Entity('progress_notes')
@Index('IX_progress_notes_project', ['projectId'])
export class ProgressNoteEntity {
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  @Column({ default: 'construction' }) track!: string;
  @Column() category!: string;
  /** 0-100 */
  @Column('int') percent!: number;
  /** not_started | in_progress | on_hold | complete */
  @Column({ default: 'in_progress' }) status!: string;
  @Column({ type: 'nvarchar', length: 'MAX', nullable: true }) description!: string;
  @Column() date!: string;
  @Column({ default: false }) clientVisible!: boolean;
  @Column({ nullable: true }) createdBy!: string;
  @Column() createdAt!: string;
  @Column({ nullable: true }) updatedAt!: string;
}

/** What a progress photo shows: its track, category, area, date taken and caption. The file is the File Room file with this id. */
@Entity('progress_photos')
@Index('IX_progress_photos_project', ['projectId'])
export class ProgressPhotoEntity {
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  /** construction | design */
  @Column({ default: 'construction' }) track!: string;
  @Column() category!: string;
  @Column({ nullable: true }) area!: string;
  @Column() takenOn!: string;
  @Column({ type: 'nvarchar', length: 'MAX', nullable: true }) caption!: string;
  @Column({ type: 'simple-json', nullable: true }) tags!: string[] | null;
  /** Shown to the project's client (otherwise staff only). */
  @Column({ default: false }) clientVisible!: boolean;
  @Column({ nullable: true }) createdBy!: string;
  @Column() createdAt!: string;
  @Column({ nullable: true }) updatedAt!: string;
}

@Entity('file_room_files')
export class FileRoomFileEntity {
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  @Column({ type: 'simple-json', nullable: true }) folderPath!: string[];
  @Column() name!: string;
  @Column({ nullable: true }) ext!: string;
  @Column({ type: 'bigint', nullable: true }) size!: number;
  @Column({ nullable: true }) mimeType!: string;
  @Column({ nullable: true }) driveId!: string;
  @Column({ nullable: true }) uploadedBy!: string;
  @Column({ nullable: true }) uploadedById!: string;
  @Column({ nullable: true }) updatedAt!: string;
  /** Revisions of the same document share a group; one of them is the latest. */
  @Column({ nullable: true }) groupId!: string;
  @Column({ nullable: true, default: true }) isLatest!: boolean;
  /** Free notes about the document — what it is, what changed, what to watch. */
  @Column({ type: 'nvarchar', length: 'MAX', nullable: true }) notes!: string;
  /**
   * Nov 17: who it is for -- internal (staff only; also when empty), client
   * (staff and the client) or external (everyone on the project: consultants, trades).
   */
  @Column({ type: 'nvarchar', length: 12, nullable: true }) access!: string | null;
  /** A drawing's sheet numbers by page ("1": "A100"), read from the title blocks and correctable (Oct 31). */
  @Column({ type: 'simple-json', nullable: true }) sheetNames!: Record<string, string> | null;
  /**
   * Small copies for the grid and a quick look (Nov 5): a 300 px square WebP
   * thumbnail and a 1200 px preview, kept in the workspace Drive's hidden
   * "Origami previews" folder. State: null = never made (existing files),
   * pending | ready | none (nothing Drive or we can draw) | failed.
   */
  @Column({ type: 'nvarchar', length: 120, nullable: true }) thumbDriveId!: string | null;
  @Column({ type: 'nvarchar', length: 120, nullable: true }) previewDriveId!: string | null;
  @Column({ type: 'nvarchar', length: 20, nullable: true }) previewState!: string | null;
  @Column({ type: 'int', default: 0 }) previewTries!: number;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) previewAt!: string | null;
  /**
   * Nov 20 drawing sets: the revision -- architect's before the decimal (Rev 1.0),
   * the team's published markups after it (Rev 1.01 … 1.05). Null outside drawing sets.
   */
  @Column({ type: 'int', nullable: true }) revMajor!: number | null;
  @Column({ type: 'int', nullable: true }) revMinor!: number | null;
  /** The approved working set of its document (one revision per document). */
  @Column({ type: 'nvarchar', length: 40, nullable: true }) approvedAt!: string | null;
  @Column({ type: 'nvarchar', length: 120, nullable: true }) approvedBy!: string | null;
  /** Not city-approved -- for early work only (e.g. a structural set used for the foundation). */
  @Column({ type: 'bit', nullable: true }) notCityApproved!: boolean | null;
  @Column({ type: 'nvarchar', length: 300, nullable: true }) cityNote!: string | null;
  /** What happened to this drawing: uploads, publishes, approvals, flags (shown under the viewer). */
  @Column({ type: 'simple-json', nullable: true }) drawingLog!: { at: string; by: string; kind: string; text: string; layer?: string | null; items?: string[] }[] | null;
  /** Nov 22: the architect's date on the sheets ("Revision 1 drawing date 23 Sep 2026"), not the upload date. */
  @Column({ type: 'nvarchar', length: 10, nullable: true }) drawingDate!: string | null;
  /** Nov 22: pending city-approval sets linked to this base drawing (e.g. the structural set for early work). */
  @Column({ type: 'simple-json', nullable: true }) pendingSetIds!: string[] | null;
}

/** A folder someone created that holds no files yet — otherwise it would vanish. */
@Entity('file_room_folders')
export class FileRoomFolderEntity {
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  @Column({ type: 'simple-json', nullable: true }) path!: string[];   // includes its own name
  @Column() name!: string;
  @Column({ nullable: true }) createdAt!: string;
}

/** A record of File Room files emailed to someone: who sent what, to whom, when. */
/**
 * A File Room folder kept to some people (Nov 13, Batch 4): staff only, or
 * picked people, roles and companies. Covers its sub-folders. Folders mostly
 * exist only as paths on files, so this is keyed by project and path, not a
 * folder row. No row = everyone who can see the project.
 */
@Entity('file_room_folder_access')
export class FileRoomFolderAccessEntity {
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  /** The folder path joined by '>' (as the tree keys it). */
  @Column({ type: 'nvarchar', length: 900 }) pathKey!: string;
  @Column({ type: 'simple-json' }) path!: string[];
  /** internal (staff only) | picked */
  @Column({ type: 'nvarchar', length: 20 }) audience!: string;
  @Column({ type: 'simple-json', nullable: true }) people!: { type: 'user' | 'role' | 'company'; id: string; name: string }[] | null;
  @Column({ nullable: true }) updatedAt!: string;
  @Column({ nullable: true }) updatedBy!: string;
}

@Entity('file_room_shares')
export class FileRoomShareEntity {
  @PrimaryColumn() id!: string;
  @Column({ type: 'int', nullable: true }) projectId!: number | null;
  @Column({ type: 'simple-json' }) files!: { id: string; name: string; folderPath?: string[] }[];
  @Column({ type: 'nvarchar', length: 1000 }) to!: string;   // comma-separated recipients
  @Column({ ...TEXT, nullable: true }) note!: string;
  @Column({ nullable: true }) sentById!: string;
  @Column() sentByName!: string;
  @Column() sentAt!: string;
}

// ---------------------------------------------------------------- Manpower

/** A field worker or staff member tracked for labor logging -- not necessarily an app login. */
@Entity('employees')
export class EmployeeEntity {
  @PrimaryColumn() id!: string;
  @Column() name!: string;
  @Column({ nullable: true }) jobTitle!: string;
  @Column({ nullable: true }) trade!: string;
  @Column({ type: 'simple-json', nullable: true }) expertise!: string[];
  @Column({ nullable: true }) payType!: string; // hourly | salary
  @Column({ type: 'float', nullable: true }) payRate!: number;
  @Column({ nullable: true }) phone!: string;
  @Column({ nullable: true }) email!: string;
  /** Other addresses for this employee (Nov 13); a login with any of them is linked. */
  @Column({ type: 'simple-json', nullable: true }) altEmails!: string[] | null;
  @Column({ nullable: true }) hireDate!: string;
  @Column({ default: 'active' }) status!: string; // active | inactive -- superseded by employmentStatus
  /** Who this employee reports to -- the org/reporting layer, independent of any project assignment. */
  @Column({ nullable: true }) supervisorId!: string;
  /** Set when this employee also has an app login (e.g. every Supervisor). */
  @Column({ nullable: true }) userId!: string;
  @Column() createdAt!: string;

  // --- Employee master ---
  /** Human-facing worker number printed on cards and payslips, distinct from the internal id. */
  @Column({ nullable: true }) workerId!: string;
  @Column({ nullable: true }) fatherOrSpouseName!: string;
  @Column({ nullable: true }) nationalId!: string; // CNIC / passport / national ID
  @Column({ nullable: true }) dob!: string;
  @Column({ nullable: true }) gender!: string;
  @Column({ nullable: true }) emergencyContactName!: string;
  @Column({ nullable: true }) emergencyContactPhone!: string;
  @Column({ nullable: true }) emergencyContactRelation!: string;
  @Column({ ...TEXT, nullable: true }) permanentAddress!: string;
  @Column({ ...TEXT, nullable: true }) currentAddress!: string;
  @Column({ type: 'simple-json', nullable: true }) photo!: TaskAttachment | null;
  @Column({ nullable: true }) employmentType!: string; // permanent | contract | daily_wage | temporary | intern
  @Column({ nullable: true }) department!: string;
  @Column({ nullable: true }) designation!: string;
  @Column({ nullable: true }) grade!: string;
  /** Their own yearly allowances, when not the company's (Vacation (PTO) / Sick leave types). Blank = company default. */
  @Column({ type: 'float', nullable: true }) vacationDaysPerYear!: number | null;
  @Column({ type: 'float', nullable: true }) sickDaysPerYear!: number | null;
  /** active | on_leave | suspended | resigned | terminated | contract_expired | demobilized */
  @Column({ nullable: true }) employmentStatus!: string;
  @Column({ nullable: true }) hrOfficerId!: string;
  @Column({ nullable: true }) bankName!: string;
  @Column({ nullable: true }) bankAccount!: string;
  @Column({ nullable: true }) taxNumber!: string;
  // --- US payroll & tax ---
  @Column({ nullable: true }) bankRoutingNumber!: string;
  /** W-4 federal filing status: single | married_jointly | head_of_household */
  @Column({ nullable: true }) filingStatus!: string;
  /** Two-letter state whose income tax is withheld, e.g. CA. */
  @Column({ nullable: true }) taxState!: string;
  /** FLSA: non_exempt (overtime applies) | exempt */
  @Column({ nullable: true }) flsaStatus!: string;
  @Column({ nullable: true }) workersCompClass!: string;
  // --- Worker skills ---
  @Column({ nullable: true }) tradeId!: string;
  @Column({ nullable: true }) skillLevel!: string; // helper | semi_skilled | skilled | expert
  @Column({ type: 'float', nullable: true }) yearsExperience!: number;
  @Column({ type: 'simple-json', nullable: true }) equipmentCapabilities!: string[];
  @Column({ nullable: true }) updatedAt!: string;
  // --- Contractor workforce ---
  /** Set for a subcontractor's worker: same record, profile and deployment as staff, supplied by that company. */
  @Column({ nullable: true }) contractorId!: string;
  @Column({ nullable: true }) siteAccessStatus!: string; // pending | granted | revoked
  // --- Pay setup ---
  /** Per-employee values for configurable pay components: an amount, or a percentage for percent-based ones. */
  @Column({ type: 'simple-json', nullable: true }) payComponents!: { componentId: string; value: number }[];
  /** Hourly base for overtime when it differs from the rate derived from their pay. */
  @Column({ type: 'float', nullable: true }) overtimeRate!: number;
}

/** A configurable earning or deduction -- allowances, tax, social security -- rather than hardcoded rules. */
@Entity('pay_components')
export class PayComponentEntity {
  @PrimaryColumn() id!: string;
  @Column() name!: string;
  @Column() kind!: string;         // earning | deduction
  @Column() calcType!: string;     // fixed | percent_basic | percent_gross
  @Column({ type: 'float', default: 0 }) defaultValue!: number;
  @Column({ default: 'all' }) appliesTo!: string; // all | monthly | daily
  @Column({ nullable: true }) category!: string;  // allowance | tax | social_security | insurance | other
  @Column({ default: true }) active!: boolean;
  @Column('int') order!: number;
}

export interface PayLine {
  id: string;
  name: string;
  kind: 'earning' | 'deduction';
  /** basic | wages | overtime | component | manual | advance | loan */
  source: string;
  amount: number;
  componentId?: string;
  refIds?: string[];
  note?: string;
}

/** One pay period's run. Once finalized it is frozen: payslips carry their own snapshot of the employee. */
@Entity('payroll_runs')
export class PayrollRunEntity {
  @PrimaryColumn() id!: string;
  @Column() label!: string;
  @Column() periodStart!: string;
  @Column() periodEnd!: string;
  @Column({ default: 'all' }) payGroup!: string; // all | monthly | daily
  @Column({ default: 'draft' }) status!: string;  // draft | finalized | void
  @Column({ type: 'simple-json', nullable: true }) totals!: { headcount: number; gross: number; deductions: number; net: number; paid: number };
  @Column({ type: 'simple-json', nullable: true }) settingsSnapshot!: Record<string, unknown>;
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column({ nullable: true }) createdByName!: string;
  @Column() createdAt!: string;
  @Column({ nullable: true }) finalizedByName!: string;
  @Column({ nullable: true }) finalizedAt!: string;
  @Column({ nullable: true }) voidedByName!: string;
  @Column({ nullable: true }) voidedAt!: string;
  @Column({ ...TEXT, nullable: true }) voidReason!: string;
  @Column({ nullable: true }) updatedAt!: string;
}

@Entity('payslips')
export class PayslipEntity {
  @PrimaryColumn() id!: string;
  @Column() runId!: string;
  @Column() employeeId!: string;
  /** The employee as they were when this was calculated -- later edits to the master record don't rewrite history. */
  @Column({ type: 'simple-json' }) employee!: Record<string, unknown>;
  /** What the pay was worked out from: days, hours, rates, and whether any were entered by hand. */
  @Column({ type: 'simple-json' }) basis!: Record<string, unknown>;
  @Column({ type: 'simple-json' }) lines!: PayLine[];
  @Column({ type: 'float' }) gross!: number;
  @Column({ type: 'float' }) deductions!: number;
  @Column({ type: 'float' }) net!: number;
  @Column({ default: 'unpaid' }) paymentStatus!: string; // unpaid | paid
  @Column({ nullable: true }) paidAt!: string;
  @Column({ nullable: true }) paymentMethod!: string;
  @Column({ nullable: true }) paymentRef!: string;
  @Column({ nullable: true }) paidByName!: string;
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column({ nullable: true }) updatedAt!: string;
}

/** Overtime asked for and approved before it is paid -- not derived from attendance. */
@Entity('overtime_requests')
export class OvertimeRequestEntity {
  @PrimaryColumn() id!: string;
  @Column() employeeId!: string;
  @Column({ type: 'int', nullable: true }) projectId!: number;
  @Column() date!: string;
  @Column({ type: 'float' }) hours!: number;
  @Column({ default: 'normal' }) otType!: string; // normal | weekend | holiday | night
  /** Hourly base override for this request; otherwise the employee's. */
  @Column({ type: 'float', nullable: true }) rate!: number;
  @Column({ ...TEXT, nullable: true }) reason!: string;
  @Column({ default: 'pending' }) status!: string; // pending | approved | rejected | cancelled
  @Column({ default: 'manual' }) source!: string;  // manual | daily_log
  @Column({ nullable: true }) requestedById!: string;
  @Column({ nullable: true }) requestedByName!: string;
  @Column({ nullable: true }) decidedByName!: string;
  @Column({ nullable: true }) decidedAt!: string;
  @Column({ ...TEXT, nullable: true }) decisionNote!: string;
  // Fixed at approval, so a later rate change doesn't reprice approved overtime.
  @Column({ type: 'float', nullable: true }) baseRate!: number;
  @Column({ type: 'float', nullable: true }) multiplier!: number;
  @Column({ type: 'float', nullable: true }) amount!: number;
  @Column({ nullable: true }) payrollRunId!: string;
  @Column() createdAt!: string;
  @Column({ nullable: true }) updatedAt!: string;
}

export interface AdvanceApproval { stage: string; decision: 'approved' | 'rejected'; byName: string; byId?: string; at: string; note?: string }
export interface AdvanceRepayment { id: string; date: string; amount: number; method: 'payroll' | 'manual'; runId?: string; payslipId?: string; byName?: string; note?: string }

/** A salary advance or loan: approved manager -> HR -> finance, paid out, then recovered in instalments. */
@Entity('employee_advances')
export class EmployeeAdvanceEntity {
  @PrimaryColumn() id!: string;
  @Column() employeeId!: string;
  @Column() type!: string; // salary_advance | emergency_advance | loan | travel_advance | project_advance
  @Column({ type: 'float' }) amount!: number;
  @Column() requestDate!: string;
  @Column({ ...TEXT, nullable: true }) reason!: string;
  @Column('int') installments!: number;
  @Column({ type: 'float' }) installmentAmount!: number;
  /** Recovery starts with the first payroll period that ends on or after this date. */
  @Column() deductionStart!: string;
  /** pending_manager | pending_hr | pending_finance | approved | disbursed | settled | rejected | cancelled */
  @Column() status!: string;
  @Column({ type: 'simple-json' }) approvals!: AdvanceApproval[];
  @Column({ nullable: true }) disbursedAt!: string;
  @Column({ nullable: true }) disbursedByName!: string;
  @Column({ nullable: true }) paymentMethod!: string;
  @Column({ nullable: true }) paymentRef!: string;
  @Column({ type: 'simple-json' }) repayments!: AdvanceRepayment[];
  @Column({ type: 'float', default: 0 }) recovered!: number;
  @Column({ nullable: true }) createdByName!: string;
  @Column({ nullable: true }) createdById!: string;
  @Column() createdAt!: string;
  @Column({ nullable: true }) updatedAt!: string;
}

/**
 * One stint of an employee on a project. History is kept, never overwritten:
 * a transfer ends the current row and opens a new one pointing back at it.
 */
@Entity('employee_assignments')
export class EmployeeAssignmentEntity {
  @PrimaryColumn() id!: string;
  @Column() employeeId!: string;
  @Column('int') projectId!: number;
  /** Zone / block / area within the project's site, e.g. "Tower A". */
  @Column({ nullable: true }) workArea!: string;
  /** Nov 17: the supervisor (user id) they report to here -- their daily report lists this crew. */
  @Column({ type: 'nvarchar', length: 60, nullable: true }) supervisorId!: string | null;
  @Column({ nullable: true }) tradeId!: string;
  @Column({ nullable: true }) designation!: string;
  @Column({ default: 'regular' }) assignmentType!: string; // regular | temporary
  @Column() startDate!: string;
  @Column({ nullable: true }) endDate!: string;
  @Column({ default: 'active' }) status!: string; // active | ended
  @Column({ nullable: true }) endReason!: string; // transfer | completed | demobilized
  @Column({ nullable: true }) transferredFromId!: string;
  @Column({ nullable: true }) workforceRequestId!: string;
  @Column({ nullable: true }) requestLineId!: string;
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column({ nullable: true }) createdByName!: string;
  @Column({ nullable: true }) endedByName!: string;
  @Column() createdAt!: string;
  @Column({ nullable: true }) updatedAt!: string;
}

export interface WorkforceRequestLine { id: string; tradeId: string; designation?: string; quantity: number }

/** A project's ask for labour -- "25 masons, 10 electricians by the 1st" -- filled by deploying workers against it. */
@Entity('workforce_requests')
export class WorkforceRequestEntity {
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  @Column({ nullable: true }) workArea!: string;
  @Column() requiredDate!: string;
  @Column({ type: 'int', nullable: true }) durationDays!: number;
  @Column({ type: 'simple-json' }) lines!: WorkforceRequestLine[];
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column({ default: 'draft' }) status!: string; // draft | submitted | approved | rejected | fulfilled | cancelled
  @Column({ nullable: true }) requestedById!: string;
  @Column({ nullable: true }) requestedByName!: string;
  @Column({ nullable: true }) submittedAt!: string;
  @Column({ nullable: true }) decidedByName!: string;
  @Column({ nullable: true }) decidedAt!: string;
  @Column({ ...TEXT, nullable: true }) decisionNote!: string;
  @Column() createdAt!: string;
  @Column({ nullable: true }) updatedAt!: string;
}

/** A subcontractor / labour-supply company. Its workers are EmployeeEntity rows carrying its id. */
@Entity('contractors')
export class ContractorEntity {
  @PrimaryColumn() id!: string;
  @Column() companyName!: string;
  /** The People-directory entry this came from, when it was created from one. */
  @Column({ type: 'int', nullable: true }) personId!: number;
  @Column({ nullable: true }) contactPerson!: string;
  @Column({ nullable: true }) phone!: string;
  @Column({ nullable: true }) email!: string;
  @Column({ ...TEXT, nullable: true }) address!: string;
  @Column({ nullable: true }) contractNumber!: string;
  @Column({ nullable: true }) contractStart!: string;
  @Column({ nullable: true }) contractEnd!: string;
  @Column({ ...TEXT, nullable: true }) scopeOfWork!: string;
  @Column({ ...TEXT, nullable: true }) agreedRates!: string;
  @Column({ nullable: true }) insuranceProvider!: string;
  @Column({ nullable: true }) insurancePolicyNumber!: string;
  @Column({ nullable: true }) insuranceExpiry!: string;
  /** Licence classifications (subcontractor trades) the company holds. */
  @Column({ type: 'simple-json', nullable: true }) tradeIds!: string[];
  @Column({ nullable: true }) licenseNumber!: string;
  @Column({ nullable: true }) licenseExpiry!: string;
  /** Prequalification (Nov 13): pending | approved | rejected; empty = not started. Bid invites need approved + licence and insurance current. */
  @Column({ type: 'nvarchar', length: 12, nullable: true }) prequalStatus!: string | null;
  @Column({ type: 'simple-json', nullable: true }) prequal!: { trades?: string; yearsInBusiness?: number | null; references?: string; w9OnFile?: boolean; notes?: string; submittedAt?: string; submittedBy?: string } | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) prequalAt!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) prequalBy!: string | null;
  @Column({ type: 'nvarchar', length: 2000, nullable: true }) prequalNotes!: string | null;
  @Column({ default: 'active' }) status!: string; // active | suspended | ended
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column({ type: 'simple-json', nullable: true }) attachments!: TaskAttachment[];
  @Column() createdAt!: string;
  @Column({ nullable: true }) updatedAt!: string;
  /** The subcontractor portal login for this company (users.id), once invited. */
  @Column({ nullable: true }) userId!: string;
}

/**
 * One person's week: what they worked on (projects, internal work) and any
 * leave, entered by themselves or HR, reviewed, and once approved the hours
 * that payroll pays for those days.
 */
@Entity('timesheets')
export class TimesheetEntity {
  @PrimaryColumn() id!: string;
  @Column() employeeId!: string;
  /** Monday of the week, yyyy-mm-dd. */
  @Column() weekStart!: string;
  @Column({ default: 'draft' }) status!: string; // draft | submitted | approved | rejected
  @Column({ type: 'float', default: 0 }) totalHours!: number;
  /** The employee's note to the reviewer. */
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column({ nullable: true }) submittedAt!: string;
  @Column({ nullable: true }) submittedById!: string;
  @Column({ nullable: true }) submittedByName!: string;
  @Column({ nullable: true }) decidedAt!: string;
  @Column({ nullable: true }) decidedById!: string;
  @Column({ nullable: true }) decidedByName!: string;
  @Column({ ...TEXT, nullable: true }) decisionNote!: string;
  @Column() createdAt!: string;
  @Column({ nullable: true }) updatedAt!: string;
}

export interface TimesheetDay { hours: number; note?: string }

/** A row of a timesheet: one project/cost code, one kind of internal work, or one leave type, with hours per day. */
@Entity('timesheet_lines')
export class TimesheetLineEntity {
  @PrimaryColumn() id!: string;
  @Column() timesheetId!: string;
  @Column() employeeId!: string;
  @Column() kind!: string; // project | internal | leave
  @Column({ type: 'int', nullable: true }) projectId!: number;
  @Column({ nullable: true }) csiCodeId!: string;
  /** Internal work: office | estimating | design | meetings | travel | other */
  @Column({ nullable: true }) category!: string;
  @Column({ nullable: true }) leaveTypeId!: string;
  @Column({ ...TEXT, nullable: true }) description!: string;
  /** yyyy-mm-dd -> hours (and an optional note for that day). */
  @Column({ type: 'simple-json' }) days!: Record<string, TimesheetDay>;
  /** Leave requests this row raised on submit. */
  @Column({ type: 'simple-json', nullable: true }) leaveRequestIds!: string[];
  @Column('int') order!: number;
}

/**
 * Trades a subcontractor company is licensed for -- the licence classifications
 * (A general engineering, B general building, C specialty, D limited specialty).
 * Distinct from TradeEntity, which is an individual worker's trade.
 */
@Entity('subcontractor_trades')
export class SubcontractorTradeEntity {
  @PrimaryColumn() id!: string;
  /** Nov 19: the CSI divisions this licence covers (e.g. C-10 → ['26']); empty for general licences (A, B, B-2). */
  @Column({ type: 'simple-json', nullable: true }) csiDivisions!: string[] | null;
  @Column() code!: string;
  @Column() name!: string;
  @Column({ default: 'specialty' }) category!: string; // general_engineering | general_building | specialty | limited_specialty | other
  @Column({ ...TEXT, nullable: true }) description!: string;
  @Column({ default: true }) active!: boolean;
  @Column('int') order!: number;
}

/** Shared, admin-editable list of construction trades -- master data, not hardcoded. */
@Entity('trades')
export class TradeEntity {
  @PrimaryColumn() id!: string;
  @Column() name!: string;
  @Column({ default: true }) active!: boolean;
  @Column('int') order!: number;
}

/**
 * An employee's document, certification/licence, or contract. One table for
 * all three: they share the same shape (a type, dates that can expire, files)
 * and differ only in which of the optional fields they use.
 */
@Entity('employee_records')
export class EmployeeRecordEntity {
  @PrimaryColumn() id!: string;
  @Column() employeeId!: string;
  @Column() kind!: string; // document | certification | contract
  @Column({ nullable: true }) type!: string;
  @Column({ nullable: true }) title!: string;
  /** Certificate / licence / contract number. */
  @Column({ nullable: true }) number!: string;
  @Column({ nullable: true }) issuer!: string;
  /** Issue date, or a contract's start date. */
  @Column({ nullable: true }) issueDate!: string;
  /** Expiry date, or a contract's end date. */
  @Column({ nullable: true }) expiryDate!: string;
  @Column({ type: 'float', nullable: true }) rate!: number;
  @Column({ ...TEXT, nullable: true }) terms!: string;
  @Column({ nullable: true }) verification!: string; // pending | verified | rejected
  @Column({ nullable: true }) status!: string;       // contracts: draft | active | renewed | ended
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column({ type: 'simple-json', nullable: true }) attachments!: TaskAttachment[];
  @Column() createdAt!: string;
  @Column({ nullable: true }) updatedAt!: string;
}

/** The shared, org-wide CSI (construction MasterFormat) code list -- one list, every project uses it. */
@Entity('csi_codes')
export class CsiCodeEntity {
  @PrimaryColumn() id!: string;
  @Column() code!: string;
  @Column() division!: string;
  @Column({ nullable: true }) description!: string;
  @Column({ default: true }) active!: boolean;
  @Column('int') order!: number;
}

/** One day's labor report for one project -- the approval unit, mirroring the old paper DCL. */
@Entity('daily_logs')
export class DailyLogEntity {
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  @Column() date!: string; // ISO yyyy-mm-dd
  @Column({ nullable: true }) supervisorId!: string;
  @Column({ nullable: true }) supervisorName!: string;
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column({ default: 'draft' }) status!: string; // draft | submitted | approved | rejected | superseded (an approved report replaced by a later version of the same day)
  @Column({ nullable: true }) submittedAt!: string;
  @Column({ nullable: true }) approvedById!: string;
  @Column({ nullable: true }) approvedByName!: string;
  @Column({ nullable: true }) approvedAt!: string;
  @Column({ ...TEXT, nullable: true }) rejectionNote!: string;
  @Column() createdAt!: string;
  // --- Daily Report (Sections I-X) ---
  /** 1 for the first report of a project+date; an "updated report" for the same day is 2, 3, ... */
  @Column({ type: 'int', default: 1 }) version!: number;
  /** The original (version 1) report this one updates. */
  @Column({ nullable: true }) versionOf!: string;
  /** Sections II and IV-IX as answered (activity, delays, subs, inspectors, visitors, deliveries, equipment, notes). */
  @Column({ type: 'simple-json', nullable: true }) sections!: Record<string, any> | null;
  /** I.E: filled in on behalf of this person. */
  @Column({ nullable: true }) onBehalfOf!: string;
  /** X: who signed, their signature, and when -- the time is taken once and never changed. */
  @Column({ nullable: true }) certifiedName!: string;
  @Column({ ...TEXT, nullable: true }) signatureDataUrl!: string;
  @Column({ nullable: true }) signedAt!: string;
  /** Made by the system for a stop-order or holiday day. */
  @Column({ nullable: true }) autoReason!: string;
  /** Duplicated from an earlier day: what was copied, so unchanged values can be highlighted. */
  @Column({ type: 'simple-json', nullable: true }) dupBaseline!: Record<string, any> | null;
  @Column({ nullable: true }) dupFromDate!: string;
}

/** A named Daily Report starting point anyone on the team can reuse. */
@Entity('daily_report_templates')
export class DailyReportTemplateEntity {
  @PrimaryColumn() id!: string;
  @Column() name!: string;
  @Column({ type: 'simple-json', nullable: true }) sections!: Record<string, any> | null;
  /** Crew rows (Section III) without hours tied to a date. */
  @Column({ type: 'simple-json', nullable: true }) entries!: Record<string, any>[] | null;
  @Column({ nullable: true }) createdById!: string;
  @Column({ nullable: true }) createdByName!: string;
  @Column() createdAt!: string;
}

/** One worker's hours under one CSI code within a daily log -- a worker split across projects the same day is just two of these under two different daily logs. */
@Entity('labor_log_entries')
export class LaborLogEntryEntity {
  @PrimaryColumn() id!: string;
  @Column() dailyLogId!: string;
  @Column() employeeId!: string;
  @Column({ nullable: true }) csiCodeId!: string;
  @Column({ type: 'float', nullable: true }) hours!: number;
  @Column({ ...TEXT, nullable: true }) taskDetail!: string;
  @Column({ nullable: true }) taskStatus!: string; // start | continued | completing
  @Column({ nullable: true }) team!: string; // A | B | C | D
}

/** A PTO / sick / unpaid time-off request against an employee's record. */
@Entity('leave_requests')
export class LeaveRequestEntity {
  @PrimaryColumn() id!: string;
  @Column() employeeId!: string;
  @Column() type!: string; // PTO | Sick | Unpaid | Other
  @Column() startDate!: string;
  @Column() endDate!: string;
  @Column({ type: 'float', nullable: true }) hours!: number;
  @Column({ ...TEXT, nullable: true }) reason!: string;
  @Column({ default: 'pending' }) status!: string; // pending | approved | denied
  @Column({ nullable: true }) requestedBy!: string;
  @Column() requestedAt!: string;
  @Column({ nullable: true }) decidedBy!: string;
  @Column({ nullable: true }) decidedAt!: string;
  @Column({ ...TEXT, nullable: true }) note!: string;
  // --- Leave management ---
  @Column({ nullable: true }) leaveTypeId!: string;
  /** A single half day -- only valid when start and end are the same day. */
  @Column({ nullable: true, default: false }) halfDay!: boolean;
  /** Working days taken: weekends and public holidays in the range don't count. */
  @Column({ type: 'float', nullable: true }) days!: number;
  @Column({ nullable: true }) requestedById!: string;
  @Column({ nullable: true }) decidedById!: string;
}

/** A kind of leave and its rules -- entitlement, pay, carry-forward, encashment -- configurable, not hardcoded. */
@Entity('leave_types')
export class LeaveTypeEntity {
  @PrimaryColumn() id!: string;
  @Column() name!: string;
  @Column({ default: true }) paid!: boolean;
  /** Whether a yearly allowance is tracked. Off = no balance (e.g. unpaid, maternity per event). */
  @Column({ default: true }) trackBalance!: boolean;
  @Column({ type: 'float', default: 0 }) annualDays!: number;
  @Column({ type: 'float', default: 0 }) carryForwardMax!: number;
  @Column({ default: false }) encashable!: boolean;
  @Column({ nullable: true }) color!: string;
  @Column({ default: true }) active!: boolean;
  @Column('int') order!: number;
}

/** A balance movement other than taking leave: carried forward, corrected by hand, or cashed out. */
@Entity('leave_adjustments')
export class LeaveAdjustmentEntity {
  @PrimaryColumn() id!: string;
  @Column() employeeId!: string;
  @Column() leaveTypeId!: string;
  @Column('int') year!: number;
  @Column() kind!: string; // carry_forward | manual | encashment
  /** Signed: + adds to the balance, - takes from it. */
  @Column({ type: 'float' }) days!: number;
  /** Encashment only: what the days are worth, paid in the next payroll run. */
  @Column({ type: 'float', nullable: true }) amount!: number;
  @Column({ nullable: true }) payrollRunId!: string;
  @Column({ ...TEXT, nullable: true }) note!: string;
  @Column({ nullable: true }) createdByName!: string;
  @Column() createdAt!: string;
}

/** Company holidays: non-working days for leave counts, and holiday-rate overtime. */
@Entity('public_holidays')
export class PublicHolidayEntity {
  @PrimaryColumn() id!: string;
  @Column() date!: string;
  @Column() name!: string;
}

@Entity('shift_templates')
export class ShiftTemplateEntity {
  @PrimaryColumn() id!: string;
  @Column() name!: string;
  @Column({ nullable: true }) code!: string;
  @Column() kind!: string; // day | night | twelve_hour | weekend | emergency
  @Column() startTime!: string; // HH:MM
  @Column() endTime!: string;
  /** Paid per day actually worked on this shift -- a shift or night allowance. */
  @Column({ type: 'float', default: 0 }) allowancePerDay!: number;
  @Column({ nullable: true }) color!: string;
  @Column({ default: true }) active!: boolean;
  @Column('int') order!: number;
}

/** Who works which shift from when. Several templates = a rotation, switching every `rotateEveryDays`. */
@Entity('shift_assignments')
export class ShiftAssignmentEntity {
  @PrimaryColumn() id!: string;
  @Column() employeeId!: string;
  @Column({ type: 'simple-json' }) templateIds!: string[];
  @Column({ type: 'int', nullable: true }) rotateEveryDays!: number;
  @Column() startDate!: string;
  @Column({ nullable: true }) endDate!: string;
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column({ nullable: true }) createdByName!: string;
  @Column({ nullable: true }) endedByName!: string;
  @Column() createdAt!: string;
}

@Entity('assets')
export class AssetEntity {
  @PrimaryColumn() id!: string;
  /** Human-facing tag stuck on the item, e.g. AST-0007. */
  @Column() assetTag!: string;
  @Column() name!: string;
  @Column() category!: string; // laptop | mobile | sim | tools | equipment | uniform | vehicle | access_card | tablet | other
  @Column({ nullable: true }) serialNumber!: string;
  @Column({ default: 'available' }) status!: string; // available | issued | in_repair | lost | retired
  @Column({ default: 'good' }) condition!: string;   // new | good | fair | poor | damaged
  @Column({ nullable: true }) purchaseDate!: string;
  @Column({ type: 'float', nullable: true }) cost!: number;
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column() createdAt!: string;
  @Column({ nullable: true }) updatedAt!: string;
}

/** One hand-over of an asset to an employee, open until returned or reported lost. */
@Entity('asset_issues')
export class AssetIssueEntity {
  @PrimaryColumn() id!: string;
  @Column() assetId!: string;
  @Column() employeeId!: string;
  @Column() issuedAt!: string;
  @Column({ nullable: true }) expectedReturn!: string;
  @Column({ default: 'open' }) status!: string; // open | returned | lost
  @Column({ nullable: true }) returnedAt!: string;
  @Column({ nullable: true }) returnCondition!: string;
  /** Lost/damaged: what the employee owes -- settled at exit. */
  @Column({ type: 'float', nullable: true }) chargeAmount!: number;
  /** When this issue replaced a lost or damaged item. */
  @Column({ nullable: true }) replacesIssueId!: string;
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column({ nullable: true }) issuedByName!: string;
  @Column({ nullable: true }) closedByName!: string;
}

/** Camp > building > floor > room > bed, one table. Beds are what people are allocated to. */
@Entity('accommodation_units')
export class AccommodationUnitEntity {
  @PrimaryColumn() id!: string;
  @Column({ nullable: true }) parentId!: string;
  @Column() level!: string; // camp | building | floor | room | bed
  @Column() name!: string;
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column({ default: true }) active!: boolean;
  @Column() createdAt!: string;
}

@Entity('bed_allocations')
export class BedAllocationEntity {
  @PrimaryColumn() id!: string;
  @Column() bedId!: string;
  @Column() employeeId!: string;
  @Column() checkIn!: string;
  @Column({ nullable: true }) checkOut!: string;
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column({ nullable: true }) byName!: string;
}

@Entity('accommodation_issues')
export class AccommodationIssueEntity {
  @PrimaryColumn() id!: string;
  @Column() unitId!: string;
  @Column() title!: string;
  @Column({ ...TEXT, nullable: true }) description!: string;
  @Column({ nullable: true }) employeeId!: string;
  @Column({ default: 'open' }) status!: string; // open | in_progress | resolved
  @Column({ ...TEXT, nullable: true }) resolution!: string;
  @Column({ nullable: true }) reportedByName!: string;
  @Column() reportedAt!: string;
  @Column({ nullable: true }) resolvedAt!: string;
}

@Entity('transport_routes')
export class TransportRouteEntity {
  @PrimaryColumn() id!: string;
  @Column() name!: string;
  @Column({ nullable: true }) vehicle!: string; // registration / description
  @Column({ type: 'int', default: 0 }) capacity!: number;
  @Column({ nullable: true }) driverEmployeeId!: string;
  @Column({ type: 'int', nullable: true }) projectId!: number;
  @Column({ nullable: true }) departureTime!: string;
  @Column({ nullable: true }) returnTime!: string;
  @Column({ type: 'simple-json', nullable: true }) pickupPoints!: string[];
  @Column({ default: 'active' }) status!: string; // active | suspended
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column() createdAt!: string;
}

@Entity('transport_assignments')
export class TransportAssignmentEntity {
  @PrimaryColumn() id!: string;
  @Column() routeId!: string;
  @Column() employeeId!: string;
  @Column({ nullable: true }) pickupPoint!: string;
  @Column() startDate!: string;
  @Column({ nullable: true }) endDate!: string;
  @Column({ nullable: true }) byName!: string;
}

// ================================================================== project financials
// Money is exact: decimal(18,2) read back as a number; the finance module does all
// arithmetic in integer cents. Percentages are decimal(7,4).

const numberFrom = { to: (v: unknown) => v, from: (v: unknown) => (v == null ? null : Number(v)) };
const MONEY = { type: 'decimal', precision: 18, scale: 2, transformer: numberFrom } as const;
const PCT = { type: 'decimal', precision: 7, scale: 4, transformer: numberFrom } as const;
const RATE = { type: 'decimal', precision: 18, scale: 6, transformer: numberFrom } as const;

/** Who/when on every financial row, plus the version optimistic locking checks. */
abstract class FinanceStamped {
  @Column() createdAt!: string;
  @Column({ nullable: true }) createdBy!: string;
  @Column({ nullable: true }) updatedAt!: string;
  @Column({ nullable: true }) updatedBy!: string;
  @VersionColumn() version!: number;
}

/** A project's contract and billing settings. Everything else about its money is derived from items and transactions. */
@Entity('project_financials')
export class ProjectFinancialEntity extends FinanceStamped {
  @PrimaryColumn('int') projectId!: number;
  @Column({ default: 'USD' }) currency!: string;
  @Column({ ...RATE, default: 1 }) fxRate!: number;
  @Column({ ...MONEY, default: 0 }) originalContractValue!: number;
  @Column({ ...MONEY, nullable: true }) originalBudget!: number | null;
  @Column({ ...PCT, default: 0 }) retentionPct!: number;
  @Column({ ...PCT, default: 0 }) taxPct!: number;
  @Column({ type: 'int', default: 30 }) paymentTermsDays!: number;
  @Column({ default: false }) requireProgressApproval!: boolean;
  /**
   * Book type (K7, Nov 13): which client role's money view the client's copy
   * of an estimate follows -- open | modified | closed | lump_sum (Client Open
   * Book ... Client Lump Sum Closed Book in User Access & Roles).
   */
  @Column({ type: 'nvarchar', length: 20, default: 'closed' }) bookType!: string;
  @Column({ nullable: true }) billToName!: string;
  @Column({ nullable: true }) billToEmail!: string;
  @Column({ ...TEXT, nullable: true }) billToAddress!: string;
  @Column({ nullable: true }) contractNumber!: string;
  @Column({ nullable: true }) poNumber!: string;
  @Column({ ...TEXT, nullable: true }) notes!: string;
  /** Set when the first invoice is issued: the original contract is then changed only through change orders. */
  @Column({ nullable: true }) contractLockedAt!: string;
  /** Progress of the project as one billable item, used when no phase or task carries a value (lump sum). */
  @Column({ ...PCT, default: 0 }) reportedProgress!: number;
  @Column({ ...PCT, default: 0 }) approvedProgress!: number;
  /** Default markup on reimbursable expenses billed back to the client. */
  @Column({ ...PCT, default: 0 }) reimbursableMarkupPct!: number;
  /** Payroll taxes, benefits and insurance on top of wages, for labor cost: 30 means wages x 1.3. */
  @Column({ ...PCT, default: 0 }) laborBurdenPct!: number;
}

/** Shared by milestone (phase) and task financials. */
abstract class ItemFinancialBase extends FinanceStamped {
  @Column('int') projectId!: number;
  /** Null: this item has no value of its own. */
  @Column({ ...MONEY, nullable: true }) contractValue!: number | null;
  @Column({ ...MONEY, nullable: true }) budgetedCost!: number | null;
  @Column({ ...MONEY, nullable: true }) estimatedCost!: number | null;
  /** fixed | percent_complete | quantity | t_and_m | reimbursable | milestone | manual */
  @Column({ default: 'percent_complete' }) billingMethod!: string;
  @Column({ ...PCT, nullable: true }) retentionPctOverride!: number | null;
  @Column({ ...PCT, nullable: true }) taxPctOverride!: number | null;
  @Column({ nullable: true }) csiCodeId!: string;
  @Column({ nullable: true }) subcontractorTradeId!: string;
  @Column({ ...TEXT, nullable: true }) deliverables!: string;
  @Column({ ...TEXT, nullable: true }) requiredFromUs!: string;
  @Column({ ...TEXT, nullable: true }) requiredFromClient!: string;
  @Column({ ...TEXT, nullable: true }) requiredFromContractor!: string;
  @Column({ ...TEXT, nullable: true }) acceptanceCriteria!: string;
  @Column({ ...TEXT, nullable: true }) billingCondition!: string;
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column({ ...PCT, default: 0 }) reportedProgress!: number;
  @Column({ ...PCT, default: 0 }) approvedProgress!: number;
  @Column({ nullable: true }) progressApprovedBy!: string;
  @Column({ nullable: true }) progressApprovedAt!: string;
}

@Entity('phase_financials')
@Index('IX_phase_financials_project', ['projectId'])
export class PhaseFinancialEntity extends ItemFinancialBase {
  @PrimaryColumn() phaseId!: string;
}

@Entity('task_financials')
@Index('IX_task_financials_project', ['projectId'])
@Index('IX_task_financials_phase', ['phaseId'])
export class TaskFinancialEntity extends ItemFinancialBase {
  @PrimaryColumn() taskId!: string;
  /** The task's phase when its value was set; unphased (ad-hoc) tasks have none. */
  @Column({ nullable: true }) phaseId!: string;
}

/** Every change to reported or approved progress -- the source of "previous progress" and its history. */
@Entity('progress_updates')
@Index('IX_progress_updates_project', ['projectId'])
@Index('IX_progress_updates_target', ['targetId'])
export class ProgressUpdateEntity {
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  @Column() targetType!: string; // project | phase | task
  @Column() targetId!: string;
  @Column() kind!: string; // reported | approved
  @Column({ ...PCT }) fromPct!: number;
  @Column({ ...PCT }) toPct!: number;
  @Column({ ...TEXT, nullable: true }) reason!: string;
  @Column({ nullable: true }) byName!: string;
  @Column({ nullable: true }) byId!: string;
  @Column() at!: string;
}

/** A client invoice for a project. Totals and lines are snapshots once issued; drafts are recalculated live. */
@Entity('project_invoices')
@Index('IX_project_invoices_project', ['projectId'])
@Index('UQ_project_invoices_number', ['issuedNumber'], { unique: true, where: '[issuedNumber] IS NOT NULL' })
export class ProjectInvoiceEntity extends FinanceStamped {
  @PrimaryColumn() id!: string;
  /** Which funding source pays it (Batch 6: loan, owner cash...); empty = not assigned. */
  @Column({ type: 'nvarchar', length: 64, nullable: true }) fundingSourceId!: string | null;
  /** INV-YYYY-0001, given only when the invoice is issued. */
  @Column({ nullable: true }) issuedNumber!: string;
  @Column('int') projectId!: number;
  @Column({ default: 'progress' }) kind!: string; // progress | standard | retention | credit
  @Column({ default: 'draft' }) status!: string; // draft | issued | void
  @Column() invoiceDate!: string;
  @Column({ nullable: true }) dueDate!: string;
  @Column({ nullable: true }) periodStart!: string;
  @Column({ nullable: true }) periodEnd!: string;
  @Column({ default: 'USD' }) currency!: string;
  @Column({ ...RATE, default: 1 }) fxRate!: number;
  @Column({ default: 'USD' }) baseCurrency!: string;
  @Column({ nullable: true }) reference!: string;
  @Column({ nullable: true }) poNumber!: string;
  @Column({ ...TEXT, nullable: true }) description!: string;
  @Column({ nullable: true }) billToName!: string;
  @Column({ nullable: true }) billToEmail!: string;
  @Column({ ...TEXT, nullable: true }) billToAddress!: string;
  @Column({ ...PCT, default: 0 }) retentionPct!: number;
  @Column({ ...PCT, default: 0 }) taxPct!: number;
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column({ type: 'simple-json', nullable: true }) attachments!: TaskAttachment[];
  // Snapshotted at issue.
  @Column({ ...MONEY, nullable: true }) contractWork!: number | null;
  @Column({ ...MONEY, nullable: true }) retentionAmount!: number | null;
  @Column({ ...MONEY, nullable: true }) adjustmentTotal!: number | null;
  @Column({ ...MONEY, nullable: true }) taxAmount!: number | null;
  @Column({ ...MONEY, nullable: true }) total!: number | null;
  @Column({ nullable: true }) issuedAt!: string;
  @Column({ nullable: true }) issuedById!: string;
  @Column({ nullable: true }) issuedByName!: string;
  @Column({ nullable: true }) voidedAt!: string;
  @Column({ nullable: true }) voidedById!: string;
  @Column({ nullable: true }) voidedByName!: string;
  @Column({ ...TEXT, nullable: true }) voidReason!: string;
  // --- Phase 2 ---
  /** Credit notes: the invoice being credited, and whether it's a credit or a bad-debt write-off. */
  @Column({ nullable: true }) creditForInvoiceId!: string;
  @Column({ nullable: true }) creditType!: string; // credit | write_off
  @Column({ ...TEXT, nullable: true }) creditReason!: string;
  /** A draft sent for approval by someone who can prepare but not issue invoices. */
  @Column({ nullable: true }) approvalRequestedAt!: string;
  @Column({ nullable: true }) approvalRequestedBy!: string;
  /** Approved for issue (by someone with "Approve invoices"); cleared if the draft is edited afterwards. */
  @Column({ nullable: true }) approvedAt!: string;
  @Column({ nullable: true }) approvedBy!: string;
}

/** One line of an invoice. Everything that explains its amount is copied onto it when the invoice is issued. */
@Entity('project_invoice_lines')
@Index('IX_invoice_lines_invoice', ['invoiceId'])
@Index('IX_invoice_lines_project', ['projectId'])
@Index('IX_invoice_lines_phase', ['phaseId'])
@Index('IX_invoice_lines_task', ['taskId'])
export class ProjectInvoiceLineEntity {
  @PrimaryColumn() id!: string;
  @Column() invoiceId!: string;
  @Column('int') projectId!: number;
  @Column() kind!: string; // progress | manual | adjustment | reimbursable | retention_release
  /** progress lines: project (lump sum) | phase | task */
  @Column({ nullable: true }) targetType!: string;
  @Column({ nullable: true }) phaseId!: string;
  @Column({ nullable: true }) taskId!: string;
  @Column('int') lineOrder!: number;
  @Column({ ...TEXT }) description!: string;
  @Column({ nullable: true }) billingMethod!: string;
  @Column({ ...MONEY, nullable: true }) contractValue!: number | null;
  @Column({ ...PCT, nullable: true }) prevProgressPct!: number | null;
  @Column({ ...PCT, nullable: true }) currentProgressPct!: number | null;
  @Column({ ...MONEY, nullable: true }) prevBilled!: number | null;
  /** The contract-work claim (pre-tax, before retention). Adjustments may be negative. */
  @Column({ ...MONEY }) amount!: number;
  @Column({ type: 'decimal', precision: 18, scale: 4, nullable: true, transformer: numberFrom }) quantity!: number | null;
  @Column({ nullable: true }) unit!: string;
  @Column({ ...MONEY, nullable: true }) rate!: number | null;
  @Column({ default: true }) retentionApplies!: boolean;
  @Column({ ...PCT, default: 0 }) retentionPct!: number;
  @Column({ ...MONEY, default: 0 }) retentionAmount!: number;
  @Column({ default: false }) taxable!: boolean;
  @Column({ ...PCT, default: 0 }) taxPct!: number;
  @Column({ ...MONEY, default: 0 }) taxAmount!: number;
  // --- Phase 2 ---
  /** reimbursable lines: the expense billed. */
  @Column({ nullable: true }) reimbursableId!: string;
  /** retention_release lines: the approved release billed. */
  @Column({ nullable: true }) retentionReleaseId!: string;
  /** credit note lines: the original line being credited. */
  @Column({ nullable: true }) creditsLineId!: string;
}

/** Numbering: one row per sequence and year, read under an update lock while an invoice is issued. */
@Entity('finance_sequences')
export class FinanceSequenceEntity {
  @PrimaryColumn() id!: string; // e.g. INV-2026
  @Column('int') next!: number;
}

/** Money received against an invoice. Corrected by voiding, never deleted. */
@Entity('project_payments')
@Index('IX_project_payments_invoice', ['invoiceId'])
@Index('IX_project_payments_project', ['projectId'])
export class ProjectPaymentEntity extends FinanceStamped {
  @PrimaryColumn() id!: string;
  @Column() invoiceId!: string;
  @Column('int') projectId!: number;
  @Column() date!: string;
  @Column({ ...MONEY }) amount!: number;
  @Column({ default: 'USD' }) currency!: string;
  @Column({ ...RATE, default: 1 }) fxRate!: number;
  @Column({ default: 'ach' }) method!: string; // ach | check | wire | card | cash | other
  @Column({ nullable: true }) bankRef!: string;
  @Column({ nullable: true }) txnRef!: string;
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column({ type: 'simple-json', nullable: true }) attachments!: TaskAttachment[];
  @Column({ nullable: true }) voidedAt!: string;
  @Column({ nullable: true }) voidedByName!: string;
  @Column({ ...TEXT, nullable: true }) voidReason!: string;
}

/** The audit trail: every financial change, with before and after. */
@Entity('finance_activity')
@Index('IX_finance_activity_project', ['projectId'])
export class FinanceActivityEntity {
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  @Column() entityType!: string;
  @Column() entityId!: string;
  @Column() action!: string;
  @Column({ type: 'simple-json', nullable: true }) changes!: Record<string, { from: unknown; to: unknown }> | null;
  @Column({ ...TEXT, nullable: true }) reason!: string;
  @Column({ nullable: true }) byName!: string;
  @Column({ nullable: true }) byId!: string;
  @Column() at!: string;
}

/**
 * The app-wide audit log (Oct 2026): one row per change someone saved -- who,
 * when, which record, and what changed (before / after for the main records).
 * Finance keeps its own detailed log (finance_activity); the log page reads both.
 */
@Entity('audit_events')
@Index('IX_audit_events_at', ['at'])
@Index('IX_audit_events_entity', ['entityType', 'entityId'])
export class AuditEventEntity {
  @PrimaryColumn({ type: 'nvarchar', length: 64 }) id!: string;
  @Column({ type: 'nvarchar', length: 40 }) at!: string;
  @Column({ type: 'nvarchar', length: 64, nullable: true }) userId!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) userName!: string | null;
  @Column({ type: 'nvarchar', length: 60 }) entityType!: string;
  @Column({ type: 'nvarchar', length: 100, nullable: true }) entityId!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) label!: string | null;
  @Column({ type: 'nvarchar', length: 80 }) action!: string;
  @Column({ type: 'int', nullable: true }) projectId!: number | null;
  @Column({ type: 'nvarchar', length: 10 }) method!: string;
  @Column({ type: 'nvarchar', length: 300 }) path!: string;
  @Column({ type: 'simple-json', nullable: true }) changes!: { field: string; from: string | null; to: string | null }[] | null;
}

// ------------------------------------------------------------------ financials, phase 2

/**
 * A change to the contract: priced, reviewed internally, sent to the client and
 * approved (or not). Only approved change orders move the revised contract and
 * the values of the items they touch.
 */
@Entity('change_orders')
@Index('IX_change_orders_project', ['projectId'])
@Index('UQ_change_orders_number', ['projectId', 'number'], { unique: true })
export class ChangeOrderEntity extends FinanceStamped {
  @PrimaryColumn() id!: string;
  /** Which funding source pays for it (Batch 6); empty = not assigned. */
  @Column({ type: 'nvarchar', length: 64, nullable: true }) fundingSourceId!: string | null;
  /** Where it came from when it was converted or duplicated from another special action. */
  @Column({ nullable: true }) sourceType!: string;
  @Column({ nullable: true }) sourceId!: string;
  @Column({ nullable: true }) sourceLabel!: string;
  /** What was made from it (converted to / duplicated as). */
  @Column({ type: 'simple-json', nullable: true }) derivedRefs!: DerivedRef[] | null;
  @Column('int') projectId!: number;
  /** CO-001, per project, given when the change order is created. */
  @Column() number!: string;
  @Column() title!: string;
  @Column({ ...TEXT, nullable: true }) description!: string;
  /**
   * What drives it (Oct 26 review notes): force_majeure | unknown_site | authority | procurement |
   * client_request | design_eo | builder | sub_third_party. Older rows may hold design_change,
   * unforeseen, scope_addition, scope_reduction, allowance, code_requirement or other.
   */
  @Column({ default: 'client_request' }) reason!: string;
  /** Its category, one or more of additive / deductive / zero_sum on dollar, time or scope: e.g. "additive.dollar". */
  @Column({ type: 'simple-json', nullable: true }) effects!: string[] | null;
  /** Who raised it and who approves it: internal | client | third_party. */
  @Column({ nullable: true }) originatorType!: string;
  @Column({ nullable: true }) approverType!: string;
  /** The change events (and their CORs) this owner change order (PCCO) was made from. */
  @Column({ type: 'simple-json', nullable: true }) changeEventIds!: string[] | null;
  @Column({ nullable: true }) requestedBy!: string;
  /** draft | internal_review | submitted | approved | rejected | cancelled */
  @Column({ default: 'draft' }) status!: string;
  @Column({ type: 'int', default: 0 }) scheduleImpactDays!: number;
  /** Frozen at approval; open change orders are summed live from their items. */
  @Column({ ...MONEY, nullable: true }) amount!: number | null;
  @Column({ nullable: true }) dateRequested!: string;
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column({ type: 'simple-json', nullable: true }) attachments!: TaskAttachment[];
  @Column({ nullable: true }) submittedAt!: string;
  @Column({ nullable: true }) submittedBy!: string;
  @Column({ nullable: true }) internalApprovedAt!: string;
  @Column({ nullable: true }) internalApprovedBy!: string;
  /** Who signed for the client, when, and their reference. */
  @Column({ nullable: true }) clientSigner!: string;
  @Column({ nullable: true }) clientApprovedDate!: string;
  @Column({ nullable: true }) clientReference!: string;
  @Column({ nullable: true }) approvedAt!: string;
  @Column({ nullable: true }) approvedBy!: string;
  @Column({ nullable: true }) rejectedAt!: string;
  @Column({ nullable: true }) rejectedBy!: string;
  @Column({ nullable: true }) cancelledAt!: string;
  @Column({ nullable: true }) cancelledBy!: string;
  @Column({ ...TEXT, nullable: true }) closedReason!: string;
}

/**
 * A change event (Oct 26 review notes): the field issue or request that may
 * shift cost, time or scope. It goes out as a PCO -- a request for pricing --
 * to the subs it touches; their CORs come back, are validated, held or
 * rejected, and validated ones are rolled into an owner change order (PCCO).
 * A CCD / DCD directive lets the work start before the price is agreed.
 */
@Entity('change_events')
@Index('IX_change_events_project', ['projectId'])
@Index('UQ_change_events_number', ['projectId', 'number'], { unique: true })
export class ChangeEventEntity extends FinanceStamped {
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  /** CE-001, per project. */
  @Column() number!: string;
  @Column() title!: string;
  @Column({ ...TEXT, nullable: true }) description!: string;
  /** What drives it (same list as a change order's). */
  @Column({ default: 'client_request' }) reason!: string;
  @Column({ nullable: true }) originatorType!: string;
  /** open | pricing | priced | closed | void */
  @Column({ default: 'open' }) status!: string;
  /** The PCO: when pricing was asked for, by when, and what was asked. */
  @Column({ nullable: true }) pcoSentAt!: string;
  @Column({ nullable: true }) pcoDue!: string;
  @Column({ ...TEXT, nullable: true }) pcoNote!: string;
  /** A construction / design change directive: ccd | dcd, how it was given (signature | verbal | email), by whom, when. */
  @Column({ nullable: true }) directiveType!: string;
  @Column({ nullable: true }) directiveMethod!: string;
  @Column({ nullable: true }) directiveSigner!: string;
  @Column({ nullable: true }) directiveDate!: string;
  @Column({ ...TEXT, nullable: true }) directiveNote!: string;
  @Column({ nullable: true }) directiveBy!: string;
  /** Owner change orders (PCCOs) made from it. */
  @Column({ type: 'simple-json', nullable: true }) changeOrderIds!: string[] | null;
}

/** A change order request (COR): one party's priced proposal for a change event -- ours (prime) or a sub's. */
@Entity('change_order_requests')
@Index('IX_cors_project', ['projectId'])
@Index('IX_cors_event', ['changeEventId'])
@Index('UQ_cors_number', ['projectId', 'number'], { unique: true })
export class ChangeOrderRequestEntity extends FinanceStamped {
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  @Column() changeEventId!: string;
  /** COR-001, per project. */
  @Column() number!: string;
  /** prime | sub */
  @Column({ default: 'sub' }) partyType!: string;
  /** The sub's subcontract or PO on this project, and their contractor record, when known. */
  @Column({ nullable: true }) commitmentId!: string;
  @Column({ nullable: true }) contractorId!: string;
  @Column() partyName!: string;
  @Column({ nullable: true }) partyEmail!: string;
  @Column({ ...TEXT, nullable: true }) scope!: string;
  /** Their price (our cost); null until they send it. */
  @Column({ ...MONEY, nullable: true }) amount!: number | null;
  @Column({ type: 'int', default: 0 }) scheduleImpactDays!: number;
  /** requested | submitted | validated | hold | rejected */
  @Column({ default: 'requested' }) status!: string;
  @Column({ nullable: true }) requestedAt!: string;
  @Column({ nullable: true }) submittedAt!: string;
  @Column({ nullable: true }) decidedAt!: string;
  @Column({ nullable: true }) decidedBy!: string;
  @Column({ ...TEXT, nullable: true }) decisionNote!: string;
  /** The owner change order (PCCO) it was rolled into. */
  @Column({ nullable: true }) changeOrderId!: string;
}

/**
 * A commitment change order (CCO): the change to one sub's subcontract, made
 * when the owner approves the PCCO. Only that sub sees its cost; signing it
 * adds the change to their subcontract's schedule of values.
 */
@Entity('commitment_change_orders')
@Index('IX_ccos_project', ['projectId'])
@Index('IX_ccos_pcco', ['changeOrderId'])
@Index('UQ_ccos_number', ['projectId', 'number'], { unique: true })
export class CommitmentChangeOrderEntity extends FinanceStamped {
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  /** CCO-001, per project. */
  @Column() number!: string;
  @Column() changeOrderId!: string;
  @Column() corId!: string;
  @Column({ nullable: true }) commitmentId!: string;
  @Column() partyName!: string;
  @Column({ nullable: true }) partyEmail!: string;
  @Column({ ...TEXT, nullable: true }) scope!: string;
  @Column({ ...MONEY }) amount!: number;
  @Column({ type: 'int', default: 0 }) scheduleImpactDays!: number;
  /** draft | sent | signed | void */
  @Column({ default: 'draft' }) status!: string;
  @Column({ nullable: true }) sentAt!: string;
  @Column({ nullable: true }) signedAt!: string;
  @Column({ nullable: true }) signer!: string;
  @Column({ nullable: true }) signedReference!: string;
  /** The subcontract line added when it was signed. */
  @Column({ nullable: true }) commitmentLineId!: string;
}

/** One priced change inside a change order, and the schedule-of-values item it changes. */
@Entity('change_order_items')
@Index('IX_change_order_items_co', ['changeOrderId'])
@Index('IX_change_order_items_project', ['projectId'])
export class ChangeOrderItemEntity {
  @PrimaryColumn() id!: string;
  @Column() changeOrderId!: string;
  @Column('int') projectId!: number;
  @Column('int') lineOrder!: number;
  @Column({ ...TEXT }) description!: string;
  /** phase | task | new_phase | new_task | none (raises the contract; allocated to items later) */
  @Column({ default: 'none' }) targetType!: string;
  /** The existing -- or, once approved, the newly created -- phase / task. new_task keeps its milestone in phaseId. */
  @Column({ nullable: true }) phaseId!: string;
  @Column({ nullable: true }) taskId!: string;
  /** Name of the milestone / task created on approval. */
  @Column({ nullable: true }) newName!: string;
  /** Positive adds to the contract, negative deducts. */
  @Column({ ...MONEY }) amount!: number;
  @Column({ ...MONEY, nullable: true }) cost!: number | null;
  @Column({ type: 'decimal', precision: 18, scale: 4, nullable: true, transformer: numberFrom }) quantity!: number | null;
  @Column({ nullable: true }) unit!: string;
  @Column({ ...MONEY, nullable: true }) rate!: number | null;
  @Column({ nullable: true }) csiCodeId!: string;
  @Column() createdAt!: string;
}

/** Costs incurred for the client and billed back to them, usually with a markup. Outside the contract. */
@Entity('reimbursables')
@Index('IX_reimbursables_project', ['projectId'])
@Index('UQ_reimbursables_number', ['projectId', 'number'], { unique: true })
export class ReimbursableEntity extends FinanceStamped {
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  @Column() number!: string; // RE-001
  @Column() date!: string;
  @Column({ ...TEXT }) description!: string;
  /** travel | printing | permits_fees | materials | consultants | shipping | equipment | other */
  @Column({ default: 'other' }) category!: string;
  @Column({ nullable: true }) vendor!: string;
  /** The number printed on the receipt -- checked against other expenses so one receipt isn't claimed twice. */
  @Column({ nullable: true }) receiptNumber!: string;
  @Column({ ...MONEY }) cost!: number;
  @Column({ ...PCT, default: 0 }) markupPct!: number;
  /** False: tracked as a project cost only, never billed. */
  @Column({ default: true }) billable!: boolean;
  @Column({ default: false }) taxable!: boolean;
  @Column({ nullable: true }) phaseId!: string;
  @Column({ nullable: true }) csiCodeId!: string;
  /** submitted | approved | rejected | billed */
  @Column({ default: 'submitted' }) status!: string;
  @Column({ nullable: true }) submittedBy!: string;
  @Column({ nullable: true }) approvedAt!: string;
  @Column({ nullable: true }) approvedBy!: string;
  @Column({ nullable: true }) rejectedAt!: string;
  @Column({ nullable: true }) rejectedBy!: string;
  @Column({ ...TEXT, nullable: true }) rejectedReason!: string;
  /** The issued invoice it was billed on. */
  @Column({ nullable: true }) invoiceId!: string;
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column({ type: 'simple-json', nullable: true }) attachments!: TaskAttachment[];
}

/** A request to pay back retention held -- for the whole project, a milestone or a task. */
@Entity('retention_releases')
@Index('IX_retention_releases_project', ['projectId'])
@Index('UQ_retention_releases_number', ['projectId', 'number'], { unique: true })
export class RetentionReleaseEntity extends FinanceStamped {
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  @Column() number!: string; // RR-001
  /** project | phase | task */
  @Column({ default: 'project' }) scope!: string;
  @Column({ nullable: true }) targetId!: string;
  @Column({ ...MONEY }) amount!: number;
  /** substantial_completion | final_completion | milestone_accepted | partial | other */
  @Column({ default: 'substantial_completion' }) reason!: string;
  @Column({ ...TEXT, nullable: true }) notes!: string;
  /** requested | approved | rejected | billed | cancelled */
  @Column({ default: 'requested' }) status!: string;
  @Column({ nullable: true }) requestedBy!: string;
  @Column({ nullable: true }) approvedAt!: string;
  @Column({ nullable: true }) approvedBy!: string;
  @Column({ nullable: true }) rejectedAt!: string;
  @Column({ nullable: true }) rejectedBy!: string;
  @Column({ ...TEXT, nullable: true }) closedReason!: string;
  /** The invoice (draft or issued) billing the release. */
  @Column({ nullable: true }) invoiceId!: string;
}

/** Every decision on a financial record: who approved, rejected, submitted or signed, when and why. */
@Entity('financial_approvals')
@Index('IX_financial_approvals_project', ['projectId'])
@Index('IX_financial_approvals_entity', ['entityId'])
export class FinancialApprovalEntity {
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  /** change_order | reimbursable | retention_release | invoice | credit_note | progress */
  @Column() entityType!: string;
  @Column() entityId!: string;
  /** submitted | internal_approved | client_approved | approved | rejected | cancelled | returned | issued | requested */
  @Column() decision!: string;
  @Column({ ...TEXT, nullable: true }) comment!: string;
  /** For client approvals: who signed. */
  @Column({ nullable: true }) signer!: string;
  @Column({ ...MONEY, nullable: true }) amount!: number | null;
  @Column({ nullable: true }) byName!: string;
  @Column({ nullable: true }) byId!: string;
  @Column() at!: string;
}

// ------------------------------------------------------------------ financials, phase 3: job cost

/** The cost budget, line by line: a cost code (and optionally the milestone or task it serves). */
@Entity('cost_budget_lines')
@Index('IX_cost_budget_lines_project', ['projectId'])
export class CostBudgetLineEntity extends FinanceStamped {
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  /** Null: not yet assigned to a cost code. */
  @Column({ nullable: true }) csiCodeId!: string;
  @Column({ nullable: true }) phaseId!: string;
  @Column({ nullable: true }) taskId!: string;
  @Column({ ...TEXT, nullable: true }) description!: string;
  @Column({ ...MONEY }) amount!: number;
  @Column({ ...TEXT, nullable: true }) notes!: string;
}

/** A subcontract or purchase order: cost the project is committed to before it's billed. */
@Entity('commitments')
@Index('IX_commitments_project', ['projectId'])
@Index('UQ_commitments_number', ['projectId', 'number'], { unique: true })
export class CommitmentEntity extends FinanceStamped {
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  /** SC-001 for subcontracts, PO-001 for purchase orders and service agreements. */
  /** Retention held on each sub invoice (Batch 6); empty = 10%. */
  @Column({ type: 'decimal', precision: 7, scale: 4, nullable: true, transformer: { to: (v: unknown) => v, from: (v: unknown) => (v == null ? null : Number(v)) } }) retentionPct!: number | null;
  /** When the retention held was paid out, and the payment reference. */
  @Column({ type: 'nvarchar', length: 20, nullable: true }) retentionPaidDate!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) retentionPaymentRef!: string | null;
  /** Dec 29: who approves and pays the sub's invoices (the client's link goes here). Set by staff, never by the sub. */
  @Column({ type: 'nvarchar', length: 200, nullable: true }) approverName!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) approverEmail!: string | null;
  @Column() number!: string;
  /** subcontract | purchase_order | service */
  @Column({ default: 'subcontract' }) type!: string;
  /** Nov 23 (Edward p30): the building it's for (projects.structures key) when the job was set up per building. */
  @Column({ type: 'nvarchar', length: 60, nullable: true }) structureKey!: string | null;
  @Column({ nullable: true }) contractorId!: string;
  @Column() vendorName!: string;
  @Column() title!: string;
  @Column({ ...TEXT, nullable: true }) scope!: string;
  /** draft | approved | closed | void */
  @Column({ default: 'draft' }) status!: string;
  @Column({ nullable: true }) dateIssued!: string;
  @Column({ nullable: true }) approvedAt!: string;
  @Column({ nullable: true }) approvedBy!: string;
  @Column({ nullable: true }) closedAt!: string;
  @Column({ nullable: true }) closedBy!: string;
  @Column({ ...TEXT, nullable: true }) closedReason!: string;
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column({ type: 'simple-json', nullable: true }) attachments!: TaskAttachment[];
  /** Documents the subcontractor can see in their portal (specs, drawings, the signed agreement). Internal attachments stay internal. */
  @Column({ type: 'simple-json', nullable: true }) sharedAttachments!: TaskAttachment[];
}

@Entity('commitment_lines')
@Index('IX_commitment_lines_commitment', ['commitmentId'])
@Index('IX_commitment_lines_project', ['projectId'])
export class CommitmentLineEntity {
  @PrimaryColumn() id!: string;
  @Column() commitmentId!: string;
  @Column('int') projectId!: number;
  @Column('int') lineOrder!: number;
  @Column({ ...TEXT }) description!: string;
  @Column({ nullable: true }) csiCodeId!: string;
  @Column({ nullable: true }) phaseId!: string;
  @Column({ nullable: true }) taskId!: string;
  @Column({ ...MONEY }) amount!: number;
}

/**
 * An estimate a subcontractor sent us (or was asked for): the project, trade,
 * amount and whether they got the job. Kept on the sub's record so the team can
 * see who has bid several times without an award.
 */
@Entity('contractor_bids')
@Index('IX_contractor_bids_contractor', ['contractorId'])
export class ContractorBidEntity {
  @PrimaryColumn() id!: string;
  @Column() contractorId!: string;
  @Column({ type: 'int', nullable: true }) projectId!: number | null;
  /** The job's name -- typed for one not in Origami, or copied from the project. */
  @Column({ nullable: true }) projectName!: string;
  @Column({ nullable: true }) tradeId!: string;
  @Column({ ...TEXT, nullable: true }) scope!: string;
  @Column() dateReceived!: string;
  @Column({ ...MONEY, nullable: true }) amount!: number | null;
  /** invited | interested | pending | awarded | not_awarded | withdrawn | declined */
  @Column({ default: 'pending' }) outcome!: string;
  /** When the RFP closes (bids due); drives the contact's responsiveness alerts. */
  @Column({ type: 'nvarchar', length: 10, nullable: true }) dueDate!: string | null;
  @Column({ nullable: true }) outcomeDate!: string;
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column({ nullable: true }) createdByName!: string;
  @Column() createdAt!: string;
  @Column({ nullable: true }) updatedAt!: string;
}

/**
 * K10 (Nov 13): a sub bid package -- chosen scopes of an estimate sent to
 * subs for pricing. `content` is a snapshot made when the package is created,
 * built from an allow-list (scope and line text, CSI codes, inclusions /
 * exclusions): never our costs, markup or prices. Line keys are the line's
 * originId (or id), so a bid can be applied to a later draft revision.
 */
@Entity('bid_packages')
export class BidPackageEntity {
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  @Column() estimateId!: string;
  /** The estimate's number (EST-001): bids are applied to its current draft revision. */
  @Column({ type: 'nvarchar', length: 40 }) estimateNumber!: string;
  @Column({ type: 'nvarchar', length: 20 }) number!: string;
  @Column({ type: 'nvarchar', length: 300 }) title!: string;
  @Column({ type: 'simple-json' }) content!: { scopes: { key: string; title: string; csi: string | null; lines: { key: string; description: string }[]; notes: { kind: string; text: string }[] }[] };
  @Column({ type: 'nvarchar', length: 10, nullable: true }) dueDate!: string | null;
  @Column({ ...TEXT, nullable: true }) notes!: string | null;
  /** Nov 19 (Edward): bid instructions, and a site visit subs can come to. */
  @Column({ ...TEXT, nullable: true }) instructions!: string | null;
  @Column({ type: 'simple-json', nullable: true }) siteVisit!: { date: string; time?: string | null; place?: string | null; note?: string | null } | null;
  /** draft | out | closed */
  @Column({ default: 'draft' }) status!: string;
  @Column() createdAt!: string;
  @Column({ nullable: true }) createdBy!: string;
  @Column({ nullable: true }) updatedAt!: string;
}

/** K10: one sub asked to price a bid package; their price, per line and/or in total. */
@Entity('bid_invites')
export class BidInviteEntity {
  @PrimaryColumn() id!: string;
  @Column() packageId!: string;
  @Column('int') projectId!: number;
  @Column() contractorId!: string;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) vendorName!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) email!: string | null;
  /** The matching row on the Contractors page (contractor_bids). */
  @Column({ type: 'nvarchar', length: 60, nullable: true }) contractorBidId!: string | null;
  /** invited | viewed | submitted | declined | awarded | not_awarded */
  @Column({ default: 'invited' }) status!: string;
  @Column({ ...MONEY, nullable: true }) total!: number | null;
  @Column({ type: 'simple-json', nullable: true }) lineAmounts!: Record<string, number> | null;
  @Column({ ...TEXT, nullable: true }) notes!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) sentAt!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) viewedAt!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) submittedAt!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) decidedAt!: string | null;
  /** Nov 19: "I'll attend" the site visit; and the sub's questions, each answered to them only. */
  @Column({ type: 'bit', nullable: true }) attending!: boolean | null;
  @Column({ type: 'simple-json', nullable: true }) questions!: { id: string; text: string; at: string; answer?: string | null; answeredAt?: string | null; answeredBy?: string | null }[] | null;
  @Column() createdAt!: string;
}

/** A cost incurred: a vendor bill, subcontractor invoice, material or equipment charge. Labor and reimbursables are counted from their own records. */
@Entity('cost_entries')
@Index('IX_cost_entries_project', ['projectId'])
@Index('IX_cost_entries_commitment', ['commitmentId'])
export class CostEntryEntity extends FinanceStamped {
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  @Column() date!: string;
  @Column({ nullable: true }) dueDate!: string;
  /** vendor_bill | subcontract_invoice | material | equipment | other */
  @Column({ default: 'vendor_bill' }) type!: string;
  @Column({ nullable: true }) contractorId!: string;
  @Column({ nullable: true }) vendorName!: string;
  /** The vendor's bill / invoice number. */
  @Column({ nullable: true }) reference!: string;
  @Column({ nullable: true }) commitmentId!: string;
  @Column({ nullable: true }) csiCodeId!: string;
  @Column({ nullable: true }) phaseId!: string;
  @Column({ nullable: true }) taskId!: string;
  @Column({ ...TEXT }) description!: string;
  @Column({ ...MONEY }) amount!: number;
  /** recorded | approved | paid | void */
  @Column({ default: 'recorded' }) status!: string;
  @Column({ nullable: true }) approvedBy!: string;
  @Column({ nullable: true }) approvedAt!: string;
  @Column({ nullable: true }) paidDate!: string;
  @Column({ nullable: true }) paymentRef!: string;
  @Column({ ...TEXT, nullable: true }) voidReason!: string;
  @Column({ ...TEXT, nullable: true }) notes!: string;
  @Column({ type: 'simple-json', nullable: true }) attachments!: TaskAttachment[];
  /** 'portal' when the subcontractor submitted it themselves. */
  @Column({ nullable: true }) source!: string;
  /** Lines submitted together as one invoice share a batch. */
  @Column({ nullable: true }) batchId!: string;
  /** Dec 29: the subcontract line (milestone / sub-milestone) an invoice line bills against. */
  @Column({ type: 'nvarchar', length: 64, nullable: true }) commitmentLineId!: string | null;
  @Column({ nullable: true }) submittedByUserId!: string;
}

/** A cost code's forecast at completion, when the team knows better than budget-or-spend. */
@Entity('cost_forecasts')
@Index('IX_cost_forecasts_project', ['projectId'])
export class CostForecastEntity extends FinanceStamped {
  /** `${projectId}:${csiCodeId || 'none'}` */
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  @Column({ nullable: true }) csiCodeId!: string;
  @Column({ ...MONEY }) eac!: number;
  @Column({ ...TEXT, nullable: true }) note!: string;
}

/** A drawing / file in the File Room an RFI points at. */
/** A drawing an RFI points at -- and, when made from a markup, that markup (opens the drawing at it). */
export interface RfiDrawingRef { fileId: string; name: string; markupId?: string; page?: number }
/** Someone an RFI goes to or is copied to -- a People contact, a staff member, or just a name and email. */
export interface RfiContact { name: string; email?: string; company?: string; personId?: number }
export interface RfiEvent { at: string; by: string; action: string; note?: string }
/** Nov 27 (Weekly Sync): a note or update on an RFI, with photos / files / sketches -- in line, like a task's activity. */
export interface RfiNote { id: string; at: string; by: string; byId?: string | null; text: string; attachmentIds?: string[] }

/**
 * A Request for Information: a question to the architect / engineer / owner
 * that needs a written answer before work can go on. Numbered per project
 * (RFI-001), sent by email with a PDF copy, answered, then closed; cost or
 * schedule impact can turn into a change order.
 */
@Entity('rfis')
@Index('UQ_rfis_number', ['projectId', 'number'], { unique: true })
@Index('IX_rfis_project', ['projectId'])
export class RfiEntity {
  @PrimaryColumn() id!: string;
  /** Where it came from when it was converted or duplicated from another special action. */
  @Column({ nullable: true }) sourceType!: string;
  @Column({ nullable: true }) sourceId!: string;
  @Column({ nullable: true }) sourceLabel!: string;
  /** What was made from it (converted to / duplicated as). */
  @Column({ type: 'simple-json', nullable: true }) derivedRefs!: DerivedRef[] | null;
  @Column('int') projectId!: number;
  @Column() number!: string;
  @Column() subject!: string;
  /** draft | open | answered | closed | void */
  /** Its CSI code (Nov 3 sync: track an issue from the drawing through change orders to the contract). */
  @Column({ type: 'nvarchar', length: 40, nullable: true }) csiCodeId!: string | null;
  @Column() status!: string;
  @Column({ nullable: true }) priority!: string;
  @Column({ ...TEXT, nullable: true }) question!: string;
  /** The contractor's proposed answer, if any -- speeds up the reply. */
  @Column({ ...TEXT, nullable: true }) suggestion!: string;
  @Column({ nullable: true }) discipline!: string;
  @Column({ nullable: true }) specSection!: string;
  /** Sheet / detail as written on the drawings, e.g. "A-201, detail 5". */
  @Column({ nullable: true }) drawingRef!: string;
  @Column({ type: 'simple-json', nullable: true }) drawings!: RfiDrawingRef[] | null;
  @Column({ type: 'simple-json', nullable: true }) to!: RfiContact | null;
  @Column({ type: 'simple-json', nullable: true }) cc!: RfiContact[] | null;
  /** Staff member who owns it internally (chases the answer, closes it). */
  @Column({ nullable: true }) ownerId!: string;
  @Column({ nullable: true }) ownerName!: string;
  @Column({ nullable: true }) dateSent!: string;
  @Column({ nullable: true }) dateDue!: string;
  @Column({ nullable: true }) dateAnswered!: string;
  @Column({ nullable: true }) dateClosed!: string;
  @Column({ ...TEXT, nullable: true }) answer!: string;
  @Column({ nullable: true }) answeredBy!: string;
  /** none | yes | tbd */
  @Column({ nullable: true }) costImpact!: string;
  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true, transformer: { to: (v: any) => v, from: (v: any) => (v == null ? null : Number(v)) } }) costAmount!: number | null;
  @Column({ nullable: true }) scheduleImpact!: string;
  @Column('int', { nullable: true }) scheduleDays!: number | null;
  @Column({ nullable: true }) changeOrderId!: string;
  @Column({ nullable: true }) changeOrderNumber!: string;
  /** The task it was converted from, if any. */
  @Column({ nullable: true }) sourceTaskId!: string;
  @Column({ nullable: true }) sourceTaskType!: string;
  @Column({ type: 'simple-json', nullable: true }) attachments!: TaskAttachment[] | null;
  @Column({ type: 'simple-json', nullable: true }) history!: RfiEvent[] | null;
  /** Nov 27: notes & updates, in line with their photos. */
  @Column({ type: 'simple-json', nullable: true }) notes!: RfiNote[] | null;
  /** Nov 27: the short label (≤ 25 characters) shown with the number -- "RFI-012 · Toilet change". */
  @Column({ type: 'nvarchar', length: 40, nullable: true }) shortLabel!: string | null;
  /** Dec 4: private until published -- only its maker and owner see it; asking to publish shows it to admins and principals. */
  @Column({ type: 'bit', nullable: true }) isPrivate!: boolean | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) publishRequestedAt!: string | null;
  @Column({ type: 'nvarchar', length: 120, nullable: true }) publishRequestedBy!: string | null;
  @Column({ type: 'nvarchar', length: 64, nullable: true }) createdById!: string | null;
  @Column({ ...TEXT, nullable: true }) voidReason!: string;
  @Column() createdAt!: string;
  @Column({ nullable: true }) createdBy!: string;
  @Column({ nullable: true }) updatedAt!: string;
  @Column({ nullable: true }) updatedBy!: string;
}

/** A file on a lead, tagged with the pipeline stage it was added in (Site Visit photos, the survey, the client's plans). */
export type LeadAttachment = TaskAttachment & { stage?: string; stageName?: string; note?: string };

/**
 * A lead's files -- kept apart from the lead row itself, so saving the lead
 * form (which sends the whole record) can never drop a file added meanwhile.
 * Keyed by the lead / deal id (PL-...).
 */
@Entity('lead_files')
export class LeadFilesEntity {
  @PrimaryColumn() leadId!: string;
  @Column({ type: 'simple-json', nullable: true }) attachments!: LeadAttachment[] | null;
  @Column({ nullable: true }) updatedAt!: string;
  // The client's upload link (welcome email): a new email or "turn off" changes
  // the nonce, so any older link stops working.
  @Column({ nullable: true }) uploadNonce!: string;
  @Column({ type: 'simple-json', nullable: true }) uploadItems!: string[] | null;
  @Column({ nullable: true }) uploadExpiresAt!: string;
  @Column({ nullable: true }) welcomeSentAt!: string;
  @Column({ nullable: true }) welcomeSentTo!: string;
  @Column({ nullable: true }) welcomeSentBy!: string;
  @Column({ nullable: true }) welcomeSentById!: string;
}

/**
 * The shared bank of custom tags (Oct 30 sync): a tag anyone types on a task
 * joins it, so it's offered everywhere and can be filtered on. The seven
 * standard tags (task.types ACTION_TAGS) aren't stored here. Admins rename,
 * merge or delete custom tags in Settings -> Tags.
 */
@Entity('tag_bank')
export class TagEntity {
  /** The tag in lower case, for matching ("astrid private"). */
  @PrimaryColumn({ type: 'nvarchar', length: 80 }) key!: string;
  /** As first typed ("Astrid private"). */
  @Column({ type: 'nvarchar', length: 80 }) name!: string;
  @Column({ type: 'nvarchar', length: 120, nullable: true }) createdBy!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) createdAt!: string | null;
}

// ================================================================== estimates (financial tab, Nov 4)
// The prime contract estimate, built like the team's spreadsheet: scopes (one CSI
// code each) with lines, the subcontractor and markup columns beside them, and
// General Requirements, profit and contingency below the line. The maths is in
// finance/estimate.calc.ts. A sent estimate is frozen as a revision; one is accepted.

/** One custom column someone added (or a built-in one hidden or moved). */
export interface EstimateColumn {
  key: string;
  label: string;
  /** text | number | money | pct | date | choice | checkbox | formula */
  type: string;
  table: 'lines' | 'gr';
  formula?: string;
  choices?: string[];
  width?: number;
  hidden?: boolean;
  /** Custom columns are internal-only unless switched on. */
  showClient?: boolean;
  showSub?: boolean;
  builtIn?: boolean;
  /** The column group it sits under (prime | precon | sub | markup | notes). */
  band?: string;
}
export interface EstimateCashFlowTerms { mobilizationPct?: number; lineStartPct?: number; progress?: 'weekly' | 'biweekly' | 'monthly' | 'four' | 'startEnd'; start?: string; retainagePct?: number }
export interface EstimatePayment { id: string; label: string; mode: 'pct' | 'amt'; value: number; trigger?: string }
export interface EstimateAreas { total?: number; /** Nov 28 deck: General Liability as $ per square foot. */ glPerSqft?: number; /** Nov 28 deck: the square-foot comparative estimate's $ per square foot. */ comparePerSf?: number; demolish?: number; footprint?: number; built?: number; conditioned?: number; roof?: number; hardscape?: number; landscape?: number }

@Entity('estimates')
@Index('IX_estimates_project', ['projectId'])
export class EstimateEntity extends FinanceStamped {
  @PrimaryColumn() id!: string;
  @Column('int') projectId!: number;
  /** Nov 19 (Edward): marked valid in Estimating -- shown in Financials -> Precon (several can be). */
  @Column({ default: false }) valid!: boolean;
  /**
   * A named company template ("Bathroom remodel"): projectId 0, never sent.
   * A new estimate can start from a template or from any other estimate.
   */
  @Column({ default: false }) isTemplate!: boolean;
  /** The company default: a blank estimate starts with its columns, GR lines, percentages, payments and letter text. */
  @Column({ default: false }) isDefaultTemplate!: boolean;
  /** EST-001; revisions keep the number and count up `rev`. */
  @Column() number!: string;
  @Column({ type: 'int', default: 1 }) rev!: number;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) title!: string | null;
  /** draft | sent | accepted | superseded */
  @Column({ default: 'draft' }) status!: string;
  /** The revision this one was copied from. */
  @Column({ type: 'nvarchar', length: 60, nullable: true }) revisionOf!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) frozenAt!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) sentAt!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) acceptedAt!: string | null;
  @Column({ type: 'nvarchar', length: 120, nullable: true }) acceptedBy!: string | null;
  /** K8 (Nov 13): who it was emailed to and by, and the client's signature when they accept it online. */
  @Column({ type: 'nvarchar', length: 300, nullable: true }) sentTo!: string | null;
  @Column({ type: 'nvarchar', length: 60, nullable: true }) sentById!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) signedName!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) signedEmail!: string | null;
  @Column({ type: 'nvarchar', length: 'MAX', nullable: true }) signatureImage!: string | null;
  @Column({ type: 'nvarchar', length: 80, nullable: true }) signedIp!: string | null;
  @Column({ type: 'nvarchar', length: 60, nullable: true }) signedFileId!: string | null;
  /** K9: "Set up the job" -- when, by whom, and what each step made (contract, budget, subcontracts, milestones). */
  @Column({ type: 'nvarchar', length: 40, nullable: true }) setupAt!: string | null;
  @Column({ type: 'nvarchar', length: 120, nullable: true }) setupBy!: string | null;
  @Column({ type: 'simple-json', nullable: true }) setupRefs!: Record<string, any> | null;
  @Column({ ...PCT, default: 17 }) grPct!: number;
  @Column({ ...PCT, default: 12 }) profitPct!: number;
  @Column({ ...PCT, default: 5 }) contingencyPct!: number;
  /** General Liability rate % of (subtotal + GR), F20 (Nov 13). Null = off; older estimates keep a GL line in GR instead. */
  @Column({ ...PCT, nullable: true }) glPct!: number | null;
  /** "Show detail costs in prime?": GR lines on the client's copy, or only the GR total. */
  @Column({ default: true }) showGrDetail!: boolean;
  @Column({ ...MONEY, nullable: true }) discount!: number | null;
  @Column({ default: false }) showDiscount!: boolean;
  @Column({ ...MONEY, nullable: true }) designCost!: number | null;
  @Column({ default: false }) showDesignCost!: boolean;
  @Column({ type: 'nvarchar', length: 20, nullable: true }) estimateDate!: string | null;
  @Column({ type: 'nvarchar', length: 60, nullable: true }) preparedById!: string | null;
  @Column({ type: 'nvarchar', length: 60, nullable: true }) reviewedById!: string | null;
  @Column({ ...TEXT, nullable: true }) intro!: string | null;
  @Column({ ...TEXT, nullable: true }) descriptionOfWork!: string | null;
  @Column({ ...TEXT, nullable: true }) terms!: string | null;
  @Column({ ...TEXT, nullable: true }) closing!: string | null;
  @Column({ ...TEXT, nullable: true }) additionalNotes!: string | null;
  @Column({ type: 'simple-json', nullable: true }) areas!: EstimateAreas | null;
  @Column({ type: 'simple-json', nullable: true }) columns!: EstimateColumn[] | null;
  @Column({ type: 'simple-json', nullable: true }) payments!: EstimatePayment[] | null;
  /** Nov 28 deck (slides 40, 43): how it is invoiced, for the cash flow model and the payment terms. */
  @Column({ type: 'simple-json', nullable: true }) cashFlow!: EstimateCashFlowTerms | null;
  /**
   * Nov 23 (Edward p30, the roll-up): which building of the project this
   * estimate prices (projects.structures key, e.g. Main house / ADU) and who
   * pays for it (a funding source, e.g. the bank loan or owner cash). Kept on
   * every revision of the number; null = the whole project / not set.
   */
  @Column({ type: 'nvarchar', length: 60, nullable: true }) structureKey!: string | null;
  @Column({ type: 'nvarchar', length: 60, nullable: true }) fundingSourceId!: string | null;
}

@Entity('estimate_scopes')
@Index('IX_estimate_scopes_estimate', ['estimateId'])
export class EstimateScopeEntity {
  @PrimaryColumn() id!: string;
  @Column() estimateId!: string;
  /** The row this was copied from in an earlier revision (kept across revisions, for Compare; Nov 13). */
  @Column({ type: 'nvarchar', length: 60, nullable: true }) originId!: string | null;
  @Column('int') projectId!: number;
  @Column('int') scopeOrder!: number;
  @Column({ type: 'nvarchar', length: 60, nullable: true }) csiCodeId!: string | null;
  @Column({ type: 'nvarchar', length: 300, nullable: true }) title!: string | null;
  /** Precon range multiplier (1.15 = 15% higher end). */
  @Column({ type: 'decimal', precision: 9, scale: 4, nullable: true, transformer: numberFrom }) factor!: number | null;
  @Column({ ...TEXT, nullable: true }) privateNotes!: string | null;
  @Column({ default: false }) collapsed!: boolean;
  @Column({ type: 'simple-json', nullable: true }) custom!: Record<string, unknown> | null;
}

@Entity('estimate_lines')
@Index('IX_estimate_lines_estimate', ['estimateId'])
export class EstimateLineEntity {
  @PrimaryColumn() id!: string;
  @Column() estimateId!: string;
  /** The row this was copied from in an earlier revision (kept across revisions, for Compare; Nov 13). */
  @Column({ type: 'nvarchar', length: 60, nullable: true }) originId!: string | null;
  @Column('int') projectId!: number;
  @Column() scopeId!: string;
  @Column('int') lineOrder!: number;
  @Column({ type: 'int', default: 0 }) indent!: number;
  /**
   * item (a priced line) | details | inclusion | exclusion | assumption. The notes
   * are rows in the same table and numbering as the items (2.07 << Details,
   * 2.08 << Inclusions ...); there can be several of each, and a row can be
   * typed or a canned statement for the scope's CSI code. Notes carry no money.
   */
  @Column({ type: 'nvarchar', length: 20, default: 'item' }) kind!: string;
  /** For notes: the canned statement it came from, if any. */
  @Column({ type: 'nvarchar', length: 60, nullable: true }) statementId!: string | null;
  @Column({ ...TEXT, nullable: true }) description!: string | null;
  /** Rough Labor, Rough Materials, Finish Labor, Finish Materials, Equipment. */
  @Column({ type: 'simple-json', nullable: true }) costTypes!: string[] | null;
  /** fc | tm | nte | allowance | ofci | nis */
  @Column({ default: 'fc' }) pricing!: string;
  /** The sub's own pricing type (the subcontractor columns' FC / T&M / ... boxes); null = same as the prime line. */
  @Column({ type: 'nvarchar', length: 20, nullable: true }) subPricing!: string | null;
  /** sub_used | sub_required | self_perform | ofci | sub_procures | prime_procures | designer_procures | not_in_scope (Nov 13; older rows may still hold subcontract | owner | contract_required | other until mapped) */
  @Column({ type: 'nvarchar', length: 40, nullable: true }) strategy!: string | null;
  @Column({ type: 'nvarchar', length: 60, nullable: true }) contractorId!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) subName!: string | null;
  @Column({ type: 'int', nullable: true }) durationDays!: number | null;
  @Column({ type: 'nvarchar', length: 20, nullable: true }) startDate!: string | null;
  /** Quantity, unit (SF, LF, EA, LS...) and unit cost (Nov 13): when quantity and unit cost are filled, quantity × unit cost is the sub cost (F21). */
  @Column({ type: 'decimal', precision: 14, scale: 4, nullable: true, transformer: numberFrom }) qty!: number | null;
  @Column({ type: 'nvarchar', length: 20, nullable: true }) unit!: string | null;
  @Column({ ...MONEY, nullable: true }) unitCost!: number | null;
  @Column({ ...MONEY, default: 0 }) cost!: number;
  /** amt (markup typed in dollars) | pct */
  @Column({ default: 'amt' }) markupMode!: string;
  @Column({ ...MONEY, default: 0 }) markupAmt!: number;
  @Column({ ...PCT, nullable: true }) markupPct!: number | null;
  /** The sub's wording for the line; it fills the prime description until someone edits that. */
  @Column({ ...TEXT, nullable: true }) subNotes!: string | null;
  @Column({ ...TEXT, nullable: true }) privateNotes!: string | null;
  @Column({ type: 'simple-json', nullable: true }) custom!: Record<string, unknown> | null;
  /** Nov 28 deck: the line's Detail calculator (labor and material rows); when used, its total is the Sub cost. */
  @Column({ type: 'simple-json', nullable: true }) detailCalc!: unknown | null;
}

@Entity('estimate_gr_lines')
@Index('IX_estimate_gr_lines_estimate', ['estimateId'])
export class EstimateGrLineEntity {
  @PrimaryColumn() id!: string;
  @Column() estimateId!: string;
  @Column('int') projectId!: number;
  @Column('int') lineOrder!: number;
  @Column({ type: 'nvarchar', length: 300 }) title!: string;
  @Column({ default: true }) included!: boolean;
  @Column({ ...MONEY, default: 0 }) base!: number;
  /** LS | Monthly | Weekly | Each | ... */
  @Column({ type: 'nvarchar', length: 40, default: 'LS' }) unit!: string;
  @Column({ type: 'decimal', precision: 12, scale: 4, default: 1, transformer: numberFrom }) qty!: number;
  @Column({ ...TEXT, nullable: true }) notes!: string | null;
  @Column({ type: 'simple-json', nullable: true }) custom!: Record<string, unknown> | null;
}

/**
 * Standard statements for estimate scopes (financial tab): canned Details,
 * Inclusions, Exclusions and Assumptions & Clarifications, kept per CSI code
 * (or for every scope when no code is set) and picked into a scope's note rows.
 */
@Entity('estimate_statements')
@Index('IX_estimate_statements_csi', ['csiCodeId'])
export class EstimateStatementEntity {
  @PrimaryColumn() id!: string;
  /** Null: offered on every scope. */
  @Column({ type: 'nvarchar', length: 60, nullable: true }) csiCodeId!: string | null;
  /** details | inclusion | exclusion | assumption */
  @Column({ type: 'nvarchar', length: 20 }) kind!: string;
  @Column({ ...TEXT }) text!: string;
  @Column({ type: 'int', default: 0 }) sortOrder!: number;
  @Column({ default: true }) active!: boolean;
  @Column({ type: 'nvarchar', length: 40 }) createdAt!: string;
  @Column({ type: 'nvarchar', length: 120, nullable: true }) createdBy!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) updatedAt!: string | null;
  @Column({ type: 'nvarchar', length: 120, nullable: true }) updatedBy!: string | null;
}

/**
 * A Gmail thread linked to a lead, project or task (Nov 13 sync): by hand,
 * by a #tag in the mail, or because a lead wrote it. Keeps a copy of the
 * messages so people who can see the record can read it.
 */
@Entity('email_links')
export class EmailLinkEntity {
  @PrimaryColumn({ type: 'nvarchar', length: 64 }) id!: string;
  @Column({ type: 'nvarchar', length: 64 }) threadId!: string;
  /** Whose mailbox it is in. */
  @Column({ type: 'nvarchar', length: 64 }) ownerId!: string;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) ownerName!: string | null;
  /** lead | project | task */
  @Column({ type: 'nvarchar', length: 12 }) entityType!: string;
  @Column({ type: 'nvarchar', length: 80 }) entityId!: string;
  @Column({ type: 'nvarchar', length: 300, nullable: true }) label!: string | null;
  @Column({ type: 'nvarchar', length: 500, nullable: true }) subject!: string | null;
  @Column({ type: 'simple-json', nullable: true }) messages!: { from: string; to: string; date: string; subject: string; text: string; attachments: string[] }[] | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) lastAt!: string | null;
  /** Linked by a #tag or a lead's address rather than by hand. */
  @Column({ type: 'bit', default: false }) auto!: boolean;
  @Column({ type: 'nvarchar', length: 40 }) createdAt!: string;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) updatedAt!: string | null;
}

/** An email template for My Mail (Batch 6): shared (ownerId empty, made by administrators) or one person's own. */
@Entity('mail_templates')
export class MailTemplateEntity {
  @PrimaryColumn({ type: 'nvarchar', length: 64 }) id!: string;
  @Column({ type: 'nvarchar', length: 200 }) name!: string;
  @Column({ type: 'nvarchar', length: 500, nullable: true }) subject!: string | null;
  @Column({ type: 'nvarchar', length: 'MAX' }) html!: string;
  /** Empty = shared with everyone. */
  @Column({ type: 'nvarchar', length: 64, nullable: true }) ownerId!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) ownerName!: string | null;
  @Column({ type: 'nvarchar', length: 40 }) updatedAt!: string;
}

/**
 * An email sent from My Mail with open tracking (Batch 6): the tiny image's
 * id (random, unguessable), the Gmail message, and each time it was loaded.
 */
@Entity('mail_sends')
export class MailSendEntity {
  @PrimaryColumn({ type: 'nvarchar', length: 64 }) id!: string;
  @Column({ type: 'nvarchar', length: 64 }) ownerId!: string;
  @Column({ type: 'nvarchar', length: 64, nullable: true }) gmailId!: string | null;
  @Column({ type: 'nvarchar', length: 64, nullable: true }) threadId!: string | null;
  @Column({ type: 'nvarchar', length: 500, nullable: true }) to!: string | null;
  @Column({ type: 'nvarchar', length: 500, nullable: true }) subject!: string | null;
  @Column({ type: 'nvarchar', length: 40 }) sentAt!: string;
  @Column({ type: 'simple-json', nullable: true }) opens!: string[] | null;
}

/** A sub's invoice (Batch 6): the header over the cost lines they billed together (id = their batchId), with its retention. */
@Entity('sub_invoices')
export class SubInvoiceEntity {
  @PrimaryColumn({ type: 'nvarchar', length: 64 }) id!: string;
  @Column('int') projectId!: number;
  @Column({ type: 'nvarchar', length: 64 }) commitmentId!: string;
  @Column({ type: 'nvarchar', length: 64 }) contractorId!: string;
  @Column({ type: 'nvarchar', length: 120, nullable: true }) reference!: string | null;
  @Column({ type: 'decimal', precision: 7, scale: 4, transformer: { to: (v: unknown) => v, from: (v: unknown) => Number(v) } }) retentionPct!: number;
  @Column({ type: 'nvarchar', length: 40 }) createdAt!: string;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) updatedAt!: string | null;
  // Dec 29: one invoice per sub bill. status empty = an older portal batch (its state read off its lines).
  /** draft | sent | changes_requested | approved | payment_sent | paid */
  @Column({ type: 'nvarchar', length: 30, nullable: true }) status!: string | null;
  @Column({ type: 'nvarchar', length: 20, nullable: true }) issueDate!: string | null;
  @Column({ type: 'nvarchar', length: 20, nullable: true }) dueDate!: string | null;
  @Column({ type: 'nvarchar', length: 'MAX', nullable: true }) notes!: string | null;
  /** The general comment of the latest "Return for changes". */
  @Column({ type: 'nvarchar', length: 'MAX', nullable: true }) returnComment!: string | null;
  @Column({ type: 'nvarchar', length: 20, nullable: true }) paymentDate!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) paymentMethod!: string | null;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) paymentRef!: string | null;
  /** sub_invoice_files id of the proof of payment. */
  @Column({ type: 'nvarchar', length: 64, nullable: true }) proofFileId!: string | null;
  /** Changes on each send, so links sent before stop working. */
  @Column({ type: 'nvarchar', length: 64, nullable: true }) linkNonce!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) linkSentAt!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) lockedAt!: string | null;
  @Column({ type: 'simple-json', nullable: true }) history!: { at: string; by: string; party: string; action: string; comment?: string | null; amountC?: number | null }[] | null;
  /** Comments and suggested amounts per line (cost entry id). */
  @Column({ type: 'simple-json', nullable: true }) lineNotes!: Record<string, { at: string; by: string; party: string; text: string; suggestedC?: number | null }[]> | null;
  /** Set when made by moving older loose cost records: what they were, so it can be undone. */
  @Column({ type: 'simple-json', nullable: true }) migratedFrom!: { at: string; by: string; lines: { id: string; status: string; batchId: string | null; source: string | null; commitmentLineId?: string | null }[] } | null;
}

/** Proof of payment and other files on a sub invoice (Dec 29), kept in the database so the client's link works without Drive. */
@Entity('sub_invoice_files')
export class SubInvoiceFileEntity {
  @PrimaryColumn({ type: 'nvarchar', length: 64 }) id!: string;
  @Column({ type: 'nvarchar', length: 64 }) invoiceId!: string;
  @Column({ type: 'nvarchar', length: 30 }) kind!: string;
  @Column({ type: 'nvarchar', length: 260 }) name!: string;
  @Column({ type: 'nvarchar', length: 120 }) mimeType!: string;
  @Column('int') size!: number;
  @Column({ type: 'varbinary', length: 'MAX', select: false }) data!: Buffer;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) uploadedBy!: string | null;
  @Column({ type: 'nvarchar', length: 40 }) uploadedAt!: string;
}

/** A lien release the sub uploaded (Batch 6); the bookkeeper marks its kind. invoiceId empty = a final release on the subcontract. */
@Entity('lien_releases')
export class LienReleaseEntity {
  @PrimaryColumn({ type: 'nvarchar', length: 64 }) id!: string;
  @Column('int') projectId!: number;
  @Column({ type: 'nvarchar', length: 64 }) commitmentId!: string;
  @Column({ type: 'nvarchar', length: 64 }) contractorId!: string;
  @Column({ type: 'nvarchar', length: 64, nullable: true }) invoiceId!: string | null;
  /** conditional_progress | unconditional_progress | conditional_final | unconditional_final; empty until marked. */
  @Column({ type: 'nvarchar', length: 30, nullable: true }) kind!: string | null;
  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true, transformer: { to: (v: unknown) => v, from: (v: unknown) => (v == null ? null : Number(v)) } }) amount!: number | null;
  @Column({ type: 'nvarchar', length: 20, nullable: true }) throughDate!: string | null;
  @Column({ type: 'simple-json' }) file!: TaskAttachment;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) uploadedBy!: string | null;
  @Column({ type: 'nvarchar', length: 40 }) uploadedAt!: string;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) checkedBy!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) checkedAt!: string | null;
}

/** Where a project's money comes from (Batch 6): a loan, the owner's cash, or another source, with the amount approved. */
@Entity('funding_sources')
export class FundingSourceEntity {
  @PrimaryColumn({ type: 'nvarchar', length: 64 }) id!: string;
  @Column('int') projectId!: number;
  /** loan | owner_cash | other */
  @Column({ type: 'nvarchar', length: 20 }) kind!: string;
  @Column({ type: 'nvarchar', length: 200 }) name!: string;
  @Column({ type: 'decimal', precision: 18, scale: 2, transformer: { to: (v: unknown) => v, from: (v: unknown) => (v == null ? 0 : Number(v)) } }) approvedAmount!: number;
  @Column({ type: 'nvarchar', length: 'MAX', nullable: true }) notes!: string | null;
  @Column({ type: 'int', default: 0 }) sortOrder!: number;
  @Column({ type: 'nvarchar', length: 40 }) createdAt!: string;
  @Column({ type: 'nvarchar', length: 200, nullable: true }) createdBy!: string | null;
  @Column({ type: 'nvarchar', length: 40, nullable: true }) updatedAt!: string | null;
}
