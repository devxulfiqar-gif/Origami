import { useEffect, useState } from 'react';
import { api } from '../../api';
import { useApp } from '../../AppContext';
import { Attachments } from '../Attachments';
import { SortHeader, useSort } from '../SortHeader';
import { ACCENT, BG, DANGER, INK, MUTED, Drawer, Label, btn, card, fmtDate, headRow, input, todayISO } from '../manpowerUi';
import { ApprovalTrail, REIMB_CATEGORIES, ReasonBox, ReimbBadge, failed, label, usd, usd0, type Overview, type Reimbursable, type Rights } from './financeUi';
import { Skeleton } from '../Skeleton';

/**
 * Reimbursable expenses -- one project's, or every project's (the Reimbursement
 * log). Costs incurred for the client and billed back at cost plus markup.
 */
export function ReimbursableList({ projectId, overview, rights, onChanged, onBill }: {
  projectId?: number; overview?: Overview; rights: Rights; onChanged?: () => void; onBill?: (ids: string[]) => void;
}) {
  const { toast } = useApp();
  const [rows, setRows] = useState<Reimbursable[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');
  const [codeOf, setCodeOf] = useState<Record<string, string>>({});
  useEffect(() => { api.csiCodes.list().then((x: any) => setCodeOf(Object.fromEntries((Array.isArray(x) ? x : []).map((c: any) => [c.id, c.code])))).catch(() => {}); }, []);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const load = () => (projectId ? api.finance.reimbursables(projectId) : api.finance.allReimbursables())
    .then((r: any) => setRows(Array.isArray(r) ? r : [])).catch((e: any) => { setRows([]); toast('⚠ ' + (e.message || 'Could not load reimbursables')); });
  useEffect(() => { load(); }, [projectId]);

  const all = rows || [];
  const shown = all.filter((r) => (status === 'all' || r.status === status) && (!q || `${r.number} ${r.description} ${r.vendor || ''} ${r.receiptNumber || ''} ${r.projectName || ''}`.toLowerCase().includes(q.toLowerCase())));
  const total = (pred: (r: Reimbursable) => boolean) => all.filter(pred).reduce((a, r) => a + (r.billable ? r.billAmount : r.cost), 0);
  const ready = all.filter((r) => r.status === 'approved' && r.billable && !r.invoiceId);
  const { sorted, sort, toggle } = useSort(shown, {
    number: (r) => r.number, project: (r) => r.projectName, date: (r) => r.date, desc: (r) => r.description, category: (r) => label(REIMB_CATEGORIES, r.category),
    cost: (r) => r.cost, bill: (r) => (r.billable ? r.billAmount : null), status: (r) => r.status,
  }, null, { date: 'desc', cost: 'desc', bill: 'desc' });
  const H = (k: string, t: string, right?: boolean) => <SortHeader k={k} sort={sort} onSort={toggle} align={right ? 'right' : undefined}>{t}</SortHeader>;
  const cols = `${onBill ? '28px ' : ''}80px ${projectId ? '' : 'minmax(140px,1.2fr) '}100px minmax(200px,2fr) 140px 110px 110px 150px`;

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 10 }}>
        {[
          ...(all.some((r) => r.status === 'needs_details') ? [['Needs details', String(all.filter((r) => r.status === 'needs_details').length), 'quick entries to complete']] : []),
          ['Awaiting approval', usd0(total((r) => r.status === 'submitted')), `${all.filter((r) => r.status === 'submitted').length} expenses`],
          ['Approved · to bill', usd0(total((r) => r.status === 'approved' && r.billable)), `${ready.length} ready for an invoice`],
          ['Billed', usd0(total((r) => r.status === 'billed')), ''],
          ['Not billable (cost only)', usd0(all.filter((r) => !r.billable && r.status !== 'rejected').reduce((a, r) => a + r.cost, 0)), ''],
        ].map(([l, v, sub]) => (
          <div key={l} style={{ ...card, padding: '10px 14px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: MUTED, textTransform: 'uppercase', letterSpacing: '.05em' }}>{l}</div>
            <div style={{ fontFamily: BG, fontSize: 19, fontWeight: 700, color: INK, marginTop: 2 }}>{v}</div>
            {sub && <div style={{ fontSize: 11.5, color: MUTED }}>{sub}</div>}
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search expenses or receipt no." style={{ ...input, width: 240 }} />
        <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ ...input, width: 180 }}>
          <option value="all">All statuses</option><option value="needs_details">Needs details</option><option value="submitted">Awaiting approval</option><option value="approved">Approved</option>
          <option value="billed">Billed</option><option value="rejected">Rejected</option>
        </select>
        <div style={{ flex: 1 }} />
        {onBill && rights.prepareInvoice && picked.size > 0 && <button type="button" onClick={() => { onBill(Array.from(picked)); setPicked(new Set()); }} style={btn(true)}>Invoice {picked.size} selected</button>}
        {rights.submitReimbursables && <button type="button" onClick={() => setCreating(true)} style={btn(!onBill || !picked.size)}>+ Expense</button>}
      </div>
      <div style={{ ...card, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <div style={{ minWidth: projectId ? 880 : 1040 }}>
            <div style={headRow(cols)}>
              {onBill && <span />}{H('number', 'No.')}{!projectId && H('project', 'Project')}{H('date', 'Date')}{H('desc', 'Expense')}{H('category', 'Category')}
              {H('cost', 'Cost', true)}{H('bill', 'To bill', true)}{H('status', 'Status')}
            </div>
            {rows === null && <Skeleton label="Loading…" />}
            {sorted.map((r) => {
              const pickable = r.status === 'approved' && r.billable && !r.invoiceId;
              return (
                <div key={r.id} onClick={() => setOpen(r.id)} style={{ display: 'grid', gridTemplateColumns: cols, gap: 10, alignItems: 'center', padding: '9px 14px', borderTop: '1px solid rgba(var(--rgb-shade), .05)', cursor: 'pointer', fontSize: 12.5, opacity: r.status === 'rejected' ? 0.55 : 1 }}>
                  {onBill && <span onClick={(e) => e.stopPropagation()}>{pickable && <input type="checkbox" checked={picked.has(r.id)} onChange={(e) => { const n = new Set(picked); if (e.target.checked) n.add(r.id); else n.delete(r.id); setPicked(n); }} />}</span>}
                  <b style={{ color: ACCENT }}>{r.number}</b>
                  {!projectId && <span style={{ color: MUTED, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.projectName}</span>}
                  <span>{fmtDate(r.date)}</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.description || <i style={{ color: MUTED }}>Quick entry — needs details</i>}{r.vendor ? <span style={{ color: MUTED }}> · {r.vendor}</span> : null}{r.receiptNumber ? <span style={{ color: MUTED }}> · #{r.receiptNumber}</span> : null}{r.csiCodeId && codeOf[r.csiCodeId] ? <span style={{ color: MUTED }}> · CSI {codeOf[r.csiCodeId]}</span> : null}{r.attachments?.length ? <span style={{ color: MUTED }}> · 📎{r.attachments.length}</span> : null}</span>
                  <span style={{ color: MUTED }}>{label(REIMB_CATEGORIES, r.category)}</span>
                  <span style={{ textAlign: 'right' }}>{usd(r.cost)}</span>
                  <b style={{ textAlign: 'right' }}>{r.billable ? usd(r.billAmount) : <span style={{ color: MUTED, fontWeight: 400 }}>not billed</span>}</b>
                  <span><ReimbBadge s={r.status} /></span>
                </div>
              );
            })}
            {rows && !shown.length && <div style={{ padding: '22px 16px', textAlign: 'center', fontSize: 12.5, color: MUTED }}>{all.length ? 'Nothing matches.' : 'No reimbursable expenses yet.'}</div>}
          </div>
        </div>
      </div>
      {(open || creating) && (
        <ReimbursableDrawer id={open} projectId={projectId} overview={overview} rights={rights}
          onClose={() => { setOpen(null); setCreating(false); load(); }}
          onChanged={(id) => { load(); onChanged?.(); if (id) { setCreating(false); setOpen(id); } }} />
      )}
    </div>
  );
}

export function ReimbursableDrawer({ id, projectId, overview, rights, onClose, onChanged }: {
  id: string | null; projectId?: number; overview?: Overview; rights: Rights; onClose: () => void; onChanged: (id?: string) => void;
}) {
  const { toast } = useApp();
  const [r, setR] = useState<Reimbursable | null>(null);
  const [f, setF] = useState<Record<string, any>>({ date: todayISO(), description: '', category: 'other', vendor: '', receiptNumber: '', csiCodeId: '', cost: '', markupPct: String(overview?.settings.reimbursableMarkupPct ?? ''), billable: true, taxable: false, phaseId: '', notes: '', projectId: projectId ? String(projectId) : '' });
  const [projects, setProjects] = useState<{ id: number; name: string }[]>([]);
  const [rejecting, setRejecting] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  const [codes, setCodes] = useState<{ id: string; code: string; division: string; active?: boolean }[]>([]);
  const [dups, setDups] = useState<NonNullable<Reimbursable['receiptDuplicates']>>([]);
  // Nov 19: a photo of the receipt can go with the first save.
  const [photos, setPhotos] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const phases = overview ? overview.sov.groups.flatMap((g) => g.rows.filter((x) => x.kind === 'phase').map((x) => ({ id: x.id, name: x.name }))) : [];

  const apply = (x: Reimbursable) => {
    setR(x); setRejecting(false);
    setF({ date: x.date, description: x.description, category: x.category, vendor: x.vendor || '', receiptNumber: x.receiptNumber || '', csiCodeId: x.csiCodeId || '', cost: Number(x.cost) > 0 ? String(x.cost) : '', markupPct: String(x.markupPct), billable: x.billable, taxable: x.taxable, phaseId: x.phaseId || '', notes: x.notes || '', projectId: String(x.projectId) });
  };
  const load = () => (id ? api.finance.reimbursable(id).then((x: any) => apply(x)).catch((e: any) => failed(toast, e)) : Promise.resolve());
  useEffect(() => { load(); api.google.status().then((g: any) => setStorageReady(!!g?.connected)).catch(() => {}); }, [id]);
  useEffect(() => { api.csiCodes.list().then((x: any) => setCodes(Array.isArray(x) ? x : [])).catch(() => {}); }, []);
  // The same receipt on another expense: checked as it's typed (after a pause).
  useEffect(() => {
    const receipt = String(f.receiptNumber || '').trim();
    if (!receipt) { setDups([]); return; }
    const t = window.setTimeout(() => { api.finance.receiptCheck(receipt, f.vendor, r?.id).then((x) => setDups(Array.isArray(x) ? x : [])).catch(() => {}); }, 400);
    return () => window.clearTimeout(t);
  }, [f.receiptNumber, f.vendor, r?.id]);
  useEffect(() => { if (!projectId && !id) api.projects.list().then((x: any) => setProjects(Array.isArray(x) ? x.map((p: any) => ({ id: p.id, name: p.name })) : [])).catch(() => {}); }, [projectId, id]);

  const editable = !r || ((r.status === 'needs_details' || r.status === 'submitted' || r.status === 'rejected') && rights.submitReimbursables) || (r.status === 'approved' && rights.approveReimbursables);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const cost = Number(f.cost) || 0;
  const bill = f.billable ? Math.round((cost + cost * (Number(f.markupPct) || 0) / 100) * 100) / 100 : 0;
  const payload = () => ({ ...f, cost: String(f.cost ?? '').trim() === '' ? '' : Number(f.cost), markupPct: f.markupPct === '' ? undefined : Number(f.markupPct), phaseId: f.phaseId || null, csiCodeId: f.csiCodeId || null, receiptNumber: String(f.receiptNumber || '').trim() || null, version: r?.version });

  const save = async () => {
    try {
      if (!r) {
        const pid = projectId || Number(f.projectId);
        if (!pid) { toast('⚠ Choose the project'); return; }
        if (!f.csiCodeId) { toast('⚠ Pick the CSI code'); return; }
        setBusy(true);
        const x = await api.finance.createReimbursable(pid, payload()) as Reimbursable;
        let photoFailed = false;
        if (photos.length) await api.finance.reUpload(x.id, photos).catch(() => { photoFailed = true; });
        toast(photoFailed ? '⚠ Saved, but the photo didn’t upload — open it and add the photo again'
          : x.status === 'needs_details' ? 'Sent — your project coordinator will complete the details' : 'Submitted for approval');
        onChanged(x.id);
      } else { apply(await api.finance.updateReimbursable(r.id, payload()) as Reimbursable); onChanged(); toast('Saved'); }
    } catch (e) { failed(toast, e); } finally { setBusy(false); }
  };
  const decide = async (decision: 'approve' | 'reject', reason?: string) => {
    try { apply(await api.finance.decideReimbursable(r!.id, { decision, reason, version: r!.version }) as Reimbursable); onChanged(); toast(decision === 'approve' ? 'Approved' : 'Rejected'); }
    catch (e) { failed(toast, e); }
  };
  const remove = async () => {
    if (!window.confirm(`Delete ${r!.number}?`)) return;
    try { await api.finance.deleteReimbursable(r!.id); onChanged(); onClose(); } catch (e) { failed(toast, e); }
  };

  return (
    <Drawer title={r ? `${r.number} · ${r.description || 'Quick entry'}` : 'New reimbursable expense'} subtitle={r ? `Submitted by ${r.submittedBy || '—'}${r.projectName ? ` · ${r.projectName}` : ''}` : 'Costs incurred for the client, billed back at cost plus markup'} width={680} onClose={onClose}
      footer={<>
        {r && rights.submitReimbursables && (r.status === 'needs_details' || r.status === 'submitted' || r.status === 'rejected') && <button type="button" onClick={remove} style={{ ...btn(), color: DANGER, marginRight: 'auto' }}>Delete</button>}
        {editable && <button type="button" onClick={busy ? undefined : save} style={{ ...btn(!r || r.status !== 'submitted' || !rights.approveReimbursables), opacity: busy ? 0.6 : 1 }}>{busy ? 'Sending…' : r ? (r.status === 'rejected' ? 'Resubmit' : r.status === 'needs_details' ? 'Save details' : 'Save') : 'Send'}</button>}
        {r?.status === 'submitted' && rights.approveReimbursables && <>
          <button type="button" onClick={() => setRejecting(true)} style={{ ...btn(), color: DANGER }}>Reject</button>
          <button type="button" onClick={() => decide('approve')} style={btn(true)}>Approve</button>
        </>}
      </>}>
      <div style={{ display: 'grid', gap: 14 }}>
        {r && <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <ReimbBadge s={r.status} />
          {r.status === 'approved' && <span style={{ fontSize: 12.5, color: MUTED }}>Approved by {r.approvedBy} · {fmtDate(r.approvedAt)}{r.billable ? ' · ready to go on an invoice' : ''}</span>}
          {r.status === 'needs_details' && <span style={{ fontSize: 12.5, color: MUTED }}>Quick entry from {r.submittedBy || 'the team'}. Fill in what’s missing ({[!String(f.description || '').trim() && 'description', !(Number(f.cost) > 0) && 'cost', !f.date && 'date'].filter(Boolean).join(', ') || 'nothing'}) and save — it then goes for approval.</span>}
          {r.status === 'rejected' && <span style={{ fontSize: 12.5, color: DANGER }}>Rejected by {r.rejectedBy}: {r.rejectedReason}. Correct it and resubmit.</span>}
          {r.status === 'billed' && <span style={{ fontSize: 12.5, color: MUTED }}>Billed on an invoice — correct it with a credit note if needed.</span>}
        </div>}
        {rejecting && <ReasonBox title="Reject expense" tone="danger" confirm="Reject" onCancel={() => setRejecting(false)} onSubmit={(v) => decide('reject', v.reason)} fields={[{ key: 'reason', label: 'Why', type: 'textarea', required: true }]} />}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 12 }}>
          {!r && <div style={{ gridColumn: '1 / -1', fontSize: 12, color: MUTED }}>Only the <b style={{ color: INK }}>project</b> and <b style={{ color: INK }}>CSI code</b> are needed — add a photo of the receipt. Anything you leave empty, your project coordinator fills in.</div>}
          {!projectId && !r && <div style={{ gridColumn: '1 / -1' }}><Label text="Project *" /><select value={f.projectId} onChange={set('projectId')} style={input}><option value="">Choose…</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>}
          <div><Label text={r ? "Date" : "Date (optional)"} /><input disabled={!editable} type="date" value={f.date} onChange={set('date')} style={input} /></div>
          <div><Label text={r ? "Category" : "Category (optional)"} /><select disabled={!editable} value={f.category} onChange={set('category')} style={input}>{REIMB_CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div style={{ gridColumn: '1 / -1' }}><Label text={r ? "Description" : "Description (optional)"} /><input disabled={!editable} value={f.description} onChange={set('description')} placeholder="e.g. Plan printing for permit submittal" style={input} /></div>
          <div><Label text={r ? "Vendor" : "Vendor (optional)"} /><input disabled={!editable} value={f.vendor} onChange={set('vendor')} style={input} /></div>
          <div><Label text={r ? "Receipt number" : "Receipt number (optional)"} /><input disabled={!editable} value={f.receiptNumber} onChange={set('receiptNumber')} placeholder="As printed on the receipt" style={input} /></div>
          <div><Label text="CSI code *" /><select disabled={!editable} value={f.csiCodeId} onChange={set('csiCodeId')} style={{ ...input, borderColor: !f.csiCodeId && !r ? '#D9B650' : undefined }} aria-label="CSI code">
            <option value="">Pick a code…</option>
            {codes.filter((c) => c.active !== false || c.id === f.csiCodeId).map((c) => <option key={c.id} value={c.id}>{c.code} {c.division}</option>)}
          </select></div>
          {dups.length > 0 && (
            <div role="alert" style={{ gridColumn: '1 / -1', padding: '9px 12px', borderRadius: 10, background: 'var(--c-fdf3d8, #FDF3D8)', color: '#7A5A0B', fontSize: 12.5 }}>
              ⚠ Receipt {String(f.receiptNumber).trim()} is already on {dups.map((d) => `${d.number} (${d.projectName}, ${fmtDate(d.date)}, ${usd(d.cost)})`).join('; ')}. Check it isn’t being claimed twice.
            </div>
          )}
          <div><Label text={r ? "Cost ($)" : "Cost ($) (optional)"} /><input disabled={!editable} type="number" min={0} value={f.cost} onChange={set('cost')} style={input} /></div>
          <div><Label text="Markup %" /><input disabled={!editable} type="number" min={0} max={100} value={f.markupPct} onChange={set('markupPct')} placeholder="Project default" style={input} /></div>
          {phases.length > 0 && <div><Label text="Milestone (optional)" /><select disabled={!editable} value={f.phaseId} onChange={set('phaseId')} style={input}><option value="">—</option>{phases.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>}
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12.5 }}><input disabled={!editable} type="checkbox" checked={!!f.billable} onChange={set('billable')} />Bill to the client</label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12.5 }}><input disabled={!editable || !f.billable} type="checkbox" checked={!!f.taxable} onChange={set('taxable')} />Taxable when billed</label>
          <div style={{ gridColumn: '1 / -1' }}><Label text="Notes" /><textarea disabled={!editable} rows={2} value={f.notes} onChange={set('notes')} style={{ ...input, resize: 'vertical' }} /></div>
        </div>
        <div style={{ ...card, padding: '10px 14px', fontSize: 12.5, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <span>Cost <b>{usd(cost)}</b></span>
          {f.billable ? <><span>Markup <b>{usd(bill - cost)}</b></span><span style={{ color: ACCENT }}>Bills <b>{usd(bill)}</b></span></> : <span style={{ color: MUTED }}>Tracked as a project cost only — never invoiced.</span>}
        </div>
        {r ? <Attachments scope="finance-reimbursables" taskId={r.id} attachments={r.attachments || []} canManage={rights.submitReimbursables} storageReady={storageReady}
          onUpload={async (files) => { await api.finance.reUpload(r.id, files); load(); }}
          onRemove={async (att) => { await api.finance.reRemoveAttachment(r.id, att.id); load(); }}
          onAddLink={async (name, url) => { await api.finance.reLink(r.id, name, url); load(); }} />
          : (
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ ...btn(true), display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                📷 {photos.length ? 'Add another photo' : 'Add photo of receipt'}
                <input type="file" accept="image/*,application/pdf" capture="environment" multiple hidden aria-label="Photo of the receipt"
                  onChange={(e) => { const fs = Array.from(e.target.files || []); if (fs.length) setPhotos((p) => [...p, ...fs]); e.target.value = ''; }} />
              </label>
              {photos.map((ph, i) => (
                <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, padding: '4px 10px', borderRadius: 999, background: 'var(--panel)' }}>
                  {ph.name}<button type="button" onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))} aria-label={`Remove ${ph.name}`} style={{ border: 0, background: 'none', cursor: 'pointer', color: MUTED }}>×</button>
                </span>
              ))}
              {!storageReady && <span style={{ fontSize: 11.5, color: MUTED }}>Photos are stored in Google Drive — connect Google in Settings first.</span>}
            </div>
          )}
        <ApprovalTrail items={r?.approvals} />
      </div>
    </Drawer>
  );
}
