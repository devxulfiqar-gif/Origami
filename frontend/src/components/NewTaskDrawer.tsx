import { useRef, useState } from 'react';
import { taskHeadline } from '../data/tasks';
import { api } from '../api';
import { useLinkTargets } from '../data/linkTargets';
import { LeadSelect } from './LeadSelect';
import { useApp } from '../AppContext';
import type { TaskTab } from '../data/tasks';

const PICK: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', minHeight: 40, padding: '0 14px', borderRadius: 999, border: '1px solid rgba(var(--rgb-shade), 0.15)', background: 'var(--surface)', fontSize: 13, fontWeight: 600, cursor: 'pointer' };

const BG = 'var(--font-display)';
const inputStyle: React.CSSProperties = {
  boxSizing: 'border-box', width: '100%', padding: '9px 11px', borderRadius: 9,
  border: '1px solid rgba(var(--rgb-shade), 0.14)', background: 'var(--surface)', fontFamily: 'inherit',
  fontSize: 13, color: 'var(--ink)', outline: 'none',
};

interface NewTask {
  tab: TaskTab; meetingType: string; meetingDate: string; assignedTo: string; originator: string;
  topicType: string; status: string; dueDate: string; dueTime: string; project: string; leadId: string; subject: string; description: string;
  linkedFile: string; labels: string[];
}
const blank = (project: string, labels: string[], dueDate = '', dueTime = '', assignedTo = ''): NewTask => ({
  tab: 'internal', meetingType: 'Internal', meetingDate: '', assignedTo, originator: '',
  topicType: 'Task', status: 'To Do', dueDate, dueTime, project, leadId: '', subject: '', description: '', linkedFile: '', labels,
});

/**
 * The one "New Task" drawer, used everywhere a task gets created or
 * assigned -- the CRM lead's Tasks tab, the Tasks page, and anywhere else --
 * so adding a task looks and works the same regardless of where it started.
 */
export function NewTaskDrawer({
  onClose, onCreated, fixedProject, sections, defaultSection, defaultAssignedTo, defaultDueDate, defaultDueTime, defaultDescription, defaultTopic,
}: {
  /** Preselects the topic type, e.g. 'Observation' from the FOR RECORD page. */
  defaultTopic?: string;
  onClose: () => void;
  /** `task` is the saved task, so the host can open it for files, labels and a checklist. */
  onCreated: (created?: { dueDate: string; dueTime: string; subject: string; description: string; task?: any }) => void;
  /** Opened from a specific lead/project: the Project field is fixed and hidden. */
  fixedProject?: { id: string; name: string };
  /** Opened from a lead: shows a Section field tagging which pipeline stage this task belongs to. */
  sections?: string[];
  defaultSection?: string;
  defaultAssignedTo?: string;
  defaultDescription?: string;
  /** Opened from a My Calendar time-slot click -- pre-fills and locks in the slot's date/time. */
  defaultDueDate?: string;
  defaultDueTime?: string;
}) {
  const { toast, users } = useApp();
  const [nt, setNt] = useState<NewTask>(() => ({ ...blank(
    fixedProject?.id || '',
    defaultSection ? [`section:${defaultSection}`] : [],
    defaultDueDate || '',
    defaultDueTime || '',
    defaultAssignedTo || '',
  ),
  // Text handed in (e.g. a lead note turned into a task): its first line becomes the subject, the rest the description.
  subject: taskHeadline(defaultDescription).title, description: taskHeadline(defaultDescription).details,
  ...(defaultTopic ? { topicType: defaultTopic } : {}) }));
  const [section, setSection] = useState(defaultSection || sections?.[0] || '');
  // Every project, signed or not -- and open leads, for work done before a contract.
  const { projects } = useLinkTargets();
  const [creating, setCreating] = useState(false);
  // Dec 10: photos and files go with the new item (observations had no way to add a photo).
  const [files, setFiles] = useState<File[]>([]);
  const addFiles = (l: FileList | null) => { const picked = l ? Array.from(l) : []; if (picked.length) setFiles((f) => [...f, ...picked]); };

  // Dec 10: a missing subject is said next to the field (a toast alone was easy to miss).
  const [subjErr, setSubjErr] = useState(false);
  const subjRef = useRef<HTMLInputElement>(null);
  const create = () => {
    if (nt.subject.trim().length < 2) { setSubjErr(true); subjRef.current?.focus(); toast('Give the task a subject'); return; }
    setCreating(true);
    const payload = {
      ...nt,
      project: fixedProject ? fixedProject.id : nt.project,
      labels: sections ? [`section:${section}`] : nt.labels,
    };
    api.tasks.create(payload)
      .then(async (task: any) => {
        if (files.length && task?.id) {
          try { await api.tasks.uploadAttachments(task.id, files); }
          catch (e: any) { toast(`⚠ Saved, but the ${files.length === 1 ? 'file' : 'files'} didn’t upload: ${e?.message || 'try again from the task'}`); }
        }
        toast('Task created'); onCreated({ dueDate: nt.dueDate, dueTime: nt.dueTime, subject: nt.subject, description: nt.description, task }); onClose();
      })
      .catch((err: any) => toast(`⚠ ${err?.message || 'Failed to create task'}`))
      .finally(() => setCreating(false));
  };

  return (
    <div className="side-overlay" onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(var(--rgb-shade), 0.5)', zIndex: 200, display: 'flex', justifyContent: 'flex-end', animation: 'fadeIn 0.15s ease' }}>
      <div className="side-panel" onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface)', width: 460, maxWidth: '96vw', height: '100%', overflowY: 'auto', boxShadow: '-24px 0 60px rgba(var(--rgb-shade), 0.18)', animation: 'scaleIn 0.2s ease', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.08)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
          <div>
            <div style={{ fontFamily: BG, fontWeight: 700, fontSize: 20, letterSpacing: '-0.02em' }}>New Task</div>
            {fixedProject && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>on {fixedProject.name}</div>}
          </div>
          <div onClick={onClose} style={{ width: 32, height: 32, borderRadius: 8, display: 'grid', placeItems: 'center', cursor: 'pointer', color: 'var(--muted)' }}>
            <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><line x1={18} y1={6} x2={6} y2={18} /><line x1={6} y1={6} x2={18} y2={18} /></svg>
          </div>
        </div>
        <div style={{ padding: '20px 24px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, flex: 1 }}>
          <Fld label="Assigned To"><select value={nt.assignedTo} onChange={(e) => setNt({ ...nt, assignedTo: e.target.value })} style={inputStyle}><option value="">Select person…</option>{users.map((u) => <option key={u.id} value={u.name}>{u.name}</option>)}</select></Fld>
          <Fld label="Due Date"><input type="date" value={nt.dueDate} onChange={(e) => setNt({ ...nt, dueDate: e.target.value })} style={inputStyle} /></Fld>
          <Fld label="Due Time"><input type="time" value={nt.dueTime} onChange={(e) => setNt({ ...nt, dueTime: e.target.value })} style={inputStyle} /></Fld>
          {sections ? (
            <Fld label="Section"><select value={section} onChange={(e) => setSection(e.target.value)} style={inputStyle}>{sections.map((s) => <option key={s} value={s}>{s}</option>)}</select></Fld>
          ) : (<>
            <Fld label="Project"><select value={nt.project} onChange={(e) => setNt({ ...nt, project: e.target.value })} style={inputStyle}><option value="">General task — no project</option>{projects.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}</select></Fld>
            <Fld label="Lead"><LeadSelect value={nt.leadId} onChange={(leadId) => setNt({ ...nt, leadId })} style={inputStyle} /></Fld>
          </>
          )}
          <Fld label="Topic Type"><select value={nt.topicType} onChange={(e) => setNt({ ...nt, topicType: e.target.value })} style={inputStyle}>{['Task', 'FYI', 'Observation', 'Decision', 'RFI'].map((o) => <option key={o}>{o}</option>)}</select></Fld>
          {/* Dec 4 sync (Edward): every new task starts in To Do, and moves to Assigned once someone is assigned -- no status to pick here. */}
          <Fld label="Status"><div style={{ ...inputStyle, background: 'var(--mist)', color: 'var(--body)' }} title="Changes from the task once work starts">{nt.assignedTo ? 'Assigned' : 'To Do'}</div></Fld>
          {!fixedProject && (
            <Fld label="Meeting Type"><select value={nt.meetingType} onChange={(e) => setNt({ ...nt, meetingType: e.target.value })} style={inputStyle}>{['Internal', 'Owner', 'Subcontractor'].map((o) => <option key={o}>{o}</option>)}</select></Fld>
          )}
          <Fld label="Subject *" span><input ref={subjRef} value={nt.subject} onChange={(e) => { setNt({ ...nt, subject: e.target.value }); if (subjErr && e.target.value.trim().length >= 2) setSubjErr(false); }} placeholder="What needs doing, in a few words" maxLength={200} aria-invalid={subjErr || undefined} aria-describedby={subjErr ? 'nt-subject-err' : undefined} style={{ ...inputStyle, ...(subjErr ? { borderColor: '#8E2E0A' } : {}) }} autoFocus />
            {subjErr && <div id="nt-subject-err" role="alert" style={{ marginTop: 4, fontSize: 12.5, fontWeight: 600, color: '#8E2E0A' }}>Give the task a subject (at least 2 characters).</div>}</Fld>
          <Fld label="Description" span><textarea value={nt.description} onChange={(e) => setNt({ ...nt, description: e.target.value })} rows={4} placeholder="Details, context, anything that helps…" style={{ ...inputStyle, resize: 'vertical' }} /></Fld>
          <Fld label="Photos and files" span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <label style={PICK}>Take photo<input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} /></label>
              <label style={PICK}>Attach files<input type="file" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} /></label>
              {files.map((f, i) => (
                <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12.5, padding: '4px 4px 4px 10px', borderRadius: 999, background: 'var(--mist)', maxWidth: 220 }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
                  <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((l) => l.filter((_, j) => j !== i))} style={{ border: 0, background: 'transparent', cursor: 'pointer', fontSize: 16, lineHeight: 1, padding: '0 6px', minHeight: 28 }}>×</button>
                </span>
              ))}
            </div>
          </Fld>
          <Fld label="Link to File" span><input value={nt.linkedFile} onChange={(e) => setNt({ ...nt, linkedFile: e.target.value })} placeholder="Attach or paste link" style={inputStyle} /></Fld>
        </div>
        <div style={{ padding: '16px 24px', borderTop: '1px solid rgba(var(--rgb-shade), 0.08)', display: 'flex', gap: 12, justifyContent: 'flex-end', flexShrink: 0 }}>
          <div onClick={onClose} style={{ padding: '10px 20px', borderRadius: 999, fontSize: 14, fontWeight: 600, cursor: 'pointer', border: '1px solid rgba(var(--rgb-shade), 0.12)', background: 'var(--surface)' }}>Cancel</div>
          <button type="button" onClick={create} disabled={creating} style={{ padding: '10px 20px', minHeight: 44, border: 0, borderRadius: 999, fontFamily: 'inherit', fontSize: 14, fontWeight: 600, cursor: creating ? 'default' : 'pointer', background: creating ? 'var(--c-9ab0a4)' : 'var(--forest)', color: 'white', boxShadow: '0 4px 14px rgba(210,130,46,0.3)' }}>
            {creating ? 'Creating…' : 'Create Task'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Fld({ label, span, children }: { label: string; span?: boolean; children: React.ReactNode }) {
  return (
    <div style={span ? { gridColumn: '1 / -1' } : undefined}>
      <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6 }}>{label}</div>
      {children}
    </div>
  );
}
