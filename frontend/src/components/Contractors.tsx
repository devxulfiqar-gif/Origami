import { useEffect, useState } from 'react';
import { DirectoryAccessCard, LoginCard } from './StaffAccessCards';
import { api } from '../api';
import { SaveBar, useAutosave } from '../autosave';
import { useApp } from '../AppContext';
import { Attachments } from './Attachments';
import { AddEmployeeDrawer, StatusPill, type Employee, type Trade } from './EmployeeDirectory';
import {
  ACCENT, BG, DANGER, INK, MUTED, Badge, Drawer, Label, bodyRow, btn, card, expiryLabel, expiryTone, fmtDate, headRow, input,
  type Assignment, type Contractor, type Project, type SubcontractorTrade,
} from './manpowerUi';
import { csiOf, TradeChips, TradePicker, useSubcontractorTrades } from './SubcontractorTrades';
import { ContractorBids } from './ContractorBids';
import { bidSummary, owedAJob, OWED_A_JOB } from '../data/contractorBids';
import { Skeleton } from './Skeleton';
import { todayISO } from '../data/localDate';
import { useUrlState } from './useUrlState';

const STATUSES: [string, string, 'green' | 'amber' | 'grey'][] = [['active', 'Active', 'green'], ['suspended', 'Suspended', 'amber'], ['ended', 'Ended', 'grey']];
const statusBadge = (s: string) => { const m = STATUSES.find(([k]) => k === s) || STATUSES[0]; return <Badge tone={m[2]}>{m[1]}</Badge>; };
const ACCESS: Record<string, { label: string; tone: 'green' | 'amber' | 'red' }> = {
  granted: { label: 'Site access granted', tone: 'green' }, pending: { label: 'Access pending', tone: 'amber' }, revoked: { label: 'Access revoked', tone: 'red' },
};

type FieldDef = [keyof Contractor, string, ('text' | 'date' | 'textarea')?];
const DETAIL_FIELDS: { title: string; fields: FieldDef[] }[] = [
  { title: 'Company', fields: [['companyName', 'Company name *'], ['contactPerson', 'Contact person'], ['phone', 'Phone'], ['email', 'Email'], ['address', 'Address', 'textarea']] },
  { title: 'Contract', fields: [['contractNumber', 'Contract number'], ['contractStart', 'Contract start', 'date'], ['contractEnd', 'Contract end', 'date'], ['scopeOfWork', 'Scope of work', 'textarea'], ['agreedRates', 'Agreed rates', 'textarea']] },
  { title: 'Insurance', fields: [['insuranceProvider', 'Insurer'], ['insurancePolicyNumber', 'Policy number'], ['insuranceExpiry', 'Policy expiry', 'date']] },
  { title: 'Licence', fields: [['licenseNumber', 'Licence number'], ['licenseExpiry', 'Licence expiry', 'date']] },
];

function ContractorForm({ draft, patch, disabled, subTrades }: { draft: Partial<Contractor>; patch: (p: Partial<Contractor>) => void; disabled: boolean; subTrades: SubcontractorTrade[] }) {
  return (
    <>
      <div style={{ marginBottom: 18 }}>
        <div style={{ fontFamily: BG, fontSize: 14, fontWeight: 700, color: INK, marginBottom: 4 }}>Trades (licence classifications)</div>
        <div style={{ fontSize: 11.5, color: MUTED, marginBottom: 8 }}>What this company is licensed to do, e.g. C-10 Electrical.</div>
        <TradePicker trades={subTrades} value={draft.tradeIds || []} onChange={(tradeIds) => patch({ tradeIds })} disabled={disabled} />
      </div>
      {DETAIL_FIELDS.map((sec) => (
        <div key={sec.title} style={{ marginBottom: 18 }}>
          <div style={{ fontFamily: BG, fontSize: 14, fontWeight: 700, color: INK, marginBottom: 10 }}>{sec.title}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
            {sec.fields.map(([k, label, kind]) => (
              <div key={k} style={kind === 'textarea' ? { gridColumn: '1 / -1' } : undefined}>
                <Label text={label} />
                {kind === 'textarea'
                  ? <textarea disabled={disabled} value={(draft[k] as string) || ''} onChange={(e) => patch({ [k]: e.target.value })} rows={2} style={{ ...input, resize: 'vertical' }} />
                  : <input disabled={disabled} type={kind === 'date' ? 'date' : 'text'} value={(draft[k] as string) || ''} onChange={(e) => patch({ [k]: e.target.value })} style={input} />}
              </div>
            ))}
          </div>
        </div>
      ))}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12, marginBottom: 18 }}>
        <div>
          <Label text="Status" />
          <select disabled={disabled} value={draft.status || 'active'} onChange={(e) => patch({ status: e.target.value })} style={input}>
            {STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          <Label text="Notes" />
          <textarea disabled={disabled} value={draft.notes || ''} onChange={(e) => patch({ notes: e.target.value })} rows={2} style={{ ...input, resize: 'vertical' }} />
        </div>
      </div>
    </>
  );
}

export function Contractors({ employees, trades, projects, assignments, canManage, reloadEmployees, onOpenEmployee, initialOpenId }: {
  employees: Employee[]; trades: Trade[]; projects: Project[]; assignments: Assignment[]; canManage: boolean;
  reloadEmployees: () => Promise<unknown> | void; onOpenEmployee: (id: string) => void;
  /** Open this contractor straight away (a link from People). */
  initialOpenId?: string | null;
}) {
  const [contractors, setContractors] = useState<Contractor[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(initialOpenId || null);
  const [query, setQuery] = useUrlState('cq');
  const [statusFilter, setStatusFilter] = useUrlState('cstatus', 'active');
  const [tradeFilter, setTradeFilter] = useState('');
  const [owedOnly, setOwedOnly] = useState(false);
  const [order, setOrder] = useState<'name' | 'owed'>('name');
  const { trades: subTrades } = useSubcontractorTrades();

  const load = () => api.contractors.list().then((r: any) => setContractors(Array.isArray(r) ? r : [])).catch(() => setContractors([]));
  useEffect(() => { load(); }, []);

  const all = contractors || [];
  const open = all.find((c) => c.id === openId);
  if (open) {
    return (
      <ContractorDetail contractor={open} subTrades={subTrades} employees={employees} trades={trades} projects={projects} assignments={assignments} canManage={canManage}
        onBack={() => setOpenId(null)} onChanged={load} reloadEmployees={reloadEmployees} onOpenEmployee={onOpenEmployee} />
    );
  }

  const q = query.trim().toLowerCase();
  const tradeText = (c: Contractor) => (c.tradeIds || []).map((id) => { const t = subTrades.find((x) => x.id === id); return t ? `${t.code} ${t.name}` : ''; }).join(' ');
  const filtered = all.filter((c) => (!statusFilter || c.status === statusFilter) && (!tradeFilter || (c.tradeIds || []).includes(tradeFilter)) && (!owedOnly || owedAJob(c.bidStats))
    && (!q || [c.companyName, c.contactPerson, c.contractNumber, c.licenseNumber, tradeText(c)].some((v) => (v || '').toLowerCase().includes(q))));
  // "Most bids without a job" puts the subs owed work first.
  const shown = order === 'owed'
    ? [...filtered].sort((a, b) => (b.bidStats?.sinceLastAward || 0) - (a.bidStats?.sinceLastAward || 0) || (b.bidStats?.received || 0) - (a.bidStats?.received || 0) || a.companyName.localeCompare(b.companyName))
    : filtered;
  const owedCount = all.filter((c) => owedAJob(c.bidStats)).length;
  const usedTrades = subTrades.filter((t) => all.some((c) => (c.tradeIds || []).includes(t.id)));
  const cols = 'minmax(190px,1.5fr) minmax(200px,1.5fr) 1fr 150px 140px 150px 70px 90px';

  return (
    <div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search company, contact, trade, licence…" style={{ ...input, width: 280 }} />
        <select value={tradeFilter} onChange={(e) => setTradeFilter(e.target.value)} style={{ ...input, width: 'auto', maxWidth: 260 }}>
          <option value="">All trades</option>
          {usedTrades.map((t) => <option key={t.id} value={t.id}>{t.code} {t.name}</option>)}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ ...input, width: 'auto' }}>
          <option value="">All statuses</option>
          {STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <label title={`Subs with ${OWED_A_JOB} or more estimates since their last award`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: owedOnly ? INK : MUTED, fontWeight: owedOnly ? 700 : 500 }}>
          <input type="checkbox" checked={owedOnly} onChange={(e) => setOwedOnly(e.target.checked)} />Owed a job{owedCount ? ` (${owedCount})` : ''}
        </label>
        <select value={order} onChange={(e) => setOrder(e.target.value as 'name' | 'owed')} style={{ ...input, width: 'auto' }} aria-label="Sort">
          <option value="name">A–Z</option>
          <option value="owed">Most bids without a job</option>
        </select>
        <span style={{ fontSize: 12, color: MUTED }}>{all.length} contractors · {employees.filter((e) => e.contractorId).length} contractor workers</span>
        <div style={{ flex: 1 }} />
        {canManage && <button type="button" onClick={() => setAdding(true)} style={btn(true)}>+ Add contractor</button>}
      </div>
      <div style={{ ...card, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <div style={{ minWidth: 1170 }}>
            <div style={headRow(cols)}><span>Company</span><span>Trades</span><span>Contact</span><span>Contract ends</span><span>Insurance</span><span>Bids</span><span>Workers</span><span>Status</span></div>
            {contractors === null && <Skeleton label="Loading…" />}
            {shown.map((c) => (
              <div key={c.id} onClick={() => setOpenId(c.id)} style={{ ...bodyRow(cols), cursor: 'pointer' }}>
                <span style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: INK }}>{c.companyName}</div>
                  {c.contractNumber && <div style={{ fontSize: 11, color: MUTED }}>Contract {c.contractNumber}</div>}
                </span>
                <TradeChips trades={subTrades} ids={c.tradeIds} />
                <span style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12.5 }}>{c.contactPerson || '—'}</div>
                  <div style={{ fontSize: 11, color: MUTED }}>{c.phone || c.email || ''}</div>
                </span>
                <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <span style={{ fontSize: 12 }}>{fmtDate(c.contractEnd)}</span>
                  {c.contractStatus === 'expired' || c.contractStatus === 'expiring' ? <Badge tone={expiryTone(c.contractStatus)}>{expiryLabel(c.contractStatus)}</Badge> : null}
                </span>
                <span><Badge tone={expiryTone(c.insuranceStatus)}>{c.insuranceStatus === 'none' ? 'Not on file' : expiryLabel(c.insuranceStatus)}</Badge></span>
                <span style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12.5 }}>{c.bidStats?.received ? `${c.bidStats.received} bid${c.bidStats.received === 1 ? '' : 's'} · ${c.bidStats.awarded} won` : <span style={{ color: MUTED }}>—</span>}</div>
                  {owedAJob(c.bidStats) && <Badge tone="amber">{c.bidStats!.sinceLastAward} without a job</Badge>}
                </span>
                <span style={{ fontSize: 13, fontWeight: 700 }}>{c.workerCount}</span>
                <span>{statusBadge(c.status)}</span>
              </div>
            ))}
            {contractors && !shown.length && (
              <div style={{ padding: '28px 16px', textAlign: 'center', fontSize: 12.5, color: MUTED }}>
                {all.length ? 'No contractors match these filters.' : 'No contractors yet — add the subcontractors and labour suppliers who send workers to your sites.'}
              </div>
            )}
          </div>
        </div>
      </div>
      {adding && <AddContractorDrawer subTrades={subTrades} onClose={() => setAdding(false)} onCreated={async (c) => { setAdding(false); await load(); setOpenId(c.id); }} />}
    </div>
  );
}

function AddContractorDrawer({ subTrades, onClose, onCreated }: { subTrades: SubcontractorTrade[]; onClose: () => void; onCreated: (c: Contractor) => void }) {
  const { toast } = useApp();
  const [draft, setDraft] = useState<Partial<Contractor>>({ status: 'active', tradeIds: [] });
  const [subs, setSubs] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    // Only People subs that aren't a contractor yet -- the rest already are (one record).
    api.people.list().then((r: any) => setSubs(Array.isArray(r) ? r.filter((p: any) => p.kind === 'Sub' && !p.contractorId && !p.employeeId) : [])).catch(() => {});
  }, []);

  const fromPerson = (id: string) => {
    const p = subs.find((x) => String(x.id) === id);
    if (!p) { setDraft((d) => ({ ...d, personId: undefined })); return; }
    setDraft((d) => ({ ...d, personId: p.id, companyName: p.company || p.name, contactPerson: p.contact || p.name, phone: p.phone, email: p.email }));
  };

  const create = async () => {
    if (!draft.companyName?.trim()) { toast('⚠ Company name is required'); return; }
    setSaving(true);
    try {
      const clean = Object.fromEntries(Object.entries(draft).filter(([, v]) => v !== '' && v != null));
      const c = await api.contractors.create(clean) as Contractor;
      toast(`${c.companyName} added`);
      onCreated(c);
    } catch (e: any) { toast('⚠ ' + (e.message || 'Could not add the contractor')); }
    finally { setSaving(false); }
  };

  return (
    <Drawer title="Add contractor" subtitle="A subcontractor or labour supplier -- it also appears in People as a Sub (one record). Its workers get the same profiles, documents and deployment as your own staff."
      onClose={onClose}
      footer={<><button type="button" onClick={onClose} style={btn()}>Cancel</button><button type="button" onClick={saving ? undefined : create} style={btn(true, saving)}>{saving ? 'Adding…' : 'Add contractor'}</button></>}
    >
      {subs.length > 0 && (
        <div style={{ marginBottom: 18, padding: 12, borderRadius: 10, background: 'var(--c-f7f3ea)' }}>
          <Label text="Start from the People directory (optional)" />
          <select value={draft.personId ?? ''} onChange={(e) => fromPerson(e.target.value)} style={input}>
            <option value="">— New company —</option>
            {subs.map((p) => <option key={p.id} value={p.id}>{p.company || p.name}{p.company && p.name ? ` · ${p.name}` : ''}</option>)}
          </select>
        </div>
      )}
      <ContractorForm draft={draft} patch={(p) => setDraft((d) => ({ ...d, ...p }))} disabled={false} subTrades={subTrades} />
    </Drawer>
  );
}

function ContractorDetail({ contractor, subTrades, employees, trades, projects, assignments, canManage, onBack, onChanged, reloadEmployees, onOpenEmployee }: {
  contractor: Contractor; subTrades: SubcontractorTrade[]; employees: Employee[]; trades: Trade[]; projects: Project[]; assignments: Assignment[]; canManage: boolean;
  onBack: () => void; onChanged: () => Promise<unknown>; reloadEmployees: () => Promise<unknown> | void; onOpenEmployee: (id: string) => void;
}) {
  const { toast, authUser } = useApp();
  const [draft, setDraft] = useState<Partial<Contractor>>(contractor);
  const [addingWorker, setAddingWorker] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  useEffect(() => setDraft(contractor), [contractor.id]);
  useEffect(() => { api.google.status().then((g: any) => setStorageReady(!!g?.connected)).catch(() => {}); }, []);

  const keys = DETAIL_FIELDS.flatMap((s) => s.fields.map((f) => f[0])).concat(['status', 'notes'] as (keyof Contractor)[]);
  const nameMissing = !draft.companyName?.trim();
  // Saves 3 seconds after typing stops (only the changed fields), or at once with Save.
  const auto = useAutosave<Partial<Contractor>>({
    draft, saved: contractor, fields: [...keys, 'tradeIds'], enabled: canManage && !nameMissing, label: 'contractor',
    save: async (changes) => {
      const patch = Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, k === 'tradeIds' ? (v || []) : (v ?? '')]));
      await api.contractors.update(contractor.id, patch);
      await onChanged();
      return { ...contractor, ...changes };
    },
  });
  const workers = employees.filter((e) => e.contractorId === contractor.id);
  const currentOf = (id: string) => assignments.find((a) => a.current && a.employeeId === id && a.assignmentType === 'regular');
  const projectName = (id: number) => projects.find((p) => p.id === id)?.name || `Project ${id}`;
  const tradeName = (e: Employee) => trades.find((t) => t.id === e.tradeId)?.name || e.trade || '—';

  const remove = async () => {
    if (!confirm(`Delete ${contractor.companyName}?`)) return;
    try { await api.contractors.remove(contractor.id); await onChanged(); onBack(); }
    catch (e: any) { toast('⚠ ' + (e.message || 'Could not delete')); }
  };
  const setAccess = async (e: Employee, siteAccessStatus: string) => {
    try { await api.employees.update(e.id, { siteAccessStatus }); await reloadEmployees(); }
    catch (err: any) { toast('⚠ ' + (err.message || 'Could not update access')); }
  };

  const cols = 'minmax(170px,1.4fr) 1fr 1.2fr 110px 170px';

  return (
    <div>
      <div onClick={onBack} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', color: ACCENT, fontWeight: 700, fontSize: 13, marginBottom: 14 }}>← All contractors</div>
      <div style={{ ...card, padding: '18px 20px', display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ fontFamily: BG, fontSize: 22, fontWeight: 700, color: INK }}>{contractor.companyName}</div>
          <div style={{ fontSize: 12.5, color: MUTED, marginTop: 3 }}>{[contractor.contactPerson, contractor.phone, contractor.contractNumber && `Contract ${contractor.contractNumber}`].filter(Boolean).join(' · ') || 'No contact details yet'}</div>
          <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
            {statusBadge(contractor.status)}
            {contractor.contractEnd && <Badge tone={expiryTone(contractor.contractStatus)}>Contract {contractor.contractStatus === 'expired' ? 'expired' : `to ${fmtDate(contractor.contractEnd)}`}</Badge>}
            <Badge tone={expiryTone(contractor.insuranceStatus)}>Insurance: {contractor.insuranceStatus === 'none' ? 'not on file' : expiryLabel(contractor.insuranceStatus).toLowerCase()}</Badge>
            <Badge tone={expiryTone(contractor.licenseStatus)}>Licence: {contractor.licenseStatus === 'none' ? 'not on file' : expiryLabel(contractor.licenseStatus).toLowerCase()}</Badge>
          </div>
          {(contractor.tradeIds || []).length > 0 && <div style={{ marginTop: 8 }}><TradeChips trades={subTrades} ids={contractor.tradeIds} max={8} /></div>}
        </div>
        {canManage && <button type="button" onClick={remove} style={{ ...btn(), color: DANGER }}>Delete</button>}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '6px 0 10px' }}>
        <div style={{ fontFamily: BG, fontSize: 15, fontWeight: 700, color: INK, flex: 1 }}>Workers <span style={{ fontSize: 12, color: MUTED, fontFamily: 'inherit' }}>{workers.length}</span></div>
        {canManage && <button type="button" onClick={() => setAddingWorker(true)} style={btn(true)}>+ Add worker</button>}
      </div>
      <div style={{ ...card, overflow: 'hidden', marginBottom: 18 }}>
        <div style={{ overflowX: 'auto' }}>
          <div style={{ minWidth: 760 }}>
            <div style={headRow(cols)}><span>Worker</span><span>Trade</span><span>Current project</span><span>Status</span><span>Site access</span></div>
            {workers.map((e) => {
              const a = currentOf(e.id);
              return (
                <div key={e.id} style={bodyRow(cols)}>
                  <span onClick={() => onOpenEmployee(e.id)} style={{ cursor: 'pointer' }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: INK }}>{e.name}</div>
                    <div style={{ fontSize: 11, color: MUTED }}>{e.workerId}{e.payRate != null ? ` · rate ${e.payRate}` : ''}</div>
                  </span>
                  <span style={{ fontSize: 12.5 }}>{tradeName(e)}</span>
                  <span style={{ fontSize: 12.5 }}>{a ? `${projectName(a.projectId)}${a.workArea ? ` · ${a.workArea}` : ''}` : <span style={{ color: MUTED }}>Not deployed</span>}</span>
                  <span><StatusPill status={e.employmentStatus || 'active'} /></span>
                  <span>
                    {canManage ? (
                      <select value={e.siteAccessStatus || 'pending'} onChange={(ev) => setAccess(e, ev.target.value)} style={{ ...input, padding: '5px 8px', fontSize: 12 }}>
                        <option value="pending">Access pending</option><option value="granted">Access granted</option><option value="revoked">Access revoked</option>
                      </select>
                    ) : <Badge tone={(ACCESS[e.siteAccessStatus || 'pending'] || ACCESS.pending).tone}>{(ACCESS[e.siteAccessStatus || 'pending'] || ACCESS.pending).label}</Badge>}
                  </span>
                </div>
              );
            })}
            {!workers.length && <div style={{ padding: '22px 16px', textAlign: 'center', fontSize: 12.5, color: MUTED }}>No workers from this contractor yet.</div>}
          </div>
        </div>
      </div>

      <ContractorBids contractor={contractor} projects={projects} subTrades={subTrades} canManage={canManage} onChanged={onChanged} />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14, alignItems: 'start' }}>
        <div style={{ ...card, padding: '18px 20px' }}>
          <ContractorForm draft={draft} patch={(p) => setDraft((d) => ({ ...d, ...p }))} disabled={!canManage} subTrades={subTrades} />
          {canManage && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'flex-end' }}>
              {auto.state === 'dirty' && <button type="button" onClick={() => setDraft(contractor)} style={btn()}>Discard</button>}
              <SaveBar auto={auto} blocked={nameMissing ? 'Company name is required' : undefined} />
            </div>
          )}
        </div>
        <div style={{ ...card, padding: '18px 20px' }}>
          <div style={{ fontFamily: BG, fontSize: 14, fontWeight: 700, color: INK, marginBottom: 6 }}>Documents</div>
          <div style={{ fontSize: 12, color: MUTED, marginBottom: 10 }}>Contract, insurance certificate, trade licence…</div>
          <Attachments
            scope="contractors" taskId={contractor.id} attachments={contractor.attachments} canManage={canManage} storageReady={storageReady}
            onUpload={async (files) => { await api.contractors.uploadAttachments(contractor.id, files); await onChanged(); }}
            onRemove={async (att) => { await api.contractors.removeAttachment(contractor.id, att.id); await onChanged(); }}
            onAddLink={async (name, url) => { await api.contractors.addLink(contractor.id, name, url); await onChanged(); }}
          />
        </div>
        <DirectoryAccessCard contractorId={contractor.id} canManage={canManage} />
        {authUser?.roleKey === 'admin' ? <ContractorLoginCard contractor={contractor} onChanged={onChanged} /> : <PortalAccessCard contractor={contractor} />}
      </div>

      {addingWorker && (
        <AddEmployeeDrawer
          employees={employees} trades={trades} contractors={[contractor]}
          title={`Add worker — ${contractor.companyName}`}
          defaults={{ employmentType: 'contractor_worker', contractorId: contractor.id, siteAccessStatus: 'pending', payType: 'daily' }}
          onClose={() => setAddingWorker(false)}
          onCreated={async (emp) => { setAddingWorker(false); await reloadEmployees(); await onChanged(); onOpenEmployee(emp.id); }}
        />
      )}
    </div>
  );
}

interface PortalAccess { status: 'none' | 'invited' | 'active' | 'removed'; email: string; invitedAt?: string; lastLogin?: string }
const PORTAL_STATUS: Record<PortalAccess['status'], [string, 'green' | 'amber' | 'grey' | 'red']> = {
  none: ['No portal access', 'grey'], invited: ['Invited — not signed in yet', 'amber'], active: ['Active', 'green'], removed: ['Access removed', 'red'],
};

/**
 * The subcontractor portal login for this company: where they see their
 * subcontracts and milestones, send invoices, and follow payments. Shown to
 * people who manage job costs.
 */
function PortalAccessCard({ contractor }: { contractor: Contractor }) {
  const { toast } = useApp();
  const [a, setA] = useState<PortalAccess | null>(null);
  const [hidden, setHidden] = useState(false);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState('');
  useEffect(() => {
    setLink('');
    api.finance.portalAccess(contractor.id)
      .then((r: any) => { setA(r); setEmail(r.email || contractor.email || ''); })
      .catch(() => setHidden(true));
  }, [contractor.id]);
  if (hidden || !a) return null;
  const invite = async () => {
    setBusy(true);
    try {
      const r: any = await api.finance.portalInvite(contractor.id, { email, name: contractor.contactPerson || contractor.companyName });
      setA(r);
      if (r.invite?.sent) { setLink(''); toast(`Invitation emailed to ${r.invite.to}`); }
      else { setLink(r.invite?.url || ''); toast(r.invite?.error ? '⚠ ' + r.invite.error : 'Login created — share the link below'); }
    } catch (e: any) { toast('⚠ ' + (e.message || 'Could not send the invitation')); }
    finally { setBusy(false); }
  };
  const revoke = async () => {
    if (!confirm(`Remove ${contractor.companyName}'s portal access? They won't be able to sign in; their invoices stay on record.`)) return;
    setBusy(true);
    try { setA(await api.finance.portalRevoke(contractor.id) as PortalAccess); toast('Portal access removed'); }
    catch (e: any) { toast('⚠ ' + (e.message || 'Could not remove access')); }
    finally { setBusy(false); }
  };
  const [label, tone] = PORTAL_STATUS[a.status];
  return (
    <div style={{ ...card, padding: '18px 20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <div style={{ fontFamily: BG, fontSize: 14, fontWeight: 700, color: INK, flex: 1 }}>Subcontractor portal</div>
        <Badge tone={tone}>{label}</Badge>
      </div>
      <div style={{ fontSize: 12, color: MUTED, marginBottom: 12, lineHeight: 1.55 }}>
        Their own login to see their subcontracts and milestones, send invoices against them, and follow approval and payment. They see nothing else in the app.
      </div>
      {a.status !== 'none' && (
        <div style={{ fontSize: 12.5, color: INK, marginBottom: 10, lineHeight: 1.6 }}>
          Login: <b>{a.email}</b>
          {a.invitedAt && <div style={{ color: MUTED, fontSize: 12 }}>Last invited {fmtDate(a.invitedAt.slice(0, 10))}</div>}
          {a.lastLogin && <div style={{ color: MUTED, fontSize: 12 }}>Last signed in {fmtDate(a.lastLogin.slice(0, 10))}</div>}
        </div>
      )}
      {a.status !== 'active' && (
        <div style={{ marginBottom: 10 }}>
          <Label text="Email they'll sign in with" />
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="accounts@subcontractor.com" style={input} />
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" onClick={busy || !email.trim() ? undefined : invite} style={btn(true, busy || !email.trim())}>
          {busy ? 'Working…' : a.status === 'none' ? 'Give portal access' : a.status === 'active' ? 'Send a password reset' : a.status === 'removed' ? 'Restore access' : 'Resend invitation'}
        </button>
        {(a.status === 'invited' || a.status === 'active') && <button type="button" onClick={busy ? undefined : revoke} style={{ ...btn(), color: DANGER }}>Remove access</button>}
      </div>
      {link && (
        <div style={{ marginTop: 12, fontSize: 12, color: MUTED, lineHeight: 1.55 }}>
          The email couldn't be sent from here. Send them this link yourself — it lets them set a password:
          <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} style={{ ...input, marginTop: 6, fontSize: 12 }} />
        </div>
      )}
    </div>
  );
}

/**
 * The login on a contractor record -- the same login as on its People entry
 * (one record): the Subcontractor portal or project access, the admin's pick.
 */
function ContractorLoginCard({ contractor, onChanged }: { contractor: Contractor; onChanged: () => Promise<unknown> }) {
  const [person, setPerson] = useState<any | null | undefined>(undefined);
  const load = () => api.people.list().then((r: any) => setPerson((Array.isArray(r) ? r : []).find((p: any) => p.contractorId === contractor.id && !p.employeeId) || null)).catch(() => setPerson(null));
  useEffect(() => { load(); }, [contractor.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (person === undefined) return null;
  if (!person) return <PortalAccessCard contractor={contractor} />;
  return (
    <LoginCard
      subject={{ id: person.id, name: contractor.contactPerson ? `${contractor.contactPerson} (${contractor.companyName})` : contractor.companyName, email: contractor.email || person.email, userId: person.userId || (contractor as any).userId }}
      kind="Sub"
      projects={person.projects || []}
      onLink={(userId, email) => api.people.update(String(person.id), { userId, ...(email ? { email } : {}) })}
      onChanged={async () => { await load(); await onChanged(); }}
    />
  );
}

/** A sub company's contractor record at a glance, on its People entry. */
export function SubContractorSummary({ contractorId, onOpen }: { contractorId: string; onOpen: () => void }) {
  const [c, setC] = useState<any | null | undefined>(undefined);
  const { trades } = useSubcontractorTrades();
  useEffect(() => { api.contractors.list().then((r: any) => setC((Array.isArray(r) ? r : []).find((x: any) => x.id === contractorId) || null)).catch(() => setC(null)); }, [contractorId]);
  if (c === undefined) return <Skeleton label="Loading the contractor record…" />;
  if (!c) return <div style={{ fontSize: 12, color: MUTED }}>The contractor record is being set up — refresh in a moment.</div>;
  const day = (d?: string) => (d ? fmtDate(d.slice(0, 10)) : '');
  const today = todayISO();
  const exp = (d?: string) => (d ? (d.slice(0, 10) < today ? { color: DANGER, fontWeight: 700 } : {}) : { color: MUTED });
  return (
    <div>
      <div style={{ fontSize: 10, fontWeight: 700, color: MUTED, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>Contractor record</div>
      <div style={{ display: 'grid', gap: 5, fontSize: 12.5, color: INK }}>
        <div>Status: <b style={{ textTransform: 'capitalize' }}>{c.status}</b>{c.workerCount ? ` · ${c.workerCount} worker${c.workerCount === 1 ? '' : 's'} on file` : ''}</div>
        <div style={exp(c.licenseExpiry)}>Licence {c.licenseNumber ? `#${c.licenseNumber} ` : ''}{c.licenseExpiry ? `${c.licenseExpiry.slice(0, 10) < today ? 'expired' : 'expires'} ${day(c.licenseExpiry)}` : 'not on file'}</div>
        {/* Nov 19 notes: the licence classifications it holds, with the CSI divisions each covers. */}
        <div>
          Licence classifications:{' '}
          {(c.tradeIds || []).length === 0 ? <span style={{ color: MUTED }}>none on file</span> : (
            <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 4, verticalAlign: 'middle' }}>
              {(c.tradeIds as string[]).map((id) => {
                const t = trades.find((x) => x.id === id);
                if (!t) return null;
                const csi = csiOf(t);
                return (
                  <span key={id} title={t.description || undefined} style={{ padding: '2px 8px', borderRadius: 999, background: 'var(--panel)', border: '1px solid rgba(var(--rgb-shade), 0.1)', fontSize: 11.5, fontWeight: 600 }}>
                    {t.code} {t.name}{csi ? <span style={{ color: MUTED, fontWeight: 500 }}> · CSI {csi}</span> : null}
                  </span>
                );
              })}
            </span>
          )}
        </div>
        <div style={owedAJob(c.bidStats) ? { color: 'var(--c-8a6d12)', fontWeight: 700 } : {}}>Estimates: {bidSummary(c.bidStats)}</div>
        <div style={exp(c.insuranceExpiry)}>Insurance {c.insuranceExpiry ? `${c.insuranceExpiry.slice(0, 10) < today ? 'expired' : 'expires'} ${day(c.insuranceExpiry)}` : 'not on file'}</div>
      </div>
      <div onClick={onOpen} style={{ marginTop: 10, display: 'inline-block', padding: '8px 14px', borderRadius: 999, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', background: 'var(--forest)', color: 'white' }}>
        Open contractor record — trades, contract, insurance, workers
      </div>
    </div>
  );
}
