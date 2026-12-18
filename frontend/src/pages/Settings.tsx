import { AuditLogSettings } from './AuditLogSettings';
import { PrioritySettings } from './PrioritySettings';
import { TagSettings } from './TagSettings';
import { ContractTemplateSettings } from './ContractTemplateSettings';
import { CostCodesSettings } from '../components/CostCodes';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { GoogleSettings } from './GoogleSettings';
import { BrandingSettings } from './BrandingSettings';
import { LetterheadBuilder } from './LetterheadBuilder';
import { NotificationSettings } from './NotificationSettings';
import { TwoStepSettings } from '../components/TwoStepSettings';
import { PipelineSlaSettings } from './PipelineSlaSettings';
import { ClientEmailSettings } from './ClientEmailSettings';
import { UsageSettings } from './UsageSettings';
import { SmsSettings } from './SmsSettings';
import { SchedulingSettings } from './SchedulingSettings';
import { MyCalendarSettings } from './MyCalendarSettings';
import { SystemNoticeSettings } from './SystemNoticeSettings';
import { DailyLogBackupSettings } from './DailyLogBackupSettings';
import { RequestLogStatusSettings } from './RequestLogStatusSettings';
import { ChecklistTemplateSettings } from './ChecklistTemplateSettings';
import { mergeTokens } from '../data/clientPersonality';
import { smsSegments } from '../data/sms';
import { hasUnfilled, SAMPLE_TOKENS, TOKEN_GROUPS, tokenLabel, unknownTokens } from '../data/placeholders';
import { asHtml } from '../data/templateHtml';
import { loadCompanyTokens, useCompanyTokens } from '../data/companyTokens';
import { UnfilledPlaceholders } from '../components/UnfilledPlaceholders';
import { RichTextEditor } from '../components/RichTextEditor';
import type { ScoringCriterion } from '../data/scoring';
import { totalPossible } from '../data/scoring';
import { useApp } from '../AppContext';
import { useWindowWidth } from '../useWindowWidth';
import { useTheme } from '../theme';
import { SettingsBoard, type SettingsSection, type SettingsTab } from '../components/SettingsBoard';
import { Skeleton } from '../components/Skeleton';

const BG = 'var(--font-display)';

const inputStyle: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 8,
  border: '1px solid rgba(var(--rgb-shade), 0.14)', background: 'var(--surface)', fontFamily: 'inherit',
  fontSize: 13, color: 'var(--ink)', outline: 'none',
};

// Settings sections and their sub-links. Extend this as more settings are added.
const SECTIONS: { group: string; items: { key: string; label: string }[] }[] = [
  { group: 'Brand', items: [
    { key: 'branding', label: 'Branding & Letterhead' },
    { key: 'letterheads', label: 'Letterheads' },
  ] },
  { group: 'Projects', items: [
    { key: 'cost-codes', label: 'Cost Codes (CSI)' },
  ] },
  { group: 'Pipeline', items: [
    { key: 'sla', label: 'CRM stages' },
    { key: 'client-emails', label: 'Client emails' },
    { key: 'scheduling', label: 'Calendars' },
  ] },
  { group: 'Personal', items: [
    { key: 'notifications', label: 'Notifications' },
    { key: 'my-calendar', label: 'My Calendar' },
  ] },
  { group: 'Workspace', items: [
    { key: 'notice', label: 'System notice' },
    { key: 'daily-log-backup', label: 'Daily log backup' },
    { key: 'request-log-statuses', label: 'Special Actions Log statuses' },
    { key: 'checklists', label: 'Checklist templates' },
    { key: 'priorities', label: 'Task priorities' },
    { key: 'tags', label: 'Tags' },
    { key: 'contract-templates', label: 'Contract templates' },
    { key: 'audit-log', label: 'Audit log' },
  ] },
  { group: 'Integrations', items: [
    { key: 'google', label: 'Google Workspace' },
    { key: 'sms', label: 'SMS' },
  ] },
];

export function Settings() {
  const { can, authUser } = useApp();
  const isAdmin = authUser?.roleKey === 'admin';
  const isMobile = useWindowWidth() < 768;
  const [params] = useSearchParams();
  // OAuth callbacks (Google Workspace, My Calendar) land back here with ?tab=<key>.
  const tabParam = params.get('tab');
  // (It used to open on a "lead-scoring" section that no longer exists, so the page started blank.)
  const [active, setActive] = useState(
    tabParam === 'google' || tabParam === 'my-calendar' || tabParam === 'cost-codes' || tabParam === 'audit-log' || tabParam === 'priorities' || tabParam === 'tags' || tabParam === 'contract-templates' || tabParam === 'branding' ? tabParam : 'notifications',
  );
  const [theme] = useTheme();
  if (theme === 'coterie') {
    // The same rights the server checks (Nov 10: settings-only managers saw an editable form and got refused).
    const canCodes = can('manpower_con', 'manage') || can('fin_resources', 'manage');
    const sections: SettingsSection[] = [
      { key: 'notifications', tab: 'account', label: 'Notifications', hint: 'What we email or text you', render: () => <NotificationSettings /> },
      { key: 'two-step', tab: 'account', label: 'Two-step sign-in', hint: 'Authenticator app and backup codes', render: () => <TwoStepSettings /> },
      { key: 'my-calendar', tab: 'account', label: 'My Calendar', hint: 'Your Google Calendar', render: () => <MyCalendarSettings /> },
      { key: 'branding', tab: 'workspace', label: 'Branding & letterhead', hint: 'Logo, colours and letterhead', render: () => <BrandingSettings /> },
      ...(isAdmin ? [{ key: 'letterheads', tab: 'workspace' as SettingsTab, label: 'Letterheads', hint: 'Header and footer builder for documents and emails', render: () => <LetterheadBuilder /> }] : []),
      { key: 'cost-codes', tab: 'workspace', label: 'Cost codes (CSI)', hint: 'Codes used on budgets and costs', render: () => <CostCodesSettings canManage={canCodes} /> },
      { key: 'sla', tab: 'workspace', label: 'CRM stages', hint: 'Stage names, who is responsible, response times, meeting agenda', render: () => <PipelineSlaSettings /> },
      { key: 'client-emails', tab: 'workspace', label: 'Client emails', hint: 'The welcome email asking for as-builts and documents', render: () => <ClientEmailSettings /> },
      { key: 'scheduling', tab: 'workspace', label: 'Calendars', hint: 'Whose calendars booking checks', render: () => <SchedulingSettings /> },
      { key: 'request-log-statuses', tab: 'workspace', label: 'Special Actions Log statuses', hint: 'The statuses a request can have', render: () => <RequestLogStatusSettings /> },
      { key: 'checklists', tab: 'workspace', label: 'Checklist templates', hint: 'Checklists to add to tasks', render: () => <ChecklistTemplateSettings /> },
      { key: 'notice', tab: 'workspace', label: 'System notice', hint: 'A banner shown to everyone', render: () => <SystemNoticeSettings /> },
      { key: 'daily-log-backup', tab: 'workspace', label: 'Daily log backup', hint: 'Copies of daily logs to Drive', render: () => <DailyLogBackupSettings /> },
      ...(isAdmin ? [{ key: 'contract-templates', tab: 'workspace' as SettingsTab, label: 'Contract templates', hint: 'Wording for each kind of contract', render: () => <ContractTemplateSettings /> }] : []),
      ...(isAdmin ? [{ key: 'priorities', tab: 'workspace' as SettingsTab, label: 'Task priorities', hint: 'What Emergency, Urgent, High, Medium, Low and Very Low mean', render: () => <PrioritySettings /> }] : []),
      ...(isAdmin ? [{ key: 'tags', tab: 'workspace' as SettingsTab, label: 'Tags', hint: 'The shared list of tags: rename, merge or delete', render: () => <TagSettings /> }] : []),
      ...(isAdmin ? [{ key: 'audit-log', tab: 'workspace' as SettingsTab, label: 'Audit log', hint: 'Who changed what, across the app', render: () => <AuditLogSettings /> }] : []),
      { key: 'google', tab: 'integrations', label: 'Google Workspace', hint: 'Email, Drive and sign-in', render: () => <GoogleSettings /> },
      { key: 'sms', tab: 'integrations', label: 'Text messages', hint: 'Sent through Quo (or Twilio)', render: () => <SmsSettings /> },
      ...(isAdmin ? [{ key: 'usage', tab: 'integrations' as SettingsTab, label: 'Usage & credits', hint: 'Texts and AI used, credit left, and the ChatGPT key', render: () => <UsageSettings /> }] : []),
    ];
    const fromUrl = sections.find((x) => x.key === tabParam);
    const tab: SettingsTab = fromUrl?.tab || 'account';
    return <SettingsBoard sections={sections} initialTab={tab} initialSection={fromUrl && fromUrl.tab !== 'account' ? fromUrl.key : undefined} />;
  }

  const nav = (
    <div style={{ flexShrink: 0, width: isMobile ? '100%' : 240 }}>
      {SECTIONS.map((sec) => (
        <div key={sec.group} style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--muted)', padding: '0 12px 8px' }}>{sec.group}</div>
          {sec.items.filter((it) => !['audit-log', 'priorities', 'contract-templates', 'tags'].includes(it.key) || isAdmin).map((it) => {
            const on = active === it.key;
            return (
              <div key={it.key} onClick={() => setActive(it.key)} style={{ padding: '9px 12px', borderRadius: 9, fontSize: 13, fontWeight: on ? 700 : 500, cursor: 'pointer', color: on ? 'var(--ink)' : 'var(--body)', background: on ? 'var(--c-e7f0e8)' : 'transparent', borderLeft: '3px solid ' + (on ? 'var(--success)' : 'transparent'), marginBottom: 2, lineHeight: 1.3 }}>{it.label}</div>
            );
          })}
        </div>
      ))}
    </div>
  );

  return (
    <div style={{ padding: '4px 4px 40px', animation: 'fadeIn 0.3s ease' }}>
      <div style={{ fontFamily: BG, fontWeight: 700, fontSize: 22, color: 'var(--ink)', marginBottom: 4 }}>Settings</div>
      <div style={{ fontSize: 13, color: 'var(--c-5c6b65)', marginBottom: 20 }}>Manage templates and configuration for the workspace.</div>
      <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 16 : 28, alignItems: 'flex-start' }}>
        {nav}
        <div style={{ flex: 1, minWidth: 0, width: isMobile ? '100%' : 'auto' }}>
          {active === 'branding' && <BrandingSettings />}
          {active === 'letterheads' && <LetterheadBuilder />}
          {active === 'sla' && <PipelineSlaSettings />}
          {active === 'client-emails' && <ClientEmailSettings />}
          {active === 'scheduling' && <SchedulingSettings />}
          {active === 'notifications' && <NotificationSettings />}
          {active === 'my-calendar' && <MyCalendarSettings />}
          {active === 'sms' && <SmsSettings />}
          {active === 'google' && <GoogleSettings />}
          {active === 'notice' && <SystemNoticeSettings />}
          {active === 'daily-log-backup' && <DailyLogBackupSettings />}
          {active === 'request-log-statuses' && <RequestLogStatusSettings />}
          {active === 'checklists' && <ChecklistTemplateSettings />}
          {active === 'audit-log' && isAdmin && <AuditLogSettings />}
          {active === 'priorities' && isAdmin && <PrioritySettings />}
          {active === 'tags' && isAdmin && <TagSettings />}
          {active === 'contract-templates' && isAdmin && <ContractTemplateSettings />}
          {active === 'cost-codes' && <CostCodesSettings canManage={can('settings', 'manage') || can('manpower_con', 'manage')} />}
        </div>
      </div>
    </div>
  );
}

export function ScoringTemplateEditor() {
  const { toast } = useApp();
  const [criteria, setCriteria] = useState<ScoringCriterion[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.scoring.getTemplate()
      .then((res) => { if (Array.isArray(res)) setCriteria(res as ScoringCriterion[]); })
      .catch(() => { })
      .finally(() => setLoading(false));
  }, []);

  const updateCrit = (i: number, patch: Partial<ScoringCriterion>) =>
    setCriteria((prev) => prev.map((c, idx) => (idx === i ? { ...c, ...patch } : c)));

  const updateOption = (ci: number, oi: number, patch: Partial<{ label: string; points: number }>) =>
    setCriteria((prev) => prev.map((c, idx) => idx === ci
      ? { ...c, options: c.options.map((o, oidx) => (oidx === oi ? { ...o, ...patch } : o)) }
      : c));

  const addOption = (ci: number) =>
    setCriteria((prev) => prev.map((c, idx) => idx === ci ? { ...c, options: [...c.options, { label: '', points: 0 }] } : c));

  const deleteOption = (ci: number, oi: number) =>
    setCriteria((prev) => prev.map((c, idx) => idx === ci ? { ...c, options: c.options.filter((_, oidx) => oidx !== oi) } : c));

  const addCriterion = () =>
    setCriteria((prev) => [...prev, { key: 'c_' + Date.now(), order: prev.length + 1, name: 'New Criterion', subCriteria: '', maxPoints: 0, options: [] }]);

  const deleteCriterion = (ci: number) =>
    setCriteria((prev) => prev.filter((_, idx) => idx !== ci).map((c, idx) => ({ ...c, order: idx + 1 })));

  const save = () => {
    setSaving(true);
    api.scoring.saveTemplate(criteria)
      .then((res) => { if (Array.isArray(res)) setCriteria(res as ScoringCriterion[]); toast('Scoring template saved'); })
      .catch((e: Error) => toast('⚠ ' + (e?.message || 'Failed to save template')))
      .finally(() => setSaving(false));
  };

  const total = totalPossible(criteria);

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
        <div>
          <div style={{ fontFamily: BG, fontWeight: 700, fontSize: 18, color: 'var(--ink)' }}>Lead Qualification Scoring Template</div>
          <div style={{ fontSize: 12.5, color: 'var(--c-5c6b65)', marginTop: 4, maxWidth: 620 }}>
            Client Qualification Checklist &amp; Point System. Used on the <strong>Project Fit Review</strong> stage to score each lead. Edit criteria, options and points below.
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)' }}>Total Possible</div>
            <div style={{ fontFamily: BG, fontWeight: 800, fontSize: 24, color: 'var(--forest)', lineHeight: 1 }}>{total}</div>
          </div>
          <div onClick={saving ? undefined : save} style={{ padding: '10px 20px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: saving ? 'default' : 'pointer', background: saving ? 'var(--c-9ab0a4)' : 'var(--forest)', color: 'white', whiteSpace: 'nowrap' }}>{saving ? 'Saving…' : 'Save Template'}</div>
        </div>
      </div>

      {loading ? (
        <Skeleton label="Loading template…" />
      ) : (
        <>
          {criteria.map((c, ci) => (
            <div key={c.key} style={{ background: 'var(--surface)', border: '1px solid rgba(var(--rgb-shade), 0.07)', borderRadius: 'var(--r-14)', padding: 16, marginBottom: 14 }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 12 }}>
                <div style={{ width: 34, height: 34, borderRadius: 8, background: 'var(--forest)', color: 'white', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 14, flexShrink: 0 }}>{ci + 1}</div>
                <div style={{ flex: '2 1 200px', minWidth: 0 }}>
                  <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--muted)', marginBottom: 3 }}>Qualifying Criteria</div>
                  <input value={c.name} onChange={(e) => updateCrit(ci, { name: e.target.value })} style={inputStyle} />
                </div>
                <div style={{ flex: '2 1 200px', minWidth: 0 }}>
                  <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--muted)', marginBottom: 3 }}>Sub Criteria</div>
                  <input value={c.subCriteria} onChange={(e) => updateCrit(ci, { subCriteria: e.target.value })} style={inputStyle} />
                </div>
                <div style={{ flex: '0 0 120px' }}>
                  <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--muted)', marginBottom: 3 }}>Max Points</div>
                  <input type="number" value={c.maxPoints} onChange={(e) => updateCrit(ci, { maxPoints: Number(e.target.value) })} style={inputStyle} />
                </div>
                <div onClick={() => deleteCriterion(ci)} style={{ padding: '8px 12px', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer', color: '#8E2E0A', border: '1px solid rgba(142,46,10,0.25)' }}>Delete</div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {c.options.map((o, oi) => (
                  <div key={oi} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <input value={o.label} onChange={(e) => updateOption(ci, oi, { label: e.target.value })} placeholder="Option label" style={{ ...inputStyle, flex: 1 }} />
                    <input type="number" value={o.points} onChange={(e) => updateOption(ci, oi, { points: Number(e.target.value) })} style={{ ...inputStyle, width: 90, flexShrink: 0 }} />
                    <div onClick={() => deleteOption(ci, oi)} title="Remove option" style={{ width: 30, height: 30, flexShrink: 0, borderRadius: 8, display: 'grid', placeItems: 'center', cursor: 'pointer', color: '#8E2E0A', border: '1px solid rgba(var(--rgb-shade), 0.1)' }}>✕</div>
                  </div>
                ))}
              </div>
              <div onClick={() => addOption(ci)} style={{ marginTop: 10, display: 'inline-block', padding: '6px 12px', borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: 'pointer', color: 'var(--forest)', border: '1px solid rgba(var(--rgb-shade), 0.14)' }}>+ Add option</div>
            </div>
          ))}

          <div onClick={addCriterion} style={{ display: 'inline-block', padding: '10px 18px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: 'pointer', background: 'var(--c-d2ead3)', color: 'var(--forest)' }}>+ Add criterion</div>
        </>
      )}
    </div>
  );
}

interface EmailTemplate { id: string; key?: string; name: string; subject?: string; body: string; kind?: string; category?: string; updatedAt?: string; }
const BLANK_TEMPLATE: EmailTemplate = { id: '', name: 'New Template', subject: '', body: '', kind: 'email', category: '' };
/** Every kind but SMS is formatted (Oct 31): edited with the toolbar, kept as HTML. Older plain bodies open as paragraphs. */
const isRichKind = (kind?: string) => kind !== 'sms';
/** The merge fields as the editors' "Insert field" list shows them. */
const FIELD_GROUPS = TOKEN_GROUPS.map((g) => ({ label: g.label, tokens: g.tokens.map((k) => ({ key: k, label: tokenLabel(k) })) }));

export function EmailTemplatesEditor({ filterKind, sendable }: { filterKind?: string; sendable?: boolean } = {}) {
  const { toast, can, currentUser } = useApp();
  const canManage = can('settings', 'manage');
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<EmailTemplate | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [sendingTemplate, setSendingTemplate] = useState<EmailTemplate | null>(null);
  /** Preview (Oct 31): the template filled with sample client details and the real company, as it will look. */
  const [preview, setPreview] = useState<{ url?: string; text?: string; busy: boolean; error?: string } | null>(null);
  const company = useCompanyTokens();
  const closePreview = () => setPreview((p) => { if (p?.url) URL.revokeObjectURL(p.url); return null; });
  const showPreview = async () => {
    if (!draft) return;
    const tokens: Record<string, string> = { ...SAMPLE_TOKENS, ...company, senderName: currentUser?.name || 'Your name', senderEmail: currentUser?.email || 'you@company.com', senderPhone: (currentUser as any)?.phone || '(415) 555-0100' };
    const subject = mergeTokens(draft.subject || draft.name, tokens);
    if (!isRichKind(draft.kind)) { setPreview({ busy: false, text: mergeTokens(draft.body, tokens) }); return; }
    setPreview({ busy: true });
    try {
      const blob = await api.google.letterPdf({ subject, html: mergeTokens(asHtml(draft.body), tokens), recipient: tokens.clientName, filename: draft.name });
      setPreview({ busy: false, url: URL.createObjectURL(blob) });
    } catch (e) { setPreview({ busy: false, error: (e as Error).message || 'Couldn’t make the preview' }); }
  };

  const reload = (selectId?: string) => {
    api.emailTemplates.list()
      .then((r: any) => { if (Array.isArray(r)) { setTemplates(r as EmailTemplate[]); if (selectId) { const t = r.find((x: EmailTemplate) => x.id === selectId); if (t) setDraft({ ...t }); } } })
      .catch(() => { })
      .finally(() => setLoading(false));
  };
  useEffect(() => { reload(); }, []);

  const visible = filterKind ? templates.filter((t) => (t.kind || 'email') === filterKind) : templates;

  const openTemplate = (t: EmailTemplate) => { setDraft({ ...t }); setIsNew(false); };
  const openNew = () => { setDraft({ ...BLANK_TEMPLATE, kind: filterKind || 'email' }); setIsNew(true); };
  const closeEditor = () => { setDraft(null); setIsNew(false); closePreview(); };

  const save = () => {
    if (!draft || !draft.name.trim() || !draft.body.trim()) { toast('Name and body are required'); return; }
    const bad = unknownTokens(draft.subject, draft.body);
    if (bad.length) { toast(bad[0]); return; }
    setSaving(true);
    const req = isNew
      ? api.emailTemplates.create({ name: draft.name, subject: draft.subject, body: draft.body, kind: draft.kind || 'email', category: draft.category })
      : api.emailTemplates.update(draft.id, { name: draft.name, subject: draft.subject, body: draft.body, kind: draft.kind, category: draft.category });
    req.then((res: any) => { toast('Template saved'); setIsNew(false); reload(res?.id || draft.id); })
      .catch((e: Error) => toast('⚠ ' + (e?.message || 'Failed to save template')))
      .finally(() => setSaving(false));
  };

  const del = () => {
    if (!draft || isNew) { closeEditor(); return; }
    if (!confirm(`Delete template "${draft.name}"?`)) return;
    api.emailTemplates.delete(draft.id).then(() => { toast('Template deleted'); closeEditor(); reload(); }).catch(() => toast('⚠ Failed to delete'));
  };

  const firstLine = (s: string, isRich?: boolean) => {
    const plain = isRich ? (s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : (s || '');
    return plain.replace(/\{\{[^}]+\}\}/g, '…').split('\n').find((l) => l.trim()) || '';
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
        <div>
          <div style={{ fontFamily: BG, fontWeight: 700, fontSize: 18, color: 'var(--ink)' }}>{filterKind === 'agreement' ? 'Agreement Templates' : filterKind === 'introduction' ? 'Introduction Letter' : 'Email & Document Templates'}</div>
          <div style={{ fontSize: 12.5, color: 'var(--c-5c6b65)', marginTop: 4, maxWidth: 620 }}>
            {filterKind === 'agreement'
              ? <>Reusable agreements between us and a client -- draft one here, then use <strong>Send to client</strong> on any card to fill it in and email it. Use <code>{'{{clientName}}'}</code>, <code>{'{{clientEmail}}'}</code>, <code>{'{{date}}'}</code> — they fill in when you send.</>
              : filterKind === 'introduction'
              ? <>The one letter every new project starts with — built once here, then reused for each project with only the client's details swapped in. Use <code>{'{{clientName}}'}</code>, <code>{'{{clientEmail}}'}</code>, <code>{'{{clientPhone}}'}</code>, <code>{'{{projectTitle}}'}</code>, <code>{'{{projectScope}}'}</code>, <code>{'{{date}}'}</code> — they fill in from the linked lead when it's sent. Your branding's header, footer, cover page and About Us page are added automatically.</>
              : <>Reusable client emails and documents (e.g. the <strong>Introduction Letter</strong>). Use <code>{'{{clientName}}'}</code>, <code>{'{{clientEmail}}'}</code>, <code>{'{{clientPhone}}'}</code>, <code>{'{{projectTitle}}'}</code>, <code>{'{{projectScope}}'}</code>, <code>{'{{date}}'}</code> — they fill in from the linked lead &amp; project when the template is used.</>}
          </div>
        </div>
        {canManage && !(filterKind === 'introduction' && visible.length > 0) && (
          <div onClick={openNew} style={{ padding: '10px 18px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: 'pointer', background: 'var(--forest)', color: 'white', whiteSpace: 'nowrap' }}>+ New Template</div>
        )}
      </div>

      {loading ? (
        <Skeleton label="Loading templates…" />
      ) : draft ? (
        <div style={{ background: 'var(--surface)', border: '1px solid rgba(var(--rgb-shade), 0.07)', borderRadius: 'var(--r-14)', padding: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
            <div style={{ fontFamily: BG, fontWeight: 700, fontSize: 16, color: 'var(--ink)' }}>{isNew ? 'New template' : 'Edit template'}</div>
            <div onClick={closeEditor} style={{ fontSize: 12.5, fontWeight: 600, cursor: 'pointer', color: 'var(--muted)' }}>← Back to list</div>
          </div>
          <div style={{ display: 'grid', gap: 12 }}>
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 5 }}>Template name</div>
              <input value={draft.name} disabled={!canManage} onChange={(e) => setDraft({ ...draft, name: e.target.value })} style={inputStyle} />
            </div>
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 5 }}>Kind</div>
              <div style={{ display: 'flex', gap: 6 }}>
                {(['email', 'sms', 'document', 'proposal', 'agreement', 'introduction'] as const).map((k) => (
                  <span key={k} onClick={() => canManage && setDraft({ ...draft, kind: k })} style={{
                    padding: '6px 14px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: canManage ? 'pointer' : 'default',
                    textTransform: 'uppercase', letterSpacing: '0.05em',
                    background: (draft.kind || 'email') === k ? 'var(--forest)' : 'var(--surface)',
                    color: (draft.kind || 'email') === k ? 'white' : 'var(--muted)',
                    border: '1px solid ' + ((draft.kind || 'email') === k ? 'var(--forest)' : 'rgba(var(--rgb-shade), 0.12)'),
                  }}>{k}</span>
                ))}
              </div>
            </div>
            {draft.kind !== 'sms' && (
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 5 }}>Subject</div>
                <input value={draft.subject || ''} disabled={!canManage} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} style={inputStyle} />
              </div>
            )}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5 }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Body</div>
                {draft.kind === 'sms' && (() => {
                  const m = smsSegments(draft.body || '');
                  return (
                    <span title="Merge fields expand when sent, so a real message may run longer than this."
                      style={{ marginLeft: 'auto', fontSize: 10.5, fontWeight: 700, color: m.segments > 1 ? '#93520F' : 'var(--muted)' }}>
                      {m.length} chars · {m.segments} segment{m.segments === 1 ? '' : 's'}{m.unicode ? ' · unicode' : ''}
                    </span>
                  );
                })()}
              </div>
              {isRichKind(draft.kind) ? (
                <RichTextEditor value={asHtml(draft.body)} onChange={(html) => setDraft({ ...draft, body: html })} minHeight={360} fields={FIELD_GROUPS} wordImport />
              ) : (<>
                <textarea id="tpl-sms-body" value={draft.body} disabled={!canManage} onChange={(e) => setDraft({ ...draft, body: e.target.value })} rows={draft.kind === 'sms' ? 5 : 20} style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', whiteSpace: 'pre-wrap' }} />
                {canManage && (
                  <select aria-label="Insert a merge field" value="" style={{ ...inputStyle, marginTop: 6, width: 'auto' }}
                    onChange={(e) => {
                      const k = e.target.value; if (!k) return;
                      const ta = document.getElementById('tpl-sms-body') as HTMLTextAreaElement | null;
                      const at = ta ? ta.selectionStart : draft.body.length;
                      setDraft({ ...draft, body: draft.body.slice(0, at) + `{{${k}}}` + draft.body.slice(ta ? ta.selectionEnd : at) });
                      e.target.value = '';
                    }}>
                    <option value="">+ Insert field…</option>
                    {FIELD_GROUPS.map((g) => <optgroup key={g.label} label={g.label}>{g.tokens.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</optgroup>)}
                  </select>
                )}
              </>)}
              {draft.kind === 'sms' && (
                <div style={{ fontSize: 10.5, color: 'var(--c-9aa39d)', marginTop: 4, lineHeight: 1.45 }}>
                  One segment is 160 characters, or 70 if any character is outside the GSM set. Longer messages are sent as several segments and billed as several.
                </div>
              )}
              {(() => {
                const bad = unknownTokens(draft.subject, draft.body);
                return (
                  <div style={{ fontSize: 11, marginTop: 6, lineHeight: 1.5, color: 'var(--muted)' }}>
                    {bad.map((b) => <div key={b} role="alert" style={{ color: '#8E2E0A', fontWeight: 600 }}>{b}</div>)}
                    Merge fields fill in when the template is used — pick one from “+ Insert field”, or type it like <code>{'{{clientName}}'}</code> ({'{client_name}'} works too).
                  </div>
                );
              })()}
            </div>
          </div>
          {canManage && (
            <div style={{ display: 'flex', gap: 9, marginTop: 16 }}>
              <div onClick={saving ? undefined : save} style={{ padding: '10px 20px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: saving ? 'default' : 'pointer', background: saving ? 'var(--c-9ab0a4)' : 'var(--forest)', color: 'white' }}>{saving ? 'Saving…' : (isNew ? 'Create template' : 'Save changes')}</div>
              {!isNew && <div onClick={del} style={{ padding: '10px 18px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: 'pointer', border: '1px solid rgba(142,46,10,0.25)', color: '#8E2E0A' }}>Delete</div>}
            </div>
          )}
          <div style={{ marginTop: 12 }}>
            <button type="button" onClick={() => void (preview ? closePreview() : showPreview())} disabled={preview?.busy}
              style={{ padding: '9px 18px', borderRadius: 999, border: '1px solid rgba(var(--rgb-shade), 0.14)', background: 'var(--surface)', fontFamily: 'inherit', fontSize: 13, fontWeight: 700, color: 'var(--forest)', cursor: 'pointer' }}>
              {preview?.busy ? 'Making the preview…' : preview ? 'Hide preview' : 'Preview'}
            </button>
            {preview && !preview.busy && (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 11.5, color: 'var(--muted)', marginBottom: 6 }}>Filled in with a sample client (Jordan Lee, Lee Residence) and your company’s details{isRichKind(draft.kind) ? ' — exactly the PDF that’s sent' : ''}.</div>
                {preview.error ? <div role="alert" style={{ fontSize: 12.5, color: '#8E2E0A' }}>{preview.error}</div>
                  : preview.url ? <iframe title="Template preview" src={preview.url} style={{ width: '100%', height: 620, border: '1px solid rgba(var(--rgb-shade), 0.12)', borderRadius: 10, background: '#fff' }} />
                  : <div style={{ maxWidth: 340, padding: '10px 14px', borderRadius: 18, background: '#E9E9EB', color: '#111', fontSize: 14, lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>{preview.text}</div>}
              </div>
            )}
          </div>
        </div>
      ) : visible.length === 0 ? (
        <div style={{ fontSize: 13, color: 'var(--c-9aa39d)', fontStyle: 'italic', padding: '20px 0' }}>No templates yet. Click “+ New Template” to create one.</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
          {visible.map((t) => (
            <div key={t.id} style={{ background: 'var(--surface)', border: '1px solid rgba(var(--rgb-shade), 0.07)', borderRadius: 'var(--r-14)', padding: 16 }}>
              <div onClick={() => openTemplate(t)} style={{ cursor: 'pointer' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink)', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.name}</div>
                  {!filterKind && <span style={{ fontSize: 9.5, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: 'var(--c-e7f0e8)', color: '#2F6F68', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t.kind || 'email'}</span>}
                </div>
                {t.subject && <div style={{ fontSize: 11.5, color: 'var(--body)', marginBottom: 6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.subject}</div>}
                <div style={{ fontSize: 11.5, color: 'var(--muted)', lineHeight: 1.5, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{firstLine(t.body, isRichKind(t.kind))}</div>
              </div>
              {sendable && (
                <div onClick={() => setSendingTemplate(t)} style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(var(--rgb-shade), 0.06)', fontSize: 11.5, fontWeight: 700, color: 'var(--forest)', cursor: 'pointer' }}>
                  ✉ Send to client
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {sendingTemplate && <SendTemplateModal template={sendingTemplate} onClose={() => setSendingTemplate(null)} />}
    </div>
  );
}

/** Fills in a template's merge fields and emails it on the letterhead, as a one-off PDF -- no lead/project link required. */
function SendTemplateModal({ template, onClose }: { template: EmailTemplate; onClose: () => void }) {
  const { toast, currentUser } = useApp();
  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [clientName, setClientName] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [subject, setSubject] = useState(template.subject || template.name);
  const [body, setBody] = useState(template.body);
  const [sending, setSending] = useState(false);

  const fill = () => {
    void loadCompanyTokens().then((company) => {
      const tokens = { ...company, clientName: clientName || 'there', clientFirstName: (clientName || 'there').split(/\s+/)[0], clientEmail: to, projectTitle, senderName: currentUser?.name || '', senderEmail: currentUser?.email || '', date: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) };
      setSubject(mergeTokens(template.subject || template.name, tokens));
      setBody(mergeTokens(isRichKind(template.kind) ? asHtml(template.body) : template.body, tokens));
    });
  };
  useEffect(fill, []); // eslint-disable-line react-hooks/exhaustive-deps

  const isRich = isRichKind(template.kind);

  const blocked = hasUnfilled(subject, body);
  const send = () => {
    if (!to.trim()) { toast('Who should it go to?'); return; }
    if (blocked) { toast('Fill in the highlighted merge fields first'); return; }
    setSending(true);
    api.google.sendLetter({
      to: to.trim(), cc: cc.trim() || undefined, subject: subject.trim() || template.name,
      // A rich (agreement) body is already real HTML; a plain one is still
      // just text with blank-line paragraph breaks, same as before.
      html: isRich ? body : body.split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br/>')}</p>`).join(''),
      recipient: clientName.trim() || undefined,
      filename: template.name,
    })
      .then(() => { toast(`Sent to ${to.trim()}`); onClose(); })
      .catch((e: Error) => toast('⚠ ' + e.message))
      .finally(() => setSending(false));
  };

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(var(--rgb-shade), 0.5)', zIndex: 300, display: 'grid', placeItems: 'center', padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface)', borderRadius: 16, padding: 22, width: isRich ? 640 : 460, maxWidth: '100%', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(var(--rgb-shade), 0.25)' }}>
        <div style={{ fontFamily: BG, fontWeight: 700, fontSize: 17, color: 'var(--ink)', marginBottom: 2 }}>Send "{template.name}"</div>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 16 }}>Emailed as a letterhead PDF from the connected Google Workspace account.</div>

        <div style={{ display: 'grid', gap: 10 }}>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 }}>To</div>
            <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="client@example.com" style={inputStyle} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 }}>Client name</div>
              <input value={clientName} onChange={(e) => setClientName(e.target.value)} onBlur={fill} placeholder="Fills {{clientName}}" style={inputStyle} />
            </div>
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 }}>Project</div>
              <input value={projectTitle} onChange={(e) => setProjectTitle(e.target.value)} onBlur={fill} placeholder="Fills {{projectTitle}}" aria-label="Project" style={inputStyle} />
            </div>
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 }}>CC</div>
              <input value={cc} onChange={(e) => setCc(e.target.value)} placeholder="Optional" style={inputStyle} />
            </div>
          </div>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 }}>Subject</div>
            <input value={subject} onChange={(e) => setSubject(e.target.value)} style={inputStyle} />
          </div>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 }}>Body</div>
            {isRich ? (
              <RichTextEditor value={body} onChange={setBody} minHeight={320} />
            ) : (
              <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={12} style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.55 }} />
            )}
          </div>
        </div>
        <UnfilledPlaceholders texts={[subject, body]} />

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 18 }}>
          <div onClick={onClose} style={{ padding: '10px 18px', borderRadius: 999, fontSize: 13.5, fontWeight: 600, cursor: 'pointer', border: '1px solid rgba(var(--rgb-shade), 0.12)', background: 'var(--surface)' }}>Cancel</div>
          <button type="button" onClick={send} disabled={sending || blocked} style={{ padding: '10px 18px', borderRadius: 999, border: 0, fontFamily: 'inherit', fontSize: 13.5, fontWeight: 700, cursor: sending || blocked ? 'default' : 'pointer', background: sending || blocked ? 'var(--c-9ab0a4)' : 'var(--forest)', color: 'white' }}>
            {sending ? 'Sending…' : 'Send'}
          </button>
        </div>
      </div>
    </div>
  );
}
