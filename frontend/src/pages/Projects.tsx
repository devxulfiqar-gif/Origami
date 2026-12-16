import { SiteCrews } from '../components/SiteCrews';
import { ButtonBar } from '../components/ButtonBar';
import { ClientApprovals } from '../components/ClientApprovals';
import { LinkedMail } from '../components/LinkedMail';
import { TeamBackfill } from '../components/TeamBackfill';
import { ArchiveBanner, ArchivedProjects } from '../components/ProjectArchive';
import { ProjectTeam } from '../components/ProjectTeam';
import { forgetProjectPlace, rememberProjectPlace } from '../data/returnToProject';
import { TextClient } from '../components/TextClient';
import { CloseButton } from '../components/CloseButton';
import { tint, useTheme } from '../theme';
import { loadProjectCodes, useTaskNumber } from '../data/taskNumbers';
import { PriorityHelp } from '../components/PriorityHelp';
import { SubtaskForm, type NewSubtask } from '../components/SubtaskForm';
import { LeadSummary } from '../components/LeadSummary';
import { SiteAccess } from '../components/SiteAccess';
import { ProjectCard } from '../components/ProjectCard';
import { useEffect, useRef, useState } from 'react';
import { AllFiles } from '../components/AllFiles';
import { ProjectSubcontractors } from '../components/ProjectSubcontractors';
import { ProjectPeople } from '../components/ProjectPeople';
import { ProjectAuditTrail } from '../components/ProjectAuditTrail';
import { MoneyGlance, TasksAndRfis, WorkGlance, type ActionView } from '../components/ProjectGlance';
import { ProjectCrmPhase } from '../components/ProjectCrmPhase';
import { ClientScore } from '../components/ClientScore';
import { HoldBadge, ProjectHoldPanel, isOnHold } from '../components/ProjectHold';
import { MapLink } from '../components/ContactLinks';
import { CollaboratorPicker } from '../components/CollaboratorPicker';
import { DraftScope, SaveBar, mergeSaved, useAutosave } from '../autosave';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { GuestAccessPanel } from '../components/GuestAccessPanel';
import { ProjectFinancials } from '../components/finance/ProjectFinancials';
import { ProjectProgram } from './ProjectProgram';
import { stepForTaskId, buildPrefill } from '../data/projectProgram';
import { AssigneePicker } from '../components/AssigneePicker';
import { Attachments, filesFromClipboard, nameClipboardFile } from '../components/Attachments';
import { ActivityFeed } from '../components/ActivityFeed';
import { Checklist } from '../components/Checklist';
import { LabelPicker } from '../components/LabelPicker';
import { TagPicker } from '../components/TagPicker';
import { RichTextEditor } from '../components/RichTextEditor';
import { PRIORITY_ORDER, TASK_STATUSES, statusLabel, STATUS_HINT, isTaskDone, subtasksOf, createdByOf, type ChecklistItem, type Priority, type TaskStatus } from '../data/projectTasks';
import { linkPriorityDue, PRIORITY_HINT, priorityOption } from '../data/priority';
import { api, persist } from '../api';
import { OriginatorLine } from '../components/ActionTools';
import { askHoldReason } from '../components/CompletionNote';
import { LABOR_TYPES, PRICING_TYPES } from '../data/projectTypes';
import { useApp } from '../AppContext';
import { ENDED_STAGES, STAGE_CONFIG, stageLabel, PR_COLORS, computeWorkflow, TEAM_COLORS, TEAM_BGS, WF_ST_COLORS, type Project, type BoardPhase, type BoardTask } from '../data/projects';
import { mergeTokens } from '../data/clientPersonality';
import { asHtml } from '../data/templateHtml';
import { useCompanyTokens } from '../data/companyTokens';
import { hasUnfilled } from '../data/placeholders';
import { UnfilledPlaceholders } from '../components/UnfilledPlaceholders';
import { Skeleton } from '../components/Skeleton';

const BG = 'var(--font-display)';
const initials = (n: string) => (n ? n.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() : '');
const inputStyle: React.CSSProperties = { boxSizing: 'border-box', width: '100%', padding: '9px 11px', borderRadius: 9, border: '1px solid rgba(var(--rgb-shade), 0.12)', background: 'var(--panel)', fontSize: 13, fontFamily: 'inherit', color: 'var(--ink)', outline: 'none' };
const PRIORITIES = ['High', 'Medium', 'Low'];
const TASK_PRIORITIES: Priority[] = PRIORITY_ORDER;
const STAGES = ['Kickoff', 'Design', 'Construction', 'Closeout', 'Cancelled'];
const SHOW_ENDED_KEY = 'origami.projects.showEnded';
/** "LS — Lump sum", or — when unset. */
const codeLabel = (list: readonly { code: string; label: string }[], v?: string | null) => (v ? `${v} — ${list.find((o) => o.code === v)?.label || v}` : '—');

const BLANK: Partial<Project> = { name: '', priority: 'Medium', stage: 'Kickoff', location: '', typeOfWork: '', contractType: 'Design + Build', contractAmt: '', estStart: '', duration: '', scope: '', referral: '', contactedBy: '', progress: 0, imgColor: '#173326' };

interface ProjectFilters { priority: string; contractType: string; typeOfWork: string; contactedBy: string; q: string; hold?: string; kind?: string }
interface SavedView { name: string; filters: ProjectFilters }
const BLANK_FILTERS: ProjectFilters = { priority: '', contractType: '', typeOfWork: '', contactedBy: '', q: '' };

/** The fields the project form edits; they autosave together. */
const PROJECT_FIELDS: (keyof Project)[] = ['name', 'priority', 'stage', 'location', 'typeOfWork', 'contractType', 'contractAmt', 'pricing', 'labor', 'code', 'estStart', 'duration', 'referral', 'contactedBy', 'progress', 'leadId', 'templateKey', 'scope', 'contractApproved', 'kind'] as (keyof Project)[];
/** The fields the phase-task panel edits; they autosave together. */
const PT_FIELDS = ['assigneeId', 'assignee', 'collaborators', 'status', 'completed', 'dueDate', 'priority', 'team', 'description', 'checklist', 'labels', 'tags', 'holdReason'];

export function Projects() {
  const { can, toast, currentUser } = useApp();
  const navigate = useNavigate();
  const canManage = can('projects', 'manage');
  const [projects, setProjects] = useState<Project[]>([]);
  // False until the first list arrives, so the board shows placeholders rather than "0" and empty columns.
  const [loaded, setLoaded] = useState(false);
  const [filters, setFilters] = useState<ProjectFilters>(BLANK_FILTERS);
  const [savedViews, setSavedViews] = useState<SavedView[]>([]);
  const [activeView, setActiveView] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  // Oct 26 review notes: Overview · Special Actions · CRM · Design (phases = its board, program) · Precon · Build · Financials · People · Files.
  const [tab, setTab] = useState<'overview' | 'phases' | 'program' | 'tasks' | 'rfis' | 'subs' | 'files' | 'financial' | 'guests' | 'crm' | 'precon' | 'build'>('overview');
  // The Financial tab can open on Job cost -> Subcontracts & POs (from "+ Subcontract").
  const [finStart, setFinStart] = useState<'sov' | 'subcontracts'>('sov');
  // Whether this user's role includes project financials (the server decides; can() is permissive for non-admins).
  const [finView, setFinView] = useState(false);
  useEffect(() => { api.finance.access().then((r: any) => setFinView(!!r?.view)).catch(() => setFinView(false)); }, []);
  const [rfiView, setRfiView] = useState(false);
  // Inside the "Tasks & RFIs" tab: which of the two is showing.
  const [workView, setWorkView] = useState<ActionView>('tasks');
  const openWork = (v: ActionView) => { setWorkView(v); setTab('tasks'); };
  useEffect(() => { api.rfis.access().then((r) => setRfiView(!!r?.view)).catch(() => setRfiView(false)); }, []);
  // The Phase Board reads either as columns or as a grouped list.
  const [phaseView, setPhaseView] = useState<'board' | 'list'>('board');
  const [shutPhases, setShutPhases] = useState<string[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [np, setNp] = useState<Partial<Project>>(BLANK);
  const [dragId, setDragId] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [theme] = useTheme();
  const isNew = theme === 'coterie';
  const [selPt, setSelPt] = useState<{ pt: any; phaseName: string; phaseColor: string } | null>(null);
  const [leads, setLeads] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [sendingLetter, setSendingLetter] = useState(false);
  const [previewingLetter, setPreviewingLetter] = useState(false);
  // Introduction Letter compose state (populated when that phase task is opened).
  const [tplId, setTplId] = useState('');
  const [emailTo, setEmailTo] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const introInitFor = useRef<string | null>(null);
  // Per task: which of priority / due date was filled in automatically from the other.
  const ptAutoPD = useRef<Record<string, 'priority' | 'due' | null>>({});
  const [editingPtSub, setEditingPtSub] = useState<string | null>(null);
  const numberOf = useTaskNumber();

  const reload = () => { api.projects.list().then((r) => { if (Array.isArray(r)) setProjects(r as Project[]); }).catch(() => { }).finally(() => setLoaded(true)); };
  useEffect(() => {
    reload();
    api.leads.list().then((r: any) => { if (Array.isArray(r)) setLeads(r); }).catch(() => { });
    api.emailTemplates.list().then((r: any) => { if (Array.isArray(r)) setTemplates(r); }).catch(() => { });
    api.settings.get()
      .then((res: any) => {
        try {
          const parsed = JSON.parse(res?.['projects.savedFilters'] || '[]');
          if (Array.isArray(parsed)) setSavedViews(parsed);
        } catch { /* keep none */ }
      })
      .catch(() => { });
  }, []);

  const matchesFilters = (p: Project) => {
    if (filters.priority && p.priority !== filters.priority) return false;
    if (filters.contractType && p.contractType !== filters.contractType) return false;
    if (filters.typeOfWork && p.typeOfWork !== filters.typeOfWork) return false;
    if (filters.contactedBy && p.contactedBy !== filters.contactedBy) return false;
    if (filters.hold === 'active' && isOnHold(p)) return false;
    if (filters.hold === 'hold' && !isOnHold(p)) return false;
    if (filters.kind === 'internal' && p.kind !== 'internal') return false;
    if (filters.kind === 'client' && p.kind === 'internal') return false;
    const q = filters.q.trim().toLowerCase();
    if (q && !p.name.toLowerCase().includes(q) && !p.location.toLowerCase().includes(q)) return false;
    return true;
  };
  const distinctValues = (key: 'priority' | 'contractType' | 'typeOfWork' | 'contactedBy') =>
    Array.from(new Set(projects.map((p) => p[key]).filter(Boolean))).sort();
  const [showArchived, setShowArchived] = useState(false);
  const [showEnded, setShowEnded] = useState(() => { try { return localStorage.getItem(SHOW_ENDED_KEY) === '1'; } catch { return false; } });
  const filtersActive = JSON.stringify({ ...filters, hold: filters.hold || undefined, kind: filters.kind || undefined }) !== JSON.stringify(BLANK_FILTERS);
  // Which project's hold form is open (drawer).
  const [holdFormFor, setHoldFormFor] = useState<number | null>(null);

  const setFilter = (key: keyof ProjectFilters, value: string) => { setFilters((f) => ({ ...f, [key]: value })); setActiveView(''); };
  const clearFilters = () => { setFilters(BLANK_FILTERS); setActiveView(''); };
  const applyView = (v: SavedView) => { setFilters({ ...BLANK_FILTERS, ...v.filters }); setActiveView(v.name); };
  const persistViews = (next: SavedView[]) => {
    setSavedViews(next);
    api.settings.save({ 'projects.savedFilters': JSON.stringify(next) }).catch(() => toast('⚠ Could not save that view'));
  };
  const saveCurrentView = () => {
    const name = (prompt('Name this view:') || '').trim();
    if (!name) return;
    persistViews([...savedViews.filter((v) => v.name !== name), { name, filters }]);
    setActiveView(name);
    toast(`Saved view "${name}"`);
  };
  const deleteView = (name: string) => {
    if (!confirm(`Delete the saved view "${name}"?`)) return;
    persistViews(savedViews.filter((v) => v.name !== name));
    if (activeView === name) clearFilters();
  };

  const sel = selectedId ? projects.find((p) => p.id === selectedId) || null : null;
  const stColor = sel ? STAGE_CONFIG.find((s) => s.name === sel.stage)?.color || 'var(--forest)' : 'var(--forest)';
  // The Phase Board reads the project's own phases and tasks, so it shows what
  // the programme template actually put there.
  const [boardPhases, setBoardPhases] = useState<BoardPhase[]>([]);
  // Structures on the lot (Batch 6): Main house, ADU... each with its own phases; the board shows one at a time.
  const [structures, setStructures] = useState<{ key: string; name: string }[]>([]);
  const [structure, setStructure] = useState('main');
  const [boardTasks, setBoardTasks] = useState<BoardTask[]>([]);
  const [applying, setApplying] = useState(false);
  // Phases a project doesn't use (hidden from its board) stay out of the board and its progress until shown again.
  const [showHiddenPhases, setShowHiddenPhases] = useState(false);
  const hiddenPhaseCount = boardPhases.filter((p) => p.hiddenAt && (p.category === 'construction') === (tab === 'build')).length;
  // Design shows the design phases, Build the construction ones (from the programme template's category).
  const boardCat: 'design' | 'construction' = tab === 'build' ? 'construction' : 'design';
  const catPhases = boardPhases.filter((p) => (p.category === 'construction') === (boardCat === 'construction') && (structures.length < 2 || (p.structureKey || 'main') === structure));
  const workflow = computeWorkflow(showHiddenPhases ? catPhases : catPhases.filter((p) => !p.hiddenAt), boardTasks);
  const setPhaseHidden = (phaseId: string, hidden: boolean) => {
    const hiddenAt = hidden ? new Date().toISOString() : null;
    setBoardPhases((prev) => prev.map((p) => (p.id === phaseId ? { ...p, hiddenAt } : p)));
    api.projectPhases.update(phaseId, { hiddenAt }).catch(() => toast('⚠ Could not save that'));
  };
  const setProgramOff = (off: boolean) => {
    if (!sel) return;
    setProjects((prev) => prev.map((p) => (p.id === sel.id ? { ...p, programOff: off } : p)));
    if (off && tab === 'program') setTab('overview');
    api.projects.update(sel.id, { name: sel.name, programOff: off }).then(() => toast(off ? 'Project Program turned off for this project' : 'Project Program turned on')).catch(() => toast('⚠ Failed to save'));
  };

  const loadBoard = (projectId: number) => {
    api.projectPhases.board(projectId)
      .then((res: any) => {
        setBoardPhases((res?.phases || []) as BoardPhase[]); setBoardTasks((res?.tasks || []) as BoardTask[]);
        const ss = Array.isArray(res?.structures) ? res.structures : [];
        setStructures(ss); setStructure((cur) => (ss.some((s: any) => s.key === cur) ? cur : 'main'));
      })
      .catch(() => { setBoardPhases([]); setBoardTasks([]); setStructures([]); });
  };

  // A phase card is a real task row, so the panel edits it in place rather
  // than showing a read-only copy of it.
  const [storageReady, setStorageReady] = useState(false);
  // Roles are the source of truth for who work can be given to -- the same
  // list the programme template picks a task's team from, so a seeded task's
  // role is already one of these. TEAM_COLORS is only a colour lookup and
  // carries older names ("Architecture" for "Architect"), so it is the wrong
  // thing to offer as choices.
  const [teams, setTeams] = useState<string[]>(['Automation']);
  const [templateLibrary, setTemplateLibrary] = useState<{ key: string; name: string }[]>([]);
  useEffect(() => {
    api.google.status().then((g: any) => setStorageReady(!!g?.connected)).catch(() => setStorageReady(false));
    api.programmeTemplate.list().then((r: any) => { if (Array.isArray(r)) setTemplateLibrary(r.map((t: any) => ({ key: t.key, name: t.name }))); }).catch(() => { });
    api.roles.list()
      .then((res: any) => {
        if (!Array.isArray(res)) return;
        setTeams([...res.filter((r: any) => r.tier === 'internal').map((r: any) => r.name as string), 'Automation']);
      })
      .catch(() => { /* keep the fallback */ });
  }, []);
  // Which wizard step a phase card opens, so the Phase Board and the Project
  // Program land on the same piece of work rather than sitting side by side.
  const [programStep, setProgramStep] = useState<string | null>(null);
  const allLabels = Array.from(new Set(boardTasks.flatMap((t: any) => t.labels ?? []))).sort() as string[];

  const putTask = (t: any) => setBoardTasks((prev) => prev.map((x) => (x.id === t.id ? t : x)) as BoardTask[]);
  const saveTask = async (id: string, patch: any) => {
    try { putTask(await api.projectTasks.update(id, patch)); }
    catch (e: any) { toast('⚠ ' + (e.message || 'Could not save')); }
  };
  const addSubtask = async (parent: any, sub: NewSubtask) => {
    if (!sel) return;
    try {
      // loadBoard reads through the phaseId-filtered phase board endpoint --
      // a subtask created without phaseId would save fine, then vanish on
      // the next reload.
      await api.projectTasks.create({ projectId: sel.id, sectionId: parent.sectionId, phaseId: parent.phaseId, ...sub, parentId: parent.id, deferNotify: true });
      loadBoard(sel.id);
    } catch (e: any) { toast('⚠ ' + (e.message || 'Could not add the subtask')); }
  };

  /**
   * Opening a phase card.
   *
   * The programme's drafting step *is* the Project Program, so its card goes
   * straight to that tab rather than to a task panel with a button on it. The
   * task itself is still on the Tasks board if someone needs to assign or
   * comment on it.
   */
  const openPhaseTask = (pt: any, phase: { name: string; color: string }) => {
    const step = stepForTaskId(pt?.id);
    if (step && !sel?.programOff) { setProgramStep(step); setTab('program'); return; }
    setSelPt({ pt, phaseName: phase.name, phaseColor: phase.color });
  };

  const addStructure = async () => {
    if (!sel) return;
    const name = window.prompt('Add a structure on this lot — e.g. “ADU”. It gets its own copy of the programme’s phases and tasks.', 'ADU');
    if (!name?.trim()) return;
    const mainName = structures.length ? undefined : window.prompt('And what should the existing phases’ building be called?', 'Main house') || undefined;
    try {
      const r = await api.projectPhases.addStructure(sel.id, name.trim(), mainName);
      toast(`${name.trim()} added — ${r.phasesAdded} phases`);
      const added = r.structures[r.structures.length - 1];
      setStructure(added.key);
      loadBoard(sel.id);
    } catch (e: any) { toast('⚠ ' + (e.message || 'Could not add the structure')); }
  };
  const editStructure = async (key: string) => {
    if (!sel) return;
    const cur = structures.find((s) => s.key === key);
    const name = window.prompt(`Rename ${cur?.name || 'structure'} (leave empty to remove it — only while none of its work has started)`, cur?.name || '');
    if (name === null) return;
    try {
      if (name.trim()) await api.projectPhases.renameStructure(sel.id, key, name.trim());
      else { await api.projectPhases.removeStructure(sel.id, key); setStructure('main'); }
      loadBoard(sel.id);
    } catch (e: any) { toast('⚠ ' + (e.message || 'Could not change the structure')); }
  };

  const applyProgramme = (projectId: number) => {
    setApplying(true);
    api.projectPhases.applyTemplate(projectId)
      .then((r: any) => {
        toast(r?.tasksAdded || r?.phasesAdded
          ? `Template applied — ${r.phasesAdded} phase(s), ${r.tasksAdded} task(s) added`
          : 'Already up to date with the template');
        loadBoard(projectId);
      })
      .catch((e: Error) => toast('⚠ ' + e.message))
      .finally(() => setApplying(false));
  };

  // ---- Introduction Letter email compose (on its Phase Board task) ----
  const introLead = sel?.leadId ? leads.find((l) => String(l.id) === String(sel.leadId)) : null;
  const companyTokens = useCompanyTokens();
  const mergeIntro = (text: string) => {
    const map: Record<string, string> = {
      clientName: introLead?.leadName || '',
      clientEmail: introLead?.email || '',
      clientPhone: introLead?.phone || '',
      projectTitle: sel?.name || '',
      projectScope: sel?.scope || introLead?.projectVision || '',
      date: new Date().toLocaleDateString(),
      senderName: currentUser?.name || '',
      senderEmail: currentUser?.email || '',
      ...companyTokens,
      clientFirstName: (introLead?.leadName || '').split(/\s+/)[0] || '',
      projectAddress: sel?.location || '',
      projectNumber: (sel as any)?.code || '',
      projectType: sel?.typeOfWork || '',
    };
    return mergeTokens(text, map);
  };
  const applyTemplate = (id: string) => {
    const t = templates.find((x) => x.id === id);
    setTplId(id);
    setEmailSubject(mergeIntro(t?.subject || ''));
    setEmailBody(mergeIntro(asHtml(t?.body || '')));
  };
  // Populate the compose fields once when the Introduction Letter task opens for
  // a project -- from the saved draft if there is one, otherwise from the template.
  useEffect(() => {
    if (selPt?.pt?.title === 'Introduction Letter' && sel && templates.length) {
      const keyId = String(sel.id);
      if (introInitFor.current !== keyId) {
        introInitFor.current = keyId;
        setEmailTo(introLead?.email || '');
        if (sel.introLetterHtml) {
          setEmailSubject(sel.introLetterSubject || '');
          setEmailBody(sel.introLetterHtml);
          const t = templates.find((x) => x.key === 'introduction_letter') || templates[0];
          if (t) setTplId(t.id);
        } else {
          const t = templates.find((x) => x.key === 'introduction_letter') || templates[0];
          if (t) { setTplId(t.id); setEmailSubject(mergeIntro(t.subject || '')); setEmailBody(mergeIntro(asHtml(t.body || ''))); }
        }
      }
    } else if (!selPt) {
      introInitFor.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selPt, templates, leads, sel]);

  /** Gate / lockbox codes for the site. */
  const saveSiteAccess = (siteAccess: string) => {
    if (!sel) return;
    setProjects((prev) => prev.map((p) => (p.id === sel.id ? { ...p, siteAccess } : p)));
    persist(() => api.projects.update(sel.id, { name: sel.name, siteAccess })).then(() => toast('Site access saved')).catch((e: Error) => toast('⚠ Site access not saved — ' + (e.message || 'try again')));
  };

  /** Link a lead to this project without leaving the panel. */
  const linkLead = (leadId: string) => {
    if (!sel) return;
    setProjects((prev) => prev.map((p) => (p.id === sel.id ? { ...p, leadId } : p)));
    api.projects.update(sel.id, { name: sel.name, leadId }).catch(() => toast('⚠ Failed to link lead'));
    toast(leadId ? 'Lead linked' : 'Lead unlinked');
  };

  const leadPicker = (
    <select
      value={sel?.leadId ?? ''}
      onChange={(e) => linkLead(e.target.value)}
      disabled={!canManage}
      style={{ ...inputStyle, width: '100%', marginTop: 8 }}
    >
      <option value="">Select a lead…</option>
      {leads.map((l: any) => (
        <option key={l.id} value={String(l.id)}>
          {l.leadName || l.name || l.id}{l.projectCity ? ` · ${l.projectCity}` : ''}
        </option>
      ))}
    </select>
  );

  const markIntroSent = () => {
    if (!sel) return;
    const now = new Date().toISOString();
    setProjects((prev) => prev.map((p) => (p.id === sel.id ? { ...p, introLetterSentAt: now } : p)));
    api.projects.update(sel.id, { name: sel.name, introLetterSentAt: now }).catch(() => toast('⚠ Failed to mark complete'));
  };

  /**
   * Send through the connected Google Workspace account. If Google isn't set up
   * yet, fall back to handing the message to the local email app.
   */
  /** What both the preview and the send render — kept in one place so they agree. */
  const letterInput = () => ({
    to: emailTo.trim(),
    subject: emailSubject,
    // The email subject can be long ("Welcome to ... — {{projectTitle}}");
    // the cover/letter heading stays a short, constant document label, with
    // the project name as the cover's subtitle line underneath it.
    docTitle: 'Introduction Letter',
    subtitle: sel?.name || undefined,
    html: emailBody,
    recipient: introLead?.contactName || introLead?.leadName || undefined,
    date: new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }),
    filename: `${sel?.name || 'Project'} — Introduction Letter`,
    // A cover page and the About Us/Team page, same as the office's own
    // Introduction Letter template — this is the one letter sent this way,
    // so the flags are on unconditionally rather than per-template.
    includeCoverPage: true,
    includeAboutUs: true,
    contactName: introLead?.contactName || introLead?.leadName || undefined,
    contactPhone: introLead?.phone || undefined,
    contactEmail: introLead?.email || undefined,
    // A short note instead of pasting the whole letter into the email body —
    // the letter itself only lives in the attached, branded PDF.
    noteHtml: [
      `<p>Hi${introLead?.leadName ? ` ${introLead.leadName}` : ''},</p>`,
      `<p>Attached is your <strong>Introduction Letter</strong> from Origami Design + Build${sel?.name ? ` for ${sel.name}` : ''}.</p>`,
      `<p>If you have any questions or comments, please feel free to call or email any time.</p>`,
    ].join('\n'),
  });

  const [savingDraft, setSavingDraft] = useState(false);
  const saveIntroDraft = () => {
    if (!sel) return;
    setSavingDraft(true);
    api.projects.update(sel.id, { name: sel.name, introLetterSubject: emailSubject, introLetterHtml: emailBody })
      .then(() => { setProjects((prev) => prev.map((p) => (p.id === sel.id ? { ...p, introLetterSubject: emailSubject, introLetterHtml: emailBody } : p))); toast('Draft saved'); })
      .catch(() => toast('⚠ Failed to save draft'))
      .finally(() => setSavingDraft(false));
  };

  /** Open the branded PDF in a new tab, exactly as the recipient will get it. */
  const previewIntroLetter = () => {
    setPreviewingLetter(true);
    api.google.letterPdf(letterInput())
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
        // Revoke late; revoking immediately can beat the new tab to the blob.
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      })
      .catch((e: Error) => toast('⚠ ' + e.message))
      .finally(() => setPreviewingLetter(false));
  };

  const sendIntroLetter = () => {
    if (!sel) return;
    if (!emailTo.trim()) { toast('⚠ Add a recipient first'); return; }
    if (hasUnfilled(emailSubject, emailBody)) { toast('⚠ Fill in the highlighted merge fields first'); return; }
    setSendingLetter(true);
    api.google.sendLetter(letterInput())
      .then(() => { markIntroSent(); toast(`Sent to ${emailTo.trim()} with the letter attached — step complete`); })
      .catch((e: Error) => {
        window.location.href = 'mailto:' + encodeURIComponent(emailTo) + '?subject=' + encodeURIComponent(emailSubject) + '&body=' + encodeURIComponent(emailBody);
        markIntroSent();
        toast('⚠ ' + (e.message || 'Gmail unavailable') + ' — opened your email app instead');
      })
      .finally(() => setSendingLetter(false));
  };

  const openProject = (id: number) => { setSelectedId(id); setTab('overview'); loadBoard(id); };
  // A link like /projects?open=8&tab=financial (e.g. from the Finance guide) opens that project on that tab.
  const [searchParams, setSearchParams] = useSearchParams();
  // The open project and tab live in the URL (Nov 3 sync), so Back and links from other pages return to them.
  const TABS = ['overview', 'phases', 'program', 'tasks', 'rfis', 'subs', 'files', 'financial', 'guests', 'crm', 'precon', 'build'] as const;
  useEffect(() => {
    const id = Number(searchParams.get('open'));
    if (!id || id === selectedId || !projects.some((p) => p.id === id)) return;
    openProject(id);
    const t = searchParams.get('tab');
    if (t === 'rfis') openWork('rfis');
    else if (t === 'tasks') openWork((searchParams.get('view') as ActionView) || 'tasks');
    else if (t && (TABS as readonly string[]).includes(t)) setTab(t as typeof tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects, searchParams]);
  const placeSeen = useRef(false);
  useEffect(() => {
    if (selectedId) {
      const p = projects.find((x) => x.id === selectedId);
      const want = new URLSearchParams({ open: String(selectedId), tab });
      if (tab === 'tasks') want.set('view', workView);
      if (searchParams.toString() !== want.toString()) setSearchParams(want, { replace: true });
      if (p) rememberProjectPlace(selectedId, p.name, tab, workView);
      placeSeen.current = true;
    } else if (placeSeen.current) {
      // Closed by hand: nothing to go back to.
      if (searchParams.get('open')) setSearchParams({}, { replace: true });
      forgetProjectPlace();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, tab, workView, projects]);
  // The project form saves itself: created once it has a name, then only the
  // changed fields, 3 seconds after typing stops (Save saves at once; Done
  // saves anything pending and closes).
  const [projSession, setProjSession] = useState(0);
  const [projSavedRec, setProjSavedRec] = useState<Partial<Project> | null>(null);
  const projIdRef = useRef<number | null>(null);
  const projNameOk = (np.name || '').trim().length >= 2;
  const projAuto = useAutosave<Partial<Project>>({
    draft: np, saved: projSavedRec ?? BLANK, fields: PROJECT_FIELDS, resetKey: 'project-form-' + projSession,
    enabled: showForm && projNameOk, label: 'project',
    save: async (changes, { draft }) => {
      const num = (v: unknown) => Number(v) || 0;
      if (projIdRef.current == null) {
        const created: any = await api.projects.create({ ...draft, progress: num(draft.progress) });
        projIdRef.current = created?.id ?? null;
        setEditingId(created?.id ?? null);
        reload();
        toast(`${draft.name} created`);
        return { ...draft };
      }
      const id = projIdRef.current;
      const patch = 'progress' in changes ? { ...changes, progress: num(changes.progress) } : changes;
      const saved: any = await api.projects.update(id, patch);
      // Keep the list in step without reloading every project.
      setProjects((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch, ...(saved?.taskCode ? { taskCode: saved.taskCode } : {}) } as Project : x)));
      // A new task-number prefix shows on every task straight away.
      if ('code' in patch) void loadProjectCodes(true);
      return { ...draft };
    },
    onSaved: (row, sent) => setNp((cur) => mergeSaved(cur, row, sent)),
  });
  const startProjectForm = (rec: Partial<Project>, id: number | null) => {
    setNp(rec);
    setEditingId(id);
    projIdRef.current = id;
    setProjSavedRec(id != null ? rec : null);
    setProjSession((n) => n + 1);
    setShowForm(true);
  };
  const openNew = () => startProjectForm(BLANK, null);
  const openEdit = (p: Project) => { setSelectedId(null); startProjectForm({ ...p }, p.id); };
  const closeProjectForm = () => {
    if (projNameOk && projAuto.dirty) void projAuto.saveNow();
    setShowForm(false);
    setEditingId(null);
  };
  // Nov 28 deck: leave without saving the edits still pending.
  const discardProjectForm = () => {
    projAuto.discard();
    setShowForm(false);
    setEditingId(null);
  };
  // Only I-1 and I-2 rename an existing project (a new one is named by whoever makes it).
  const canRename = editingId == null || ['admin', 'principal'].includes(String(currentUser?.roleKey || ''));
  const deleteProject = (p: Project) => {
    if (!confirm(`Delete project "${p.name}"?`)) return;
    setProjects((prev) => prev.filter((x) => x.id !== p.id));
    setSelectedId(null);
    api.projects.remove(p.id).then(() => reload()).catch(() => toast('⚠ Failed to delete'));
    toast(`${p.name} deleted`);
  };

  // Drag a project card between stage columns to change its stage (persisted).
  const moveProject = (id: number, stage: string) => {
    const p = projects.find((x) => x.id === id);
    if (!p || p.stage === stage) return;
    setProjects((prev) => prev.map((x) => (x.id === id ? { ...x, stage: stage as Project['stage'] } : x)));
    api.projects.update(id, { stage }).then(() => reload()).catch(() => toast('⚠ Failed to move'));
    toast(`${p.name} → ${stage}`);
  };

  const card = (p: Project, stCol: string) => (
    <div
      key={p.id}
      draggable={canManage}
      onDragStart={(e) => { e.dataTransfer.setData('text/plain', String(p.id)); e.dataTransfer.effectAllowed = 'move'; setDragId(p.id); }}
      onDragEnd={() => { setDragId(null); setDragOver(null); }}
      onClick={() => openProject(p.id)}
      style={{ background: 'var(--surface)', borderRadius: 'var(--r-12)', border: '1px solid ' + (isOnHold(p) ? 'rgba(147,82,15,0.35)' : 'rgba(var(--rgb-shade), 0.06)'), overflow: 'hidden', cursor: canManage ? 'grab' : 'pointer', opacity: dragId === p.id ? 0.4 : 1 }}
    >
      <div style={{ height: 80, background: `linear-gradient(135deg, ${p.imgColor}, ${tint(p.imgColor, 'cc')})`, position: 'relative', filter: isOnHold(p) ? 'saturate(0.35)' : undefined }}>
        {isOnHold(p) && <span style={{ position: 'absolute', top: 8, left: 8 }}><HoldBadge project={p} /></span>}
        <span style={{ position: 'absolute', top: 8, right: 8, padding: '2px 8px', borderRadius: 6, fontSize: 9, fontWeight: 700, background: 'rgba(255,255,255,0.9)', color: PR_COLORS[p.priority].c, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{p.priority}</span>
        <span style={{ position: 'absolute', bottom: 8, left: 8, padding: '2px 8px', borderRadius: 6, fontSize: 9, fontWeight: 700, background: 'rgba(0,0,0,0.5)', color: 'white' }}>{p.contractType}</span>
      </div>
      <div style={{ padding: 14 }}>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4, lineHeight: 1.3 }}>{p.name}</div>
        {/* Plain text on the board card -- the whole card opens the project; the map link is in the project panel. */}
        {p.location && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--muted)', marginBottom: 8, minWidth: 0 }}>
            <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx={12} cy={10} r={3} /></svg>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.location}</span>
          </div>
        )}
        <div style={{ fontSize: 10, color: 'var(--muted)', marginBottom: 10, lineHeight: 1.4 }}>{p.typeOfWork}</div>
        <div style={{ fontFamily: BG, fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em', marginBottom: 8 }}>{p.contractAmt}</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 10 }}>
          <div><div style={{ fontSize: 9, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Est. Start</div><div style={{ fontSize: 12, fontWeight: 600, marginTop: 1 }}>{p.estStart}</div></div>
          <div><div style={{ fontSize: 9, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Duration</div><div style={{ fontSize: 12, fontWeight: 600, marginTop: 1 }}>{p.duration}</div></div>
        </div>
        {p.scope && <div style={{ fontSize: 11, color: 'var(--body)', lineHeight: 1.4, padding: '8px 10px', background: 'var(--panel)', borderRadius: 8, marginBottom: 10 }}>{p.scope}</div>}
        {p.progress > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <div style={{ flex: 1, height: 5, background: 'var(--sand)', borderRadius: 999, overflow: 'hidden' }}><div style={{ width: p.progress + '%', height: '100%', background: stCol, borderRadius: 999 }} /></div>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)' }}>{p.progress}%</span>
          </div>
        )}
        {p.referral && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--muted)', paddingTop: 8, borderTop: '1px solid rgba(var(--rgb-shade), 0.04)' }}>
            <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx={9} cy={7} r={4} /></svg>
            Ref: <strong>{p.referral}</strong>
          </div>
        )}
      </div>
    </div>
  );

  const fields = sel
    ? ([
        ['Priority', sel.priority], ['Stage', sel.stage], ['Contract Type', sel.contractType], ['Contract Amount', sel.contractAmt],
        ['Pricing', codeLabel(PRICING_TYPES, sel.pricing)], ['Labour', codeLabel(LABOR_TYPES, sel.labor)],
        ['Task number prefix', (sel as any).taskCode || '—'],
        ['Est. Start', sel.estStart], ['Duration', sel.duration], ['Location', sel.location], ['Type of Work', sel.typeOfWork],
        ['Referral', sel.referral || '—'], ['Contacted By', sel.contactedBy], ['Website', sel.website || '—'],
      ] as [string, string][])
    : [];

  return (
    <div style={{ animation: 'fadeIn 0.3s ease' }}>
      {currentUser?.roleKey === 'admin' && <TeamBackfill />}
      {currentUser?.roleKey === 'admin' && <ArchiveBanner onChanged={reload} />}
      {/* Toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
        <input
          value={filters.q}
          onChange={(e) => setFilter('q', e.target.value)}
          placeholder="Search name or location…"
          style={{ ...inputStyle, width: 200, background: 'var(--surface)' }}
        />
        <select value={filters.priority} onChange={(e) => setFilter('priority', e.target.value)} style={{ ...inputStyle, width: 130, background: 'var(--surface)' }}>
          <option value="">Any priority</option>
          {distinctValues('priority').map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
        <select value={filters.contractType} onChange={(e) => setFilter('contractType', e.target.value)} style={{ ...inputStyle, width: 160, background: 'var(--surface)' }}>
          <option value="">Any contract type</option>
          {distinctValues('contractType').map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
        <select value={filters.typeOfWork} onChange={(e) => setFilter('typeOfWork', e.target.value)} style={{ ...inputStyle, width: 160, background: 'var(--surface)' }}>
          <option value="">Any project type</option>
          {distinctValues('typeOfWork').map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
        <select value={filters.contactedBy} onChange={(e) => setFilter('contactedBy', e.target.value)} style={{ ...inputStyle, width: 160, background: 'var(--surface)' }}>
          <option value="">Anyone responsible</option>
          {distinctValues('contactedBy').map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
        <select value={filters.hold || ''} onChange={(e) => setFilter('hold', e.target.value)} style={{ ...inputStyle, width: 150, background: 'var(--surface)' }}>
          <option value="">Active and on hold</option>
          <option value="active">Active only</option>
          <option value="hold">On hold ({projects.filter(isOnHold).length})</option>
        </select>
        <select aria-label="Client or internal" value={filters.kind || ''} onChange={(e) => setFilter('kind', e.target.value)} style={{ ...inputStyle, width: 150, background: 'var(--surface)' }}>
          <option value="">Client and internal</option>
          <option value="client">Client projects</option>
          <option value="internal">Internal ({projects.filter((p) => p.kind === 'internal').length})</option>
        </select>
        {filtersActive && <div onClick={clearFilters} style={{ fontSize: 12, fontWeight: 700, color: '#8E2E0A', cursor: 'pointer', whiteSpace: 'nowrap' }}>Clear</div>}
        <div style={{ flex: 1 }} />
        {canManage && <div onClick={openNew} style={{ padding: '7px 16px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: 'var(--forest)', color: 'white', cursor: 'pointer', boxShadow: '0 4px 14px rgba(210,130,46,0.3)', whiteSpace: 'nowrap' }}>+ New Project</div>}
      </div>

      {/* Saved views */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 20, flexWrap: 'wrap' }}>
        <div
          onClick={clearFilters}
          style={{ padding: '6px 13px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, whiteSpace: 'nowrap', background: !activeView && !filtersActive ? 'var(--forest)' : 'var(--surface)', color: !activeView && !filtersActive ? 'white' : 'var(--muted)', border: '1px solid ' + (!activeView && !filtersActive ? 'var(--forest)' : 'rgba(var(--rgb-shade), 0.08)'), cursor: 'pointer' }}
        >All</div>
        {savedViews.map((v) => (
          <div
            key={v.name}
            onClick={() => applyView(v)}
            title="Click to apply. Right-click to delete."
            onContextMenu={(e) => { e.preventDefault(); deleteView(v.name); }}
            style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '6px 12px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, whiteSpace: 'nowrap', background: activeView === v.name ? 'var(--forest)' : 'var(--surface)', color: activeView === v.name ? 'white' : 'var(--muted)', border: '1px solid ' + (activeView === v.name ? 'var(--forest)' : 'rgba(var(--rgb-shade), 0.08)'), cursor: 'pointer' }}
          >
            {v.name}
            <span onClick={(e) => { e.stopPropagation(); deleteView(v.name); }} style={{ opacity: 0.6 }}>×</span>
          </div>
        ))}
        <div onClick={() => setShowEnded((v) => { const n = !v; try { localStorage.setItem(SHOW_ENDED_KEY, n ? '1' : ''); } catch { /* private mode */ } return n; })}
          title="Closed and cancelled projects are hidden unless this is on"
          style={{ padding: '6px 13px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, whiteSpace: 'nowrap', cursor: 'pointer', border: '1px solid rgba(var(--rgb-shade), 0.12)', background: showEnded ? 'var(--ink)' : 'var(--surface)', color: showEnded ? 'white' : 'var(--muted)' }}>
          {showEnded ? '✓ ' : ''}Show closed & cancelled
        </div>
        <div role="button" onClick={() => setShowArchived((v) => !v)} title="Closed-out and cancelled projects go to the archive 10 days after"
          style={{ padding: '6px 13px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, whiteSpace: 'nowrap', cursor: 'pointer', border: '1px solid rgba(var(--rgb-shade), 0.12)', background: showArchived ? 'var(--ink)' : 'var(--surface)', color: showArchived ? 'white' : 'var(--muted)' }}>
          {showArchived ? '✓ ' : ''}Archived
        </div>
        {filtersActive && (
          <div onClick={saveCurrentView} style={{ padding: '6px 13px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, whiteSpace: 'nowrap', border: '1px dashed rgba(var(--rgb-shade), 0.2)', color: 'var(--forest)', cursor: 'pointer' }}>
            + Save this view
          </div>
        )}
      </div>

      {showArchived && <ArchivedProjects canManage={canManage} onChanged={reload} />}
      {/* Pipeline columns */}
      {isNew ? (
        <div className="pc-board">
          {STAGE_CONFIG.filter((st) => showEnded || !ENDED_STAGES.includes(st.name)).map((st, si) => {
            const stageProjects = projects.filter((p) => p.stage === st.name && matchesFilters(p));
            return (
              <div key={st.name} className="pc-col">
                <div className="pc-col-head">
                  <span className={'pc-col-dot is-' + si} />
                  <h3>{st.label}</h3>
                  <span className="pc-col-count">{stageProjects.length}</span>
                </div>
                <div
                  className={'pc-col-body' + (dragOver === st.name ? ' is-over' : '')}
                  onDragOver={(e) => { if (canManage) { e.preventDefault(); if (dragOver !== st.name) setDragOver(st.name); } }}
                  onDragLeave={() => { if (dragOver === st.name) setDragOver(null); }}
                  onDrop={(e) => { e.preventDefault(); const id = Number(e.dataTransfer.getData('text/plain')); if (id) moveProject(id, st.name); setDragOver(null); setDragId(null); }}
                >
                  {stageProjects.length === 0 && (loaded ? <div className="pc-col-empty">{canManage ? 'Drop a project here' : 'No projects'}</div> : <Skeleton rows={2} height={64} label="Loading projects…" />)}
                  {stageProjects.map((p, i) => (
                    <ProjectCard
                      key={p.id}
                      p={p}
                      index={i}
                      hold={isOnHold(p) ? <HoldBadge project={p} /> : undefined}
                      draggable={canManage}
                      dragging={dragId === p.id}
                      onOpen={() => openProject(p.id)}
                      onDragStart={(e) => { e.dataTransfer.setData('text/plain', String(p.id)); e.dataTransfer.effectAllowed = 'move'; setDragId(p.id); }}
                      onDragEnd={() => { setDragId(null); setDragOver(null); }}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
      <div style={{ display: 'flex', gap: 14, overflowX: 'auto', paddingBottom: 16, alignItems: 'flex-start' }}>
        {STAGE_CONFIG.filter((st) => showEnded || !ENDED_STAGES.includes(st.name)).map((st) => {
          const stageProjects = projects.filter((p) => p.stage === st.name && matchesFilters(p));
          return (
            <div key={st.name} style={{ flex: '0 0 280px' }}>
              <div style={{ height: 4, borderRadius: 999, background: st.color, margin: '0 4px 8px' }} />
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, padding: '0 4px' }}>
                <div style={{ width: 13, height: 13, borderRadius: 999, background: st.color, boxShadow: '0 0 0 3px ' + tint(st.color, '2E') }} />
                <span style={{ fontFamily: BG, fontWeight: 700, fontSize: 15 }}>{st.label}</span>
                <span style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 600, color: 'var(--muted)', background: 'var(--sand)', padding: '2px 10px', borderRadius: 999 }}>{stageProjects.length}</span>
              </div>
              <div
                onDragOver={(e) => { if (canManage) { e.preventDefault(); if (dragOver !== st.name) setDragOver(st.name); } }}
                onDragLeave={() => { if (dragOver === st.name) setDragOver(null); }}
                onDrop={(e) => { e.preventDefault(); const id = Number(e.dataTransfer.getData('text/plain')); if (id) moveProject(id, st.name); setDragOver(null); setDragId(null); }}
                style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 8, background: dragOver === st.name ? 'var(--mist)' : 'var(--panel)', borderRadius: 'var(--r-14)', minHeight: 200, border: dragOver === st.name ? '2px dashed var(--muted)' : '1px solid rgba(var(--rgb-shade), 0.04)', transition: 'background 0.15s, border 0.15s' }}
              >
                {stageProjects.map((p) => card(p, st.color))}
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* Project detail drawer */}
      {sel && (
        <div className="side-overlay" onClick={() => setSelectedId(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(var(--rgb-shade), 0.5)', zIndex: 100, display: 'flex', justifyContent: 'flex-end', animation: 'fadeIn 0.15s ease' }}>
          <div className="side-panel" onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface)', width: tab === 'financial' ? 'min(1400px, 98vw)' : tab === 'tasks' || tab === 'rfis' || tab === 'subs' || tab === 'files' || tab === 'phases' || tab === 'program' || tab === 'crm' || tab === 'precon' || tab === 'build' ? 'min(1100px, 96vw)' : 'min(760px, 95vw)', height: '100%', overflowY: 'auto', boxShadow: '-24px 0 60px rgba(var(--rgb-shade), 0.15)', animation: 'scaleIn 0.2s ease', transition: 'width 0.3s ease', display: 'flex', flexDirection: 'column' }}>
            {/* Header — compact bar (stage color) with title, location & amount inline */}
            <div style={{ background: `linear-gradient(135deg, ${sel.imgColor}, ${tint(sel.imgColor, 'cc')})`, padding: '14px 20px', position: 'relative', flexShrink: 0 }}>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                <span style={{ padding: '3px 11px', borderRadius: 999, fontSize: 10.5, fontWeight: 700, background: 'rgba(0,0,0,0.45)', color: 'white' }}>{stageLabel(sel.stage)}</span>
                <span style={{ padding: '3px 11px', borderRadius: 999, fontSize: 10.5, fontWeight: 700, background: 'rgba(255,255,255,0.92)', color: PR_COLORS[sel.priority].c }}>{sel.priority}</span>
                <HoldBadge project={sel} size="md" />
                {canManage && !isOnHold(sel) && holdFormFor !== sel.id && (
                  <span onClick={() => setHoldFormFor(sel.id)} title="Park this project and set a follow-up task" style={{ marginLeft: 'auto', marginRight: 36, display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 11px', borderRadius: 999, fontSize: 10.5, fontWeight: 700, background: 'rgba(255,255,255,0.2)', color: 'white', cursor: 'pointer', border: '1px solid rgba(255,255,255,0.45)' }}>
                    <svg width={9} height={9} viewBox="0 0 24 24" fill="currentColor"><rect x={6} y={4} width={4} height={16} rx={1} /><rect x={14} y={4} width={4} height={16} rx={1} /></svg>
                    Put on hold
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontFamily: BG, fontWeight: 700, fontSize: 20, letterSpacing: '-0.02em', color: 'white', lineHeight: 1.15 }}>{sel.name}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'rgba(255,255,255,0.85)', marginTop: 3, minWidth: 0 }}>
                    <MapLink address={sel.location} />
                  </div>
                </div>
                <div style={{ fontFamily: BG, fontWeight: 700, fontSize: 22, letterSpacing: '-0.02em', color: 'white' }}>{sel.contractAmt}</div>
              </div>
              <div onClick={() => setSelectedId(null)} style={{ position: 'absolute', top: 12, right: 12, width: 30, height: 30, borderRadius: 9, background: 'rgba(255,255,255,0.2)', display: 'grid', placeItems: 'center', cursor: 'pointer', backdropFilter: 'blur(8px)' }}>
                <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><line x1={18} y1={6} x2={6} y2={18} /><line x1={6} y1={6} x2={18} y2={18} /></svg>
              </div>
            </div>

            <ProjectHoldPanel
              project={sel}
              open={holdFormFor === sel.id}
              canManage={canManage}
              onOpen={() => setHoldFormFor(sel.id)}
              onClose={() => setHoldFormFor(null)}
              onSaved={(u) => setProjects((prev) => prev.map((x) => (x.id === u.id ? { ...x, ...u } as Project : x)))}
            />

            {/* Tabs (Oct 26 review notes) */}
            {(() => {
              const tabs: { key: string; label: string; title: string; on: boolean; go: () => void; show?: boolean }[] = [
                { key: 'overview', label: 'Overview', title: 'Project details, site access, money and special actions at a glance', on: tab === 'overview', go: () => setTab('overview') },
                { key: 'tasks', label: 'Special Actions', title: 'Tasks, RFIs, meetings, FOR RECORD, change orders and approvals for this project', on: tab === 'tasks' || tab === 'rfis', go: () => openWork(workView) },
                { key: 'crm', label: 'CRM', title: 'The lead this project came from: its history, notes and files (read-only)', on: tab === 'crm', go: () => setTab('crm') },
                { key: 'design', label: 'Design', title: 'The design phases on the Phase Board, and the Project Program', on: tab === 'phases' || tab === 'program', go: () => setTab('phases') },
                { key: 'precon', label: 'Precon', title: 'Schedule, estimating and selections for this project', on: tab === 'precon', go: () => setTab('precon') },
                { key: 'build', label: 'Build', title: 'The construction phases on the Phase Board, and daily reports', on: tab === 'build', go: () => setTab('build') },
                { key: 'financial', label: 'Financials', title: 'Contract, change orders, billing and job cost', on: tab === 'financial', go: () => { setFinStart('sov'); setTab('financial'); }, show: finView },
                { key: 'subs', label: 'People', title: 'Everyone on the project by phase, subcontracts and guest access', on: tab === 'subs' || tab === 'guests', go: () => setTab('subs') },
                { key: 'files', label: 'Files', title: "Every file on this project -- its lead's, the client's, its tasks', RFIs' and the Plan & File Room", on: tab === 'files', go: () => setTab('files') },
              ];
              return (
                <div role="tablist" aria-label="Project" style={{ display: 'flex', gap: 0, borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)', padding: '0 12px', flexShrink: 0, overflowX: 'auto', scrollbarWidth: 'thin' }}>
                  {tabs.filter((t) => t.show !== false).map((t) => (
                    <div key={t.key} role="tab" aria-selected={t.on} title={t.title} onClick={t.go}
                      style={{ flexShrink: 0, padding: '11px 12px', fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', borderBottom: '2px solid ' + (t.on ? 'var(--forest)' : 'transparent'), color: t.on ? 'var(--ink)' : 'var(--muted)' }}>{t.label}</div>
                  ))}
                </div>
              );
            })()}
            {/* Design and Build each hold a Phase Board (their own phases) and their other tools. */}
            {(tab === 'phases' || tab === 'program' || tab === 'build' || tab === 'precon') && (
              <div role="tablist" aria-label="Phase tools" style={{ display: 'flex', gap: 6, padding: '12px 24px 0', flexWrap: 'wrap' }}>
                {(tab === 'build'
                  ? [['build', 'Phase Board', true], ['reports', 'Daily reports', true]] as const
                  : tab === 'precon' ? [] as const
                    : [['phases', 'Phase Board', true], ['program', 'Project Program', !sel.programOff]] as const
                ).filter(([, , show]) => show).map(([k, label]) => {
                  const on = k === tab;
                  return (
                    <button key={k} type="button" role="tab" aria-selected={on}
                      onClick={() => { if (k === 'reports') navigate(`/daily_reports?project=${sel.id}`); else setTab(k as typeof tab); }}
                      style={{ padding: '5px 12px', borderRadius: 999, border: '1px solid ' + (on ? 'var(--forest)' : 'rgba(var(--rgb-shade), 0.12)'), background: on ? 'var(--forest)' : 'var(--surface)', color: on ? '#fff' : 'var(--body)', fontFamily: 'inherit', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                      {label}{k === 'reports' ? ' ↗' : ''}
                    </button>
                  );
                })}
              </div>
            )}

            {tab === 'overview' ? (
              <div>
                <WorkGlance projectId={sel.id} showRfis={rfiView} showChanges={finView} onOpen={openWork} />
                <div style={{ padding: '0 28px' }}><LinkedMail entityType="project" entityId={sel.id} /></div>
                <div style={{ padding: '24px 28px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                  <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)', marginBottom: 14 }}>Project Details</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    {fields.map((r) => (
                      <div key={r[0]} style={{ padding: '12px 14px', background: 'var(--panel)', borderRadius: 10 }}>
                        <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>{r[0]}</div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>{r[1]}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <SiteAccess key={sel.id} value={sel.siteAccess || ''} canEdit={canManage} onSave={saveSiteAccess} />
                {introLead && <div style={{ padding: '14px 28px 0' }}><ClientScore score={(introLead as any).fitScore} /></div>}
                {introLead && <LeadSummary lead={introLead} />}
                <div style={{ padding: '20px 28px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                  <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)', marginBottom: 8 }}>Scope of Work</div>
                  <div style={{ padding: '12px 14px', background: 'var(--panel)', borderRadius: 10, fontSize: 13, lineHeight: 1.6, color: 'var(--body)' }}>{sel.scope}</div>
                </div>
                {sel.progress > 0 && (
                  <div style={{ padding: '20px 28px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                      <span style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)' }}>Progress</span>
                      <span style={{ fontFamily: BG, fontWeight: 700, fontSize: 18 }}>{sel.progress}%</span>
                    </div>
                    <div style={{ height: 8, background: 'var(--sand)', borderRadius: 999, overflow: 'hidden' }}><div style={{ height: '100%', borderRadius: 999, background: stColor, width: sel.progress + '%' }} /></div>
                  </div>
                )}
                {finView && <MoneyGlance projectId={sel.id} onOpen={() => setTab('financial')} />}
                <ProjectAuditTrail key={'audit-' + sel.id} projectId={sel.id} />
                <div style={{ padding: '20px 28px', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {introLead && <TextClient entityType="project" entityId={String(sel.id)} phone={introLead.phone} clientName={introLead.leadName} projectTitle={sel.name} />}
                  {/* Nov 23: Edit shown, the rest under More ▾. */}
                  <ButtonBar
                    primary={canManage ? <div role="button" onClick={() => openEdit(sel)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 16px', borderRadius: 999, fontSize: 13, fontWeight: 600, cursor: 'pointer', background: 'var(--forest)', color: 'white', boxShadow: '0 4px 14px rgba(210,130,46,0.3)' }}>Edit</div> : undefined}
                    items={[
                      { label: 'Open Phase Board', onClick: () => setTab('phases') },
                      { label: 'Project files', onClick: () => navigate(`/planroom?project=${sel.id}`) },
                      { label: 'Turn the Project Program on', hidden: !(canManage && sel.programOff), title: 'This project doesn’t use the Project Program workbook. Its answers were kept.', onClick: () => setProgramOff(false) },
                      { label: 'Delete project', danger: true, hidden: !canManage, onClick: () => deleteProject(sel) },
                    ]} />
                </div>
              </div>
            ) : tab === 'crm' ? (
              <div style={{ padding: '20px 24px', flex: 1, overflowY: 'auto' }}>
                <ProjectCrmPhase leadId={sel.leadId || null} onOpen={() => sel.leadId && navigate(`/pipeline?open=${encodeURIComponent(sel.leadId)}`)} />
              </div>
            ) : tab === 'precon' ? (
              <div style={{ padding: '16px 24px 20px', flex: 1, overflowY: 'auto', display: 'grid', gap: 12, alignContent: 'start' }}>
                <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>Pre-construction for {sel.name}: the schedule, estimating and selections.</div>
                {[
                  { title: 'Schedule', body: 'Every phase of this project on the timeline, with its dates.', action: 'Open the schedule', to: `/schedule?project=${sel.id}`, ready: true },
                  { title: 'Estimating', body: 'This project’s estimates, built like the team’s spreadsheet: scopes, sub and markup columns, General Requirements, profit and contingency.', action: 'Open Estimating', to: `/estimating?project=${sel.id}`, ready: true },
                  { title: 'Selections & Specifications', body: 'The library, selections, orders and tracking. Not built in ODIN yet.', action: 'Open Selections', to: '/selections', ready: false },
                ].map((c) => (
                  <div key={c.title} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', borderRadius: 12, border: '1px solid rgba(var(--rgb-shade), 0.1)', background: 'var(--surface)' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink)' }}>{c.title}{!c.ready && <span style={{ marginLeft: 8, fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: 'var(--c-efede8)', color: 'var(--muted)' }}>Coming</span>}</div>
                      <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 3 }}>{c.body}</div>
                    </div>
                    <button type="button" onClick={() => navigate(c.to)} style={{ padding: '8px 14px', borderRadius: 999, border: '1px solid rgba(var(--rgb-shade), 0.14)', background: 'var(--surface)', fontFamily: 'inherit', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', color: 'var(--body)' }}>{c.action} →</button>
                  </div>
                ))}
              </div>
            ) : tab === 'program' ? (
              <div style={{ padding: '20px 24px', flex: 1, overflowY: 'auto' }}>
                {canManage && (
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
                    <span onClick={() => { if (window.confirm(`Turn off the Project Program for ${sel.name}? The tab is hidden; anything already filled in is kept and comes back if you turn it on again (Overview).`)) setProgramOff(true); }}
                      style={{ fontSize: 12, color: 'var(--muted)', cursor: 'pointer' }}>Not needed on this project? Turn off</span>
                  </div>
                )}
                <ProjectProgram
                  projectId={sel.id}
                  projectName={sel.name}
                  contractApproved={sel.contractApproved}
                  defaultTo={introLead?.email || ''}
                  initialStep={programStep}
                  prefill={buildPrefill(sel, introLead)}
                  clientPersonality={introLead?.clientPersonality || ''}
                  clientName={introLead?.goByName || introLead?.leadName || ''}
                  linkedTasks={(boardTasks as any[])
                    .map((t) => ({ stepKey: stepForTaskId(t.id) || '', id: t.id, title: t.title, done: isTaskDone(t) }))
                    .filter((t) => t.stepKey)}
                  onToggleTask={(id: string, done: boolean) => saveTask(id, { completed: done })}
                />
              </div>
            ) : tab === 'tasks' || tab === 'rfis' ? (
              <div style={{ padding: '20px 24px', flex: 1, overflowY: 'auto' }}>
                {/* Nov 17: RFIs, decisions and change orders sent to the client together, signed once. */}
                {canManage && <div style={{ marginBottom: 16 }}><ClientApprovals projectId={sel.id} /></div>}
                <TasksAndRfis projectId={sel.id} projectName={sel.name} showRfis={rfiView} showChanges={finView} view={tab === 'rfis' ? 'rfis' : workView} onView={openWork} />
              </div>
            ) : tab === 'files' ? (
              <div style={{ padding: '20px 24px', flex: 1, overflowY: 'auto' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
                  <div style={{ fontSize: 12.5, color: 'var(--muted)', flex: 1, minWidth: 240 }}>Everything on this project in one list, numbered in the order it was added — including what came in while it was a lead.</div>
                  <div onClick={() => navigate(`/planroom?project=${sel.id}`)} style={{ padding: '8px 14px', borderRadius: 999, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', background: 'var(--forest)', color: 'white' }}>Open the Plan &amp; File Room</div>
                </div>
                <AllFiles projectId={sel.id} />
              </div>
            ) : tab === 'subs' || tab === 'guests' ? (
              // Project People (Oct 27 sync): who's on the project -- consultants, subs, client -- their subcontracts, and guest access, in one place.
              <div style={{ padding: '20px 24px', flex: 1, overflowY: 'auto', display: 'grid', gap: 18, alignContent: 'start' }}>
                <ProjectTeam projectId={sel.id} />
                {/* Nov 17: which workers report to which supervisor here. */}
                <SiteCrews projectId={sel.id} />
                <ProjectPeople projectName={sel.name} />
                <ProjectSubcontractors projectId={sel.id} onAddSubcontract={finView ? () => { setFinStart('subcontracts'); setTab('financial'); } : undefined} />
                {canManage && <div style={{ margin: '0 -24px' }}><GuestAccessPanel projectId={sel.id} /></div>}
              </div>
            ) : tab === 'financial' ? (
              <div style={{ padding: '20px 24px', flex: 1, overflowY: 'auto', background: 'var(--panel)' }}>
                <ProjectFinancials key={`${sel.id}-${finStart}`} projectId={sel.id} initialView={finStart} />
              </div>
            ) : (
              <div style={{ padding: '20px 16px', overflowX: 'auto', flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                    {workflow.length
                      ? `${workflow.length} phases · ${workflow.reduce((a, w) => a + w.count, 0)} tasks${
                          workflow.reduce((a, w) => a + w.weeks, 0)
                            ? ` · ${workflow.reduce((a, w) => a + w.weeks, 0)} weeks estimated`
                            : ''}`
                      : 'This project has no programme yet.'}
                  </span>
                  {hiddenPhaseCount > 0 && (
                    <span onClick={() => setShowHiddenPhases(!showHiddenPhases)} style={{ fontSize: 11.5, color: 'var(--forest)', fontWeight: 700, cursor: 'pointer' }}>
                      {showHiddenPhases ? `Hide the ${hiddenPhaseCount} hidden phase${hiddenPhaseCount > 1 ? 's' : ''}` : `${hiddenPhaseCount} hidden phase${hiddenPhaseCount > 1 ? 's' : ''} · Show`}
                    </span>
                  )}
                  {structures.length > 1 && (
                    <div aria-label="Structure" style={{ display: 'flex', gap: 3, padding: 3, background: 'var(--c-efede8)', borderRadius: 999 }}>
                      {structures.map((st) => (
                        <div key={st.key} onClick={() => setStructure(st.key)} onDoubleClick={() => editStructure(st.key)} title="Double-click to rename or remove"
                          style={{ padding: '5px 13px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', background: structure === st.key ? 'var(--seg-on)' : 'transparent', color: structure === st.key ? 'var(--ink)' : 'var(--muted)' }}>
                          {st.name}
                        </div>
                      ))}
                    </div>
                  )}
                  <span onClick={addStructure} title="A second building on the lot, e.g. an ADU, with its own phases" style={{ fontSize: 11.5, color: 'var(--forest)', fontWeight: 700, cursor: 'pointer' }}>+ Structure</span>
                  <div style={{ marginLeft: 'auto', display: 'flex', gap: 3, padding: 3, background: 'var(--c-efede8)', borderRadius: 999 }}>
                    {(['board', 'list'] as const).map((v) => (
                      <div
                        key={v}
                        onClick={() => setPhaseView(v)}
                        style={{ padding: '5px 13px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', textTransform: 'capitalize', background: phaseView === v ? 'var(--seg-on)' : 'transparent', color: phaseView === v ? 'var(--ink)' : 'var(--muted)', boxShadow: phaseView === v ? '0 1px 3px rgba(var(--rgb-shade), 0.1)' : 'none' }}
                      >
                        {v}
                      </div>
                    ))}
                  </div>
                  <div
                    onClick={applying || !sel ? undefined : () => applyProgramme(sel.id)}
                    title="Add any phases and tasks the template has that this project is missing. Nothing is removed."
                    style={{ padding: '7px 14px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: applying ? 'default' : 'pointer', border: '1px solid rgba(var(--rgb-shade), 0.12)', color: 'var(--forest)', background: 'var(--surface)' }}
                  >
                    {applying ? 'Applying…' : 'Apply programme template'}
                  </div>
                </div>
                {phaseView === 'board' ? (<>
                {/* Wizard step indicator */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 0, marginBottom: 16, padding: '0 4px' }}>
                  {workflow.map((step) => (
                    <div key={step.id} style={{ display: 'flex', alignItems: 'center', flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <div style={{ width: 22, height: 22, borderRadius: 999, background: step.statusBg, border: '2px solid ' + step.statusC, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                          {step.isComplete && <svg width={10} height={10} viewBox="0 0 24 24" fill="none" style={{ stroke: step.statusC }} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>}
                          {step.isLocked && <svg width={9} height={9} viewBox="0 0 24 24" fill="none" stroke="#9AA39D" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><rect x={3} y={11} width={18} height={11} rx={2} ry={2} /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>}
                        </div>
                        <span style={{ fontSize: 10, fontWeight: 600, color: step.statusC, whiteSpace: 'nowrap' }}>{step.name}</span>
                      </div>
                      <div style={{ flex: 1, height: 2, background: step.statusBg, margin: '0 6px', minWidth: 8 }} />
                    </div>
                  ))}
                </div>

                {/* Phase columns */}
                <div style={{ display: 'flex', gap: 12, minWidth: 'max-content' }}>
                  {workflow.map((phase) => (
                    <div key={phase.id} style={{ width: 220, flexShrink: 0, background: 'var(--panel)', borderRadius: 'var(--r-12)', border: '1px solid rgba(var(--rgb-shade), 0.04)', display: 'flex', flexDirection: 'column', maxHeight: 'calc(100vh - 340px)', opacity: phase.headerOpacity }}>
                      <div style={{ padding: '12px 12px 8px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                          <div style={{ width: 8, height: 8, borderRadius: 3, background: phase.color, flexShrink: 0 }} />
                          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{phase.name}</div>
                          <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', background: 'rgba(var(--rgb-shade), 0.06)', padding: '2px 7px', borderRadius: 999 }}>{phase.count}</span>
                          {canManage && (() => {
                            const hidden = !!boardPhases.find((p) => p.id === phase.id)?.hiddenAt;
                            return (
                              <span onClick={() => { if (hidden || window.confirm(`Hide "${phase.name}" on this project's board? Its tasks are kept, and "Show" brings it back.`)) setPhaseHidden(phase.id, !hidden); }}
                                title={hidden ? 'Show this phase on the board again' : "Hide this phase -- this project doesn't use it"}
                                style={{ cursor: 'pointer', color: hidden ? 'var(--forest)' : 'var(--c-9aa39d)', fontSize: 10, fontWeight: 700, display: 'grid', placeItems: 'center' }}>
                                {hidden ? 'Unhide' : <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" /><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" /><line x1={1} y1={1} x2={23} y2={23} /></svg>}
                              </span>
                            );
                          })()}
                        </div>
                        <div style={{ fontSize: 9.5, color: 'var(--c-9aa39d)', marginBottom: 6 }}>
                          {phase.weeks
                            ? `${phase.weeks} wks · week ${phase.weekFrom}–${phase.weekTo}`
                            : 'No estimate'}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <div style={{ flex: 1, height: 4, background: 'rgba(var(--rgb-shade), 0.06)', borderRadius: 999, overflow: 'hidden' }}><div style={{ height: '100%', borderRadius: 999, background: phase.color, width: phase.progress + '%', transition: 'width 0.3s' }} /></div>
                          <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 9, fontWeight: 600, background: phase.statusBg, color: phase.statusC }}>{phase.statusLabel}</span>
                        </div>
                      </div>
                      <div style={{ padding: 6, flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5, opacity: phase.isLocked ? 0.7 : 1 }}>
                          {phase.tasks.map((pt) => {
                            const sc = WF_ST_COLORS[pt.status];
                            const done = pt.status === 'Done';
                            if (phase.isComplete && done) {
                              return (
                                <div key={pt.title} onClick={() => openPhaseTask(pt, phase)} style={{ background: 'var(--c-edf4ec)', borderRadius: 8, padding: '9px 10px', border: '1px solid rgba(5,150,105,0.08)', cursor: 'pointer' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <svg width={12} height={12} viewBox="0 0 24 24" fill="none" style={{ stroke: 'var(--success-deep)' }} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                                    <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--body)' }}>{pt.title}</span>
                                  </div>
                                </div>
                              );
                            }
                            return (
                              <div key={pt.title} onClick={() => openPhaseTask(pt, phase)} style={{ background: 'var(--surface)', borderRadius: 8, padding: '9px 10px', border: '1px solid rgba(var(--rgb-shade), 0.05)', boxShadow: '0 1px 3px rgba(var(--rgb-shade), 0.04)', cursor: 'pointer' }}>
                                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--ink)', lineHeight: 1.4, marginBottom: 6 }}>{pt.title}</div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 5 }}>
                                  <span style={{ padding: '1px 6px', borderRadius: 999, fontSize: 8, fontWeight: 600, background: TEAM_BGS[pt.team] || '#EFEDE8', color: TEAM_COLORS[pt.team] || '#7E9B93' }}>{pt.team}</span>
                                  {pt.auto && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 3, padding: '1px 6px', borderRadius: 999, background: 'var(--amber-light)', border: '1px solid rgba(245,158,11,0.2)' }}>
                                      <svg width={8} height={8} viewBox="0 0 24 24" fill="none" stroke="#D2822E" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" /></svg>
                                      <span style={{ fontSize: 7, fontWeight: 700, color: '#93520F' }}>AUTO</span>
                                    </div>
                                  )}
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                                  <span style={{ padding: '2px 7px', borderRadius: 999, fontSize: 9, fontWeight: 600, background: sc.bg, color: sc.c }}>{pt.status}</span>
                                  {pt.start && (
                                    <span style={{ fontSize: 9, color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 2 }}>
                                      <svg width={8} height={8} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><rect x={3} y={4} width={18} height={18} rx={2} ry={2} /><line x1={16} y1={2} x2={16} y2={6} /><line x1={8} y1={2} x2={8} y2={6} /><line x1={3} y1={10} x2={21} y2={10} /></svg>
                                      {pt.start} – {pt.end}
                                    </span>
                                  )}
                                  <span style={{ fontSize: 9, color: 'var(--muted)', marginLeft: 'auto', fontWeight: 600 }}>{pt.dur}</span>
                                </div>
                                {pt.assignee && (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 5 }}>
                                    <div style={{ width: 16, height: 16, borderRadius: 999, background: 'var(--sidebar)', display: 'grid', placeItems: 'center', fontSize: 7, fontWeight: 700, color: 'white' }}>{initials(pt.assignee)}</div>
                                    <span style={{ fontSize: 9, color: 'var(--muted)' }}>{pt.assignee}</span>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  ))}
                </div>
                </>) : (
                  /* List view: the same programme, read as rows grouped by phase. */
                  <div style={{ minWidth: 720 }}>
                    {workflow.map((phase) => {
                      const shut = shutPhases.includes(phase.id);
                      const GRID = 'minmax(240px, 1fr) 150px 112px 150px 132px';
                      return (
                        <div key={phase.id} style={{ marginBottom: 14, border: '1px solid rgba(var(--rgb-shade), 0.07)', borderRadius: 11, overflow: 'hidden', background: 'var(--surface)' }}>
                          <div
                            onClick={() => setShutPhases((prev) => (shut ? prev.filter((x) => x !== phase.id) : [...prev, phase.id]))}
                            style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', background: 'var(--c-f7f9f7)', borderLeft: `3px solid ${phase.color}`, cursor: 'pointer' }}
                          >
                            <span style={{ fontSize: 9, color: 'var(--c-9aa39d)', transform: shut ? 'none' : 'rotate(90deg)', transition: 'transform 0.15s' }}>&#9654;</span>
                            <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink)' }}>{phase.name}</span>
                            <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', background: 'rgba(var(--rgb-shade), 0.06)', padding: '2px 7px', borderRadius: 999 }}>{phase.count}</span>
                            <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 9, fontWeight: 600, background: phase.statusBg, color: phase.statusC }}>{phase.statusLabel}</span>
                            <span style={{ marginLeft: 'auto', fontSize: 10.5, color: 'var(--c-9aa39d)' }}>
                              {phase.weeks ? `${phase.weeks} wks · week ${phase.weekFrom}–${phase.weekTo}` : 'No estimate'}
                            </span>
                            <span style={{ fontSize: 10.5, color: 'var(--muted)', fontWeight: 600 }}>{phase.doneCount}/{phase.count} done</span>
                          </div>
                          {!shut && (
                            <div style={{ opacity: phase.isLocked ? 0.7 : 1 }}>
                              <div style={{ display: 'grid', gridTemplateColumns: GRID, gap: 8, padding: '7px 12px 7px 26px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)', fontSize: 9.5, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--c-9aa39d)' }}>
                                <span>Name</span><span>Role</span><span>Status</span><span>Assignee</span><span>Dates</span>
                              </div>
                              {phase.tasks.length === 0 && (
                                <div style={{ padding: '12px 26px', fontSize: 11.5, color: 'var(--c-9aa39d)' }}>No tasks in this phase yet.</div>
                              )}
                              {phase.tasks.map((pt) => {
                                const sc = WF_ST_COLORS[pt.status] || { bg: '#EFEDE8', c: '#7E9B93' };
                                const done = pt.status === 'Done';
                                return (
                                  <div
                                    key={pt.title}
                                    onClick={() => openPhaseTask(pt, phase)}
                                    style={{ display: 'grid', gridTemplateColumns: GRID, gap: 8, alignItems: 'center', padding: '9px 12px 9px 26px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.04)', cursor: 'pointer', background: done ? '#FBFDFA' : 'var(--surface)' }}
                                  >
                                    <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, fontWeight: 500, color: done ? 'var(--body)' : 'var(--ink)' }}>
                                      <svg width={12} height={12} viewBox="0 0 24 24" fill="none" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" style={{ stroke: done ? 'var(--success-deep)' : 'var(--c-c9cdc9)', flexShrink: 0 }}><circle cx={12} cy={12} r={10} /><polyline points="9 12 11.5 14.5 16 10" /></svg>
                                      {pt.title}
                                    </span>
                                    <span>
                                      {pt.team && (
                                        <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 9.5, fontWeight: 600, background: TEAM_BGS[pt.team] || '#EFEDE8', color: TEAM_COLORS[pt.team] || '#7E9B93' }}>{pt.team}</span>
                                      )}
                                    </span>
                                    <span><span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 9.5, fontWeight: 600, background: sc.bg, color: sc.c }}>{pt.status}</span></span>
                                    <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--muted)' }}>
                                      {pt.assignee ? (
                                        <>
                                          <span style={{ width: 18, height: 18, borderRadius: 999, background: 'var(--sidebar)', display: 'grid', placeItems: 'center', fontSize: 7.5, fontWeight: 700, color: 'white', flexShrink: 0 }}>{initials(pt.assignee)}</span>
                                          {pt.assignee}
                                        </>
                                      ) : <span style={{ color: 'var(--c-c9cdc9)' }}>Unassigned</span>}
                                    </span>
                                    <span style={{ fontSize: 10.5, color: pt.start ? 'var(--muted)' : 'var(--c-c9cdc9)' }}>{pt.start ? `${pt.start} – ${pt.end}` : 'No dates'}</span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Phase-task detail panel */}
      {selPt && (() => {
        const { pt, phaseName, phaseColor } = selPt;
        // The card is a projection; this is the row it came from, and what the
        // panel actually edits. Absent only for the demo fixture project.
        const live: any = (boardTasks as any[]).find((t) => t.id && t.id === pt.id) || null;
        const fieldBox = (label: string, body: React.ReactNode) => (
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 5 }}>{label}</div>
            {body}
          </div>
        );
        const sc = WF_ST_COLORS[pt.status] || { bg: '#EFEDE8', c: '#7E9B93' };
        const row = (label: string, value: React.ReactNode) => (
          <div style={{ padding: '12px 14px', background: 'var(--panel)', borderRadius: 10 }}>
            <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>{label}</div>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>{value}</div>
          </div>
        );
        // The intake task surfaces the full initial-question detail captured in
        // Leads. Rows saved before the task was renamed still carry the old
        // title, so both are matched.
        const isIntake = pt.title === 'Project Info' || pt.title === 'Press Release & Project Info';
        const isIntroLetter = pt.title === 'Introduction Letter';
        // The programme's drafting step is where the Project Program is filled
        // in, so send people there rather than leaving them to find the tab.
        const isProgramDraft = pt.title === 'Project Program DRAFT';
        const lead = isIntake && sel?.leadId ? leads.find((l) => String(l.id) === String(sel.leadId)) : null;
        const intakeSections: { title: string; rows: [string, string][] }[] = lead ? [
          { title: '1. Contact', rows: [['Lead Name', lead.leadName], ['Business / Project Name', lead.businessName || '—'], ['Pronunciation', lead.namePronunciation], ['Phone', lead.phone], ['Email', lead.email], ['Primary Point of Contact', lead.primaryPointOfContact]] },
          { title: '2. Second Contact', rows: [['Has second contact', lead.secondPointOfContact], ['Name', lead.nameOfSecondContact], ['Phone', lead.phoneOfSecondContact], ['Email', lead.emailOfSecondContact], ['Relationship', lead.relationshipOfSecondContact]] },
          { title: '3. Communication', rows: [['Decision Makers', lead.decisionMakers], ['Preferred Method', lead.preferredContactMethod], ['Lead Source', lead.leadSource]] },
          { title: '4. Location', rows: [['Street Address', lead.projectStreetAddress], ['Street Name', lead.projectStreetName], ['City', lead.projectCity], ['ZIP', lead.projectZipCode], ['County', lead.countyLocation]] },
          { title: '5. Project', rows: [['Property Type', lead.propertyType], ['Potential Project Type', lead.potentialProjectType], ['Homework Completed', (lead.homeworkCompleted || []).join(', ')], ['Vision / Scope', lead.projectVision]] },
          { title: '6. Budget & Timeline', rows: [['Reason for Project', lead.reasonForProject], ['Budget Position', lead.budgetPosition], ['Funding Status', lead.fundingStatus], ['Desired Start', lead.desiredStart], ['Design Duration', (lead as any).designDuration], ['Construction Duration', (lead as any).constructionDuration], ['Expected Duration', lead.expectedDuration], ['Length of Ownership', lead.expectedLengthOfOwnership]] },
          { title: '7. Client Profile', rows: [['Client Personality', lead.clientPersonality]] },
        ].map((s) => ({ title: s.title, rows: s.rows.filter(([, v]) => v && String(v).trim()) as [string, string][] })).filter((s) => s.rows.length > 0) : [];
        // Edits collect in a draft and save 3 seconds after typing stops, or at
        // once with Save; closing the panel or opening another task saves too.
        return (
          <DraftScope key={live?.id || 'demo'} record={live} fields={PT_FIELDS} enabled={canManage} label="task"
            save={(changes) => api.projectTasks.update(live.id, { ...changes, deferNotify: true })} onSaved={putTask}>
          {({ draft: d, set, auto, applied }) => (
          <div onClick={() => setSelPt(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(var(--rgb-shade), 0.45)', zIndex: 160, display: 'flex', justifyContent: 'flex-end', animation: 'fadeIn 0.15s ease' }}>
            <div onClick={(e) => e.stopPropagation()} style={{ width: 'min(440px, 96vw)', height: '100%', background: 'var(--surface)', overflowY: 'auto', boxShadow: '-24px 0 60px rgba(var(--rgb-shade), 0.2)', animation: 'scaleIn 0.2s ease' }}>
              {live && canManage && (
                <div style={{ position: 'sticky', top: 0, zIndex: 2, background: 'var(--surface)', padding: '10px 22px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                  <SaveBar auto={auto} onDone={() => { void api.projectTasks.notify(live.id).catch(() => undefined); setSelPt(null); }} />
                </div>
              )}
              <div style={{ padding: '18px 22px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)', display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                <div style={{ width: 9, height: 9, borderRadius: 3, background: phaseColor, marginTop: 6, flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>{phaseName}</div>
                  <div style={{ fontFamily: BG, fontSize: 18, fontWeight: 700, color: 'var(--ink)', lineHeight: 1.3 }}>{pt.title}</div>
                  {live && <div style={{ marginTop: 6 }}><OriginatorLine label="Assigner" project={sel?.name} by={(live as any).createdByName || createdByOf(live as any)?.by} at={createdByOf(live as any)?.at || (live as any).createdAt} number={numberOf(live as any) || null} /></div>}
                </div>
                <CloseButton onClick={() => setSelPt(null)} />
              </div>

              <div style={{ padding: '16px 22px', display: 'flex', gap: 6, flexWrap: 'wrap', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                <span style={{ padding: '4px 11px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: sc.bg, color: sc.c }}>{pt.status}</span>
                <span style={{ padding: '4px 11px', borderRadius: 999, fontSize: 11, fontWeight: 600, background: TEAM_BGS[pt.team] || '#EFEDE8', color: TEAM_COLORS[pt.team] || '#7E9B93' }}>{pt.team}</span>
                {pt.auto && <span style={{ padding: '4px 11px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: 'var(--amber-light)', color: '#93520F' }}>⚡ AUTO</span>}
              </div>

              {isProgramDraft && (
                <div style={{ padding: '16px 22px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                  <div style={{ fontSize: 12, color: 'var(--body)', lineHeight: 1.55, marginBottom: 10 }}>
                    This step produces the Project Program — the title page, parcel and zoning research,
                    goals, budgets, schedule and AEC team, as nine steps.
                  </div>
                  <div
                    onClick={() => { setSelPt(null); setTab('program'); }}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '10px 18px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: 'pointer', background: 'var(--forest)', color: 'white' }}
                  >
                    <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
                    Open Project Program
                  </div>
                </div>
              )}
              {!isIntroLetter && live && (
                <div style={{ padding: '16px 22px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                  {fieldBox('Assignee', (
                    <AssigneePicker
                      valueId={d.assigneeId}
                      valueName={d.assignee}
                      disabled={!canManage}
                      onChange={(u: any) => set({ assigneeId: u?.id ?? '', assignee: u?.name ?? '' })}
                    />
                  ))}
                  <div style={{ gridColumn: '1 / -1' }}>
                    {fieldBox('Collaborative', (
                      <CollaboratorPicker value={d.collaborators} assigneeId={d.assigneeId} disabled={!canManage} onChange={(collaborators) => set({ collaborators })} />
                    ))}
                  </div>
                  {fieldBox('Status', (
                    <select disabled={!canManage} value={d.status || 'Not started'} title={STATUS_HINT[(d.status || 'Not started') as TaskStatus]} style={inputStyle}
                      onChange={(e) => {
                        const patch = { status: e.target.value, completed: isTaskDone({ status: e.target.value }) };
                        // Putting it on hold asks why (the reason is required).
                        if (patch.status === 'On hold' && d.status !== 'On hold') { void askHoldReason(pt.title).then((holdReason) => { if (holdReason) set({ ...patch, holdReason }); }); return; }
                        set(patch);
                      }}>
                      {TASK_STATUSES.map((st) => <option key={st} value={st}>{statusLabel(st)}</option>)}
                    </select>
                  ))}
                  {d.status === 'On hold' && (
                    <div style={{ gridColumn: '1 / -1' }}>
                      {fieldBox('Why is it on hold? (required)', (
                        <textarea value={d.holdReason || ''} disabled={!canManage} onChange={(e) => set({ holdReason: e.target.value })} rows={2} placeholder="e.g. Waiting on the client’s tile selection" aria-label="Why is it on hold"
                          style={{ ...inputStyle, width: '100%', resize: 'vertical', background: 'var(--amber-light)' }} />
                      ))}
                    </div>
                  )}
                  {fieldBox('Due date', (
                    <>
                      <input type="date" disabled={!canManage} value={d.dueDate || ''} onChange={(e) => { const k = live?.id || ''; const r = linkPriorityDue({ priority: d.priority, dueDate: d.dueDate, auto: ptAutoPD.current[k] }, { dueDate: e.target.value }); ptAutoPD.current[k] = r.auto; set({ dueDate: r.dueDate, priority: r.priority }); }} style={inputStyle} />
                      {ptAutoPD.current[live?.id || ''] === 'due' && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>Set from the priority — change it if you need to</div>}
                    </>
                  ))}
                  {fieldBox('Priority', (
                    <>
                      <select disabled={!canManage} value={d.priority || ''} title={d.priority ? PRIORITY_HINT[d.priority as Priority] : 'Picking a priority fills in the due date'}
                        onChange={(e) => { const k = live?.id || ''; const r = linkPriorityDue({ priority: d.priority, dueDate: d.dueDate, auto: ptAutoPD.current[k] }, { priority: e.target.value as Priority | '' }); ptAutoPD.current[k] = r.auto; set({ priority: r.priority, dueDate: r.dueDate }); }} style={inputStyle}>
                        <option value="">None</option>
                        {TASK_PRIORITIES.map((pr) => <option key={pr} value={pr}>{priorityOption(pr)}</option>)}
                      </select>
                      {ptAutoPD.current[live?.id || ''] === 'priority' && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>Set from the due date</div>}
                      <PriorityHelp value={d.priority} />
                    </>
                  ))}
                  {fieldBox('Role', (
                    <select
                      disabled={!canManage}
                      value={d.team || ''}
                      onChange={(e) => set({ team: e.target.value })}
                      style={inputStyle}
                    >
                      <option value="">None</option>
                      {/* A role this task already carries that the roles list
                          no longer offers stays selectable, so switching to a
                          dropdown never silently drops what a task had. */}
                      {d.team && !teams.includes(d.team) && (
                        <option value={d.team}>{d.team} (not a current role)</option>
                      )}
                      {teams.map((tm) => <option key={tm} value={tm}>{tm}</option>)}
                    </select>
                  ))}
                  {fieldBox('Dates', (
                    <div style={{ fontSize: 12, color: pt.start ? 'var(--body)' : 'var(--c-9aa39d)', padding: '9px 0' }}>{pt.start ? `${pt.start} – ${pt.end}` : 'Not scheduled'}</div>
                  ))}
                </div>
              )}
              {!isIntroLetter && !live && (
                <div style={{ padding: '16px 22px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  {row('Assignee', pt.assignee || '—')}
                  {row('Duration', pt.dur || '—')}
                  {row('Start', pt.start || '—')}
                  {row('End', pt.end || '—')}
                </div>
              )}

              {pt.autoLabel && (
                <div style={{ padding: '0 22px 16px' }}>
                  {row('Automation', pt.autoLabel)}
                </div>
              )}

              {Array.isArray(pt.deps) && pt.deps.length > 0 && (
                <div style={{ padding: '0 22px 20px' }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>Depends on</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {pt.deps.map((d: string) => (
                      <div key={d} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '8px 10px', background: 'var(--panel)', borderRadius: 8, fontSize: 12, color: 'var(--body)' }}>
                        <svg width={11} height={11} viewBox="0 0 24 24" fill="none" style={{ stroke: 'var(--muted)' }} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><polyline points="9 6 15 12 9 18" /></svg>
                        {d}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Intake questionnaire captured in Leads (shown on the Project Info task) */}
              {isIntake && (
                <div style={{ padding: '4px 22px 24px', borderTop: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '16px 0 12px' }}>
                    <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="#173326" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1={16} y1={13} x2={8} y2={13} /><line x1={16} y1={17} x2={8} y2={17} /></svg>
                    <div style={{ fontFamily: BG, fontSize: 14, fontWeight: 700, color: 'var(--ink)' }}>Initial Question Intake</div>
                  </div>
                  {!sel?.leadId ? (
                    <div style={{ padding: '12px 14px', background: 'var(--panel)', borderRadius: 10, fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
                      No lead linked to this project — pick the lead whose initial questions were captured for it.{leadPicker}
                    </div>
                  ) : !lead ? (
                    <div style={{ padding: '12px 14px', background: 'var(--panel)', borderRadius: 10, fontSize: 12, color: 'var(--muted)' }}>Linked lead not found.</div>
                  ) : intakeSections.length === 0 ? (
                    <div style={{ padding: '12px 14px', background: 'var(--panel)', borderRadius: 10, fontSize: 12, color: 'var(--muted)' }}>No intake details captured yet for <b style={{ color: 'var(--forest)' }}>{lead.leadName}</b>.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                      {intakeSections.map((s) => (
                        <div key={s.title}>
                          <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--forest)', marginBottom: 8 }}>{s.title}</div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {s.rows.map(([label, value]) => (
                              <div key={label} style={{ display: 'flex', gap: 10, padding: '8px 12px', background: 'var(--panel)', borderRadius: 8 }}>
                                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', flex: '0 0 40%' }}>{label}</div>
                                <div style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--ink)', flex: 1, minWidth: 0, lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>{value}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Introduction Letter — email compose (select template, pre-fill client, send) */}
              {isIntroLetter && (
                <div style={{ padding: '4px 22px 24px', borderTop: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '16px 0 12px' }}>
                    <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="#173326" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><rect x={2} y={4} width={20} height={16} rx={2} /><path d="m22 7-10 5L2 7" /></svg>
                    <div style={{ fontFamily: BG, fontSize: 14, fontWeight: 700, color: 'var(--ink)' }}>Send Introduction Letter</div>
                  </div>

                  {sel?.introLetterSentAt && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', background: 'var(--c-edf4ec)', border: '1px solid rgba(5,150,105,0.15)', borderRadius: 10, marginBottom: 12 }}>
                      <svg width={14} height={14} viewBox="0 0 24 24" fill="none" style={{ stroke: 'var(--success-deep)' }} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--success-deep)' }}>Sent on {new Date(sel.introLetterSentAt).toLocaleString()} — step complete</span>
                    </div>
                  )}

                  {templates.length === 0 ? (
                    <div style={{ padding: '12px 14px', background: 'var(--panel)', borderRadius: 10, fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
                      No email templates yet. Create one in <b style={{ color: 'var(--forest)' }}>Settings → Email &amp; Document Templates</b>.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {!sel?.leadId && (
                        <div style={{ padding: '10px 12px', background: 'var(--panel)', borderRadius: 10, fontSize: 11.5, color: 'var(--muted)', lineHeight: 1.5 }}>
                          No lead linked — client fields aren't pre-filled. Link the lead to pull them in, or fill the fields below manually.{leadPicker}
                        </div>
                      )}
                      <div>
                        <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 5 }}>Template</div>
                        <select value={tplId} onChange={(e) => applyTemplate(e.target.value)} style={{ ...inputStyle, width: '100%' }}>
                          {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                        </select>
                      </div>
                      <div>
                        <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 5 }}>To</div>
                        <input value={emailTo} onChange={(e) => setEmailTo(e.target.value)} placeholder="client@email.com" style={{ ...inputStyle, width: '100%' }} />
                      </div>
                      <div>
                        <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 5 }}>Subject</div>
                        <input value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} style={{ ...inputStyle, width: '100%' }} />
                      </div>
                      <div>
                        <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 5 }}>Letter (goes into the attached PDF, not the email body)</div>
                        <RichTextEditor value={emailBody} onChange={setEmailBody} minHeight={280} />
                        <UnfilledPlaceholders texts={[emailSubject, emailBody]} />
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <div onClick={savingDraft ? undefined : saveIntroDraft} style={{ padding: '10px 16px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: savingDraft ? 'default' : 'pointer', border: '1px solid rgba(var(--rgb-shade), 0.14)', color: 'var(--forest)' }}>{savingDraft ? 'Saving…' : 'Save draft'}</div>
                        <div onClick={previewingLetter ? undefined : previewIntroLetter} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '10px 16px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: previewingLetter ? 'default' : 'pointer', border: '1px solid rgba(var(--rgb-shade), 0.14)', color: 'var(--forest)' }}>
                          <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
                          {previewingLetter ? 'Rendering…' : 'Preview PDF'}
                        </div>
                        <div onClick={sendingLetter ? undefined : sendIntroLetter} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '10px 18px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: sendingLetter ? 'default' : 'pointer', background: sendingLetter ? 'var(--c-9ab0a4)' : 'var(--forest)', color: 'white' }}>
                          <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><line x1={22} y1={2} x2={11} y2={13} /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
                          {sendingLetter ? 'Sending…' : sel?.introLetterSentAt ? 'Re-send' : 'Send'}
                        </div>
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--c-9aa39d)', lineHeight: 1.5 }}>Edit and save the letter above, then preview it as a PDF before sending. “Send” emails a short note with the letter attached as a branded PDF (cover page + About Us) and marks this step complete. Header, footer, team and cover photo come from Settings → Branding &amp; Letterhead.</div>
                    </div>
                  )}
                </div>
              )}

              {live && (
                <>
                  <div style={{ padding: '16px 22px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                    {fieldBox('Description', (
                      <textarea
                        disabled={!canManage}
                        value={d.description || ''}
                        onChange={(e) => set({ description: e.target.value })}
                        onPaste={(e) => {
                          // A pasted screenshot becomes an attachment rather than
                          // nothing at all; text pastes are left alone.
                          const files = filesFromClipboard(e).map(nameClipboardFile);
                          if (!files.length || !canManage) return;
                          e.preventDefault();
                          api.projectTasks.uploadAttachments(live.id, files).then(applied).catch((err: Error) => toast('⚠ ' + (err.message || 'Upload failed')));
                        }}
                        rows={7}
                        placeholder="Add details…"
                        style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.55 }}
                      />
                    ))}
                  </div>

                  <div style={{ padding: '16px 22px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                    {fieldBox('Subtasks', (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {subtasksOf(boardTasks as any, live.id).map((st: any) => editingPtSub === st.id ? (
                          <div key={st.id} style={{ padding: 8, background: 'var(--panel)', borderRadius: 8 }}>
                            <SubtaskForm compact autoFocus submitLabel="Save subtask" initial={{ title: st.title, assigneeId: st.assigneeId, assignee: st.assignee || '', dueDate: st.dueDate || '', description: st.description || '' }}
                              onCancel={() => setEditingPtSub(null)}
                              onAdd={(v) => api.projectTasks.update(st.id, { title: v.title, assigneeId: v.assigneeId || '', assignee: v.assignee, dueDate: v.dueDate, description: v.description, deferNotify: true })
                                .then((res: any) => { if (res) putTask(res); setEditingPtSub(null); })
                                .catch((e: Error) => toast('⚠ ' + (e.message || 'Subtask not saved')))} />
                          </div>
                        ) : (
                          <div key={st.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', background: 'var(--panel)', borderRadius: 8 }}>
                            <input type="checkbox" checked={!!st.completed} disabled={!canManage} onChange={() => saveTask(st.id, { completed: !st.completed })} />
                            <span style={{ flex: 1, fontSize: 12.5, color: 'var(--ink)', textDecoration: st.completed ? 'line-through' : 'none', opacity: st.completed ? 0.6 : 1 }}>{st.title}</span>
                            {canManage && <span onClick={() => setEditingPtSub(st.id)} title="Edit the subtask" aria-label="Edit subtask" style={{ fontSize: 12, color: 'var(--forest)', cursor: 'pointer', fontWeight: 700 }}>Edit</span>}
                          </div>
                        ))}
                        {canManage && (
                          <div style={{ marginTop: 4 }}><SubtaskForm onAdd={(sub) => addSubtask(live, sub)} /></div>
                        )}
                      </div>
                    ))}
                  </div>

                  <div style={{ padding: '16px 22px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                    <Checklist items={d.checklist ?? []} canManage={canManage} onChange={(checklist: ChecklistItem[]) => set({ checklist })} />
                  </div>

                  <div style={{ padding: '16px 22px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                    <LabelPicker labels={d.labels ?? []} canManage={canManage} suggestions={allLabels} onChange={(labels: string[]) => set({ labels })} />
                    <div style={{ marginTop: 12 }}><TagPicker tags={d.tags ?? []} disabled={!canManage} onChange={(tags: string[]) => set({ tags })} /></div>
                  </div>

                  <div style={{ padding: '16px 22px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                    <Attachments
                      scope="project-tasks"
                      taskId={live.id}
                      attachments={d.attachments ?? []}
                      canManage={canManage}
                      storageReady={storageReady}
                      onUpload={async (files: File[] | FileList) => { applied(await api.projectTasks.uploadAttachments(live.id, files)); }}
                      onRemove={async (att: any) => { applied(await api.projectTasks.removeAttachment(live.id, att.id)); }}
                      onAddLink={async (name: string, url: string) => { applied(await api.projectTasks.addLink(live.id, name, url)); }}
                    />
                  </div>

                  <div style={{ padding: '16px 22px' }}>
                    <ActivityFeed
                      source={{ kind: 'board', id: live.id }}
                      version={`${d.activity?.length ?? 0}:${d.comments?.length ?? 0}`}
                      canManage={canManage}
                      onComment={async (text: string) => { applied(await api.projectTasks.addComment(live.id, text)); }}
                    />
                  </div>
                </>
              )}
            </div>
          </div>
          )}
          </DraftScope>
        );
      })()}

      {/* New / Edit Project form */}
      {showForm && (
        <div onClick={closeProjectForm} style={{ position: 'fixed', inset: 0, background: 'rgba(var(--rgb-shade), 0.5)', zIndex: 140, display: 'grid', placeItems: 'center', animation: 'fadeIn 0.15s ease' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: 640, maxWidth: '94vw', maxHeight: '90vh', overflowY: 'auto', background: 'var(--surface)', borderRadius: 16, boxShadow: '0 24px 60px rgba(var(--rgb-shade), 0.24)', animation: 'scaleIn 0.18s ease' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.07)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontFamily: BG, fontSize: 19, fontWeight: 700 }}>{editingId != null ? 'Edit project' : 'New project'}</div>
              <CloseButton onClick={closeProjectForm} />
            </div>
            <div style={{ padding: '18px 24px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {[
                ['Project name', 'name', 'text', '1 / -1'],
                ['Priority', 'priority', 'select-priority'],
                ['Stage', 'stage', 'select-stage'],
                ['Location', 'location', 'text'],
                ['Type of work', 'typeOfWork', 'text'],
                ['Contract type', 'contractType', 'text'],
                ['Contract amount', 'contractAmt', 'text'],
                ['Pricing', 'pricing', 'select-pricing'],
                ['Labour', 'labor', 'select-labor'],
                ['Task number prefix', 'code', 'text'],
                ['Est. start', 'estStart', 'text'],
                ['Duration', 'duration', 'text'],
                ['Referral', 'referral', 'text'],
                ['Contacted by', 'contactedBy', 'text'],
                ['Progress %', 'progress', 'number'],
                ['Linked lead (intake)', 'leadId', 'select-lead', '1 / -1'],
                ['Programme Template', 'templateKey', 'select-template', '1 / -1'],
                ['Scope of work', 'scope', 'textarea', '1 / -1'],
                ['Contract Approved', 'contractApproved', 'checkbox', '1 / -1'],
                ['Internal project', 'kind', 'checkbox-internal', '1 / -1'],
              ].map(([label, key, kind, span]) => (
                <div key={key as string} style={{ gridColumn: (span as string) || 'auto' }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 5 }}>{label}</div>
                  {kind === 'checkbox' ? (
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--ink)', cursor: 'pointer', padding: '9px 0' }}>
                      <input type="checkbox" checked={!!(np as any)[key as string]} onChange={(e) => setNp({ ...np, [key as string]: e.target.checked })} />
                      Client has signed — lock the AEC Team roster in the Project Program
                    </label>
                  ) : kind === 'checkbox-internal' ? (
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--ink)', cursor: 'pointer', padding: '9px 0' }}>
                      <input type="checkbox" checked={(np as any).kind === 'internal'} onChange={(e) => setNp({ ...np, kind: e.target.checked ? 'internal' : 'client' } as any)} />
                      Internal — e.g. business development; never shown to clients or subs
                    </label>
                  ) : kind === 'select-priority' ? (
                    <select value={(np as any)[key as string] || 'Medium'} onChange={(e) => setNp({ ...np, [key as string]: e.target.value })} style={inputStyle}>{PRIORITIES.map((o) => <option key={o}>{o}</option>)}</select>
                  ) : kind === 'select-stage' ? (
                    <select value={(np as any)[key as string] || 'Kickoff'} onChange={(e) => setNp({ ...np, [key as string]: e.target.value })} style={inputStyle}>{STAGES.map((o) => <option key={o} value={o}>{stageLabel(o)}</option>)}</select>
                  ) : kind === 'select-lead' ? (
                    <select value={(np as any)[key as string] || ''} onChange={(e) => setNp({ ...np, [key as string]: e.target.value })} style={inputStyle}>
                      <option value="">— None —</option>
                      {leads.map((l) => <option key={l.id} value={l.id}>{l.leadName}{l.projectCity ? ` · ${l.projectCity}` : ''}</option>)}
                    </select>
                  ) : kind === 'select-pricing' || kind === 'select-labor' ? (
                    <select value={(np as any)[key as string] || ''} onChange={(e) => setNp({ ...np, [key as string]: e.target.value })} style={inputStyle}>
                      <option value="">— Not set —</option>
                      {(kind === 'select-pricing' ? PRICING_TYPES : LABOR_TYPES).map((o) => <option key={o.code} value={o.code}>{o.code} — {o.label}</option>)}
                    </select>
                  ) : kind === 'select-template' ? (
                    <select value={(np as any)[key as string] || ''} onChange={(e) => setNp({ ...np, [key as string]: e.target.value })} style={inputStyle}>
                      <option value="">Library default</option>
                      {templateLibrary.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
                    </select>
                  ) : kind === 'textarea' ? (
                    <textarea value={(np as any)[key as string] || ''} onChange={(e) => setNp({ ...np, [key as string]: e.target.value })} rows={3} style={{ ...inputStyle, resize: 'vertical' }} />
                  ) : (
                    <>
                      <input type={kind === 'number' ? 'number' : 'text'} value={(np as any)[key as string] ?? ''} onChange={(e) => setNp({ ...np, [key as string]: kind === 'number' ? Number(e.target.value) : e.target.value })}
                        disabled={key === 'name' && !canRename} aria-label={label as string} style={{ ...inputStyle, ...(key === 'name' && !canRename ? { opacity: 0.7, cursor: 'not-allowed' } : {}) }} />
                      {key === 'name' && !canRename && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>Only I-1 and I-2 can rename a project.</div>}
                    </>
                  )}
                </div>
              ))}
            </div>
            <div style={{ padding: '16px 24px', borderTop: '1px solid rgba(var(--rgb-shade), 0.07)', display: 'flex', gap: 9, alignItems: 'center' }}>
              <div style={{ flex: 1, minWidth: 0 }}><SaveBar auto={projAuto} blocked={projNameOk ? undefined : 'Add a project name (2+ letters) to save'} onDone={closeProjectForm} onDiscard={discardProjectForm} /></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
