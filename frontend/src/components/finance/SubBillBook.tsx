import { useEffect, useState } from 'react';
import { api, type SubBill, type SubBillMigration } from '../../api';
import { useApp } from '../../AppContext';
import { ACCENT, BG, DANGER, LINE, MUTED, Badge, Drawer, Label, btn, card, fmtDate, input } from '../manpowerUi';
import { Skeleton } from '../Skeleton';
import { failed } from './financeUi';
import { BILL_TONE, BillDetail, BillRow, PaymentDrawer, ReturnDrawer, openBytes, usd } from './SubBillView';

interface SubcontractLite { id: string; number: string; vendorName: string; status: string; type: string; approverName?: string | null; approverEmail?: string | null }

/**
 * Financials → Sub invoices (Dec 29): one row per sub invoice -- number, total,
 * status, due date -- that opens to its lines. Staff with the right to approve
 * costs can act as the client; older loose cost records move in here with a
 * preview first.
 */
export function SubBillBook({ projectId, subcontracts, onChanged }: { projectId: number; subcontracts: SubcontractLite[]; onChanged: () => void }) {
  const { toast } = useApp();
  const [d, setD] = useState<{ invoices: SubBill[]; canApprove: boolean; canMigrate: boolean } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'open' | SubBill['status']>('all');
  const [giveBack, setGiveBack] = useState<SubBill | null>(null);
  const [pay, setPay] = useState<SubBill | null>(null);
  const [approver, setApprover] = useState<{ id: string; number: string; name: string; email: string } | null>(null);
  const load = () => api.finance.subBills(projectId).then(setD).catch((e) => { failed(toast, e); setD({ invoices: [], canApprove: false, canMigrate: false }); });
  useEffect(() => { load(); }, [projectId]);
  if (!d) return <Skeleton label="Loading sub invoices…" />;
  const replace = (b: SubBill) => { setD({ ...d, invoices: d.invoices.map((x) => (x.id === b.id ? b : x)) }); onChanged(); };
  const approve = async (b: SubBill) => {
    if (!window.confirm(`Approve ${b.number} for ${usd(b.total)}? Its lines lock once approved.`)) return;
    try { replace(await api.finance.subBillApprove(b.id)); toast(`${b.number} approved`); } catch (e) { failed(toast, e); }
  };
  const newLink = async (b: SubBill) => {
    try {
      const r = await api.finance.subBillLink(b.id);
      if (r.sentTo) toast(`A new link went to ${r.sentTo}. Older links stop working.`);
      else { await navigator.clipboard?.writeText(r.link).catch(() => {}); window.prompt('No approver email on this subcontract. Copy the link:', r.link); }
      load();
    } catch (e) { failed(toast, e); }
  };
  const saveApprover = async () => {
    if (!approver) return;
    try { await api.finance.setApprover(approver.id, { name: approver.name, email: approver.email }); setApprover(null); toast('Approver saved'); onChanged(); }
    catch (e) { failed(toast, e); }
  };
  const counts = (k: typeof filter) => d.invoices.filter((i) => k === 'all' || (k === 'open' ? !['paid', 'draft'].includes(i.status) : i.status === k)).length;
  const shown = d.invoices.filter((i) => filter === 'all' || (filter === 'open' ? !['paid', 'draft'].includes(i.status) : i.status === filter));
  const chips: [typeof filter, string][] = [['all', 'All'], ['open', 'Needs action'], ['sent', 'Sent for approval'], ['changes_requested', 'Changes requested'], ['approved', 'Approved'], ['payment_sent', 'Payment sent'], ['paid', 'Paid'], ['draft', 'Draft']];
  const subs = subcontracts.filter((c) => c.type === 'subcontract' && c.status !== 'draft' && c.status !== 'void');
  const totals = {
    billed: d.invoices.filter((i) => !['draft', 'changes_requested'].includes(i.status)).reduce((a, i) => a + Math.round(i.total * 100), 0) / 100,
    paid: d.invoices.filter((i) => i.status === 'paid').reduce((a, i) => a + Math.round(i.total * 100), 0) / 100,
  };

  return (
    <div style={{ display: 'grid', gap: 12 }} aria-label="Sub invoices">
      <div style={{ fontSize: 12, color: MUTED, lineHeight: 1.6 }}>
        Each sub invoice has one number and all its lines. The subcontractor writes and sends it from their portal; it’s approved or returned for changes as a whole — by the client from their emailed link, or here by someone who approves costs. Lines lock once approved.
      </div>
      <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap', fontSize: 12.5 }}>
        <span>Invoices <b>{d.invoices.length}</b></span><span>Billed (sent onward) <b>{usd(totals.billed)}</b></span><span>Paid <b>{usd(totals.paid)}</b></span>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {chips.map(([k, l]) => <div key={k} role="button" tabIndex={0} onClick={() => setFilter(k)} style={{ padding: '5px 11px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', background: filter === k ? ACCENT : 'var(--surface)', color: filter === k ? '#fff' : ACCENT, border: '1px solid ' + (filter === k ? ACCENT : LINE) }}>{l} · {counts(k)}</div>)}
      </div>
      {!shown.length ? <div style={{ ...card, padding: 16, fontSize: 12.5, color: MUTED }}>{d.invoices.length ? 'No invoices here.' : 'No sub invoices yet. Subs send them from their portal; older cost records can be moved in below.'}</div> : (
        <div style={{ ...card, overflow: 'hidden' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '20px minmax(160px,1.6fr) 120px 170px 120px', gap: 10, padding: '8px 14px', fontSize: 10.5, fontWeight: 700, letterSpacing: '.05em', textTransform: 'uppercase', color: MUTED }}>
            <span /><span>Invoice</span><span style={{ textAlign: 'right' }}>Total</span><span>Status</span><span>Due</span>
          </div>
          {shown.map((b) => (
            <BillRow key={b.id} bill={b} sub={`${b.vendorName} · ${b.commitmentNumber}`} open={open === b.id} onToggle={() => setOpen(open === b.id ? null : b.id)}>
              <BillDetail bill={b}
                releaseTools={{
                  onOpen: (id) => openBytes(() => api.finance.releaseFile(id), 'application/pdf', (e) => failed(toast, e)),
                  onMark: d.canApprove ? async (id, kind) => { try { await api.finance.markRelease(id, { kind }); toast('Lien release checked'); await load(); onChanged(); } catch (e) { failed(toast, e); } } : undefined,
                }}
                onPdf={() => openBytes(() => api.finance.subBillPdf(b.id), 'application/pdf', (e) => failed(toast, e))}
                onProof={b.payment?.proof ? () => openBytes(() => api.finance.subBillProof(b.id), b.payment!.proof!.mimeType, (e) => failed(toast, e)) : undefined}
                actions={d.canApprove && (
                  <>
                    {b.can.approve && <button type="button" onClick={() => approve(b)} style={btn(true)}>Approve</button>}
                    {b.can.return && <button type="button" onClick={() => setGiveBack(b)} style={btn()}>Return for changes</button>}
                    {b.can.recordPayment && <button type="button" onClick={() => (b.payBlock ? toast(b.payBlock) : setPay(b))} style={{ ...btn(true), opacity: b.payBlock ? 0.6 : 1 }} title={b.payBlock || ''}>Record payment</button>}
                    {(b.status === 'sent' || b.status === 'approved') && <button type="button" onClick={() => newLink(b)} style={btn()}>Send client a new link</button>}
                  </>
                )}
              />
              {b.status === 'draft' && <div style={{ fontSize: 12, color: MUTED, marginTop: 8 }}>A draft is with the subcontractor — it counts in no total until they send it.</div>}
            </BillRow>
          ))}
        </div>
      )}

      {subs.length > 0 && (
        <div style={{ display: 'grid', gap: 8 }}>
          <h3 style={{ fontFamily: BG, fontSize: 16, margin: '6px 0 0' }}>Who approves each subcontract’s invoices</h3>
          <div style={{ ...card, overflow: 'hidden' }}>
            {subs.map((c, i) => (
              <div key={c.id} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '10px 14px', borderTop: i ? '1px solid ' + LINE : 'none', fontSize: 13, flexWrap: 'wrap' }}>
                <b style={{ flex: '1 1 200px' }}>{c.number} · {c.vendorName}</b>
                <span style={{ color: c.approverEmail ? undefined : MUTED }}>{c.approverEmail ? `${c.approverName || ''} <${c.approverEmail}>` : 'No approver email — invoices can be approved here only'}</span>
                {d.canApprove && <button type="button" onClick={() => setApprover({ id: c.id, number: c.number, name: c.approverName || '', email: c.approverEmail || '' })} style={btn()}>{c.approverEmail ? 'Change' : 'Set approver'}</button>}
              </div>
            ))}
          </div>
        </div>
      )}

      {d.canMigrate && <MoveOldRecords projectId={projectId} onDone={() => { load(); onChanged(); }} />}

      {giveBack && <ReturnDrawer bill={giveBack} onClose={() => setGiveBack(null)} onSubmit={async (x) => { replace(await api.finance.subBillReturn(giveBack.id, x)); setGiveBack(null); toast(`${giveBack.number} returned for changes`); }} />}
      {pay && <PaymentDrawer bill={pay} onClose={() => setPay(null)} onSubmit={async (x) => { replace(await api.finance.subBillPay(pay.id, x)); setPay(null); toast('Payment recorded'); }} />}
      {approver && (
        <Drawer title={`Approver for ${approver.number}`} subtitle="They get an emailed link to approve or return each invoice, and to record payment. It can’t be the subcontractor’s own address." onClose={() => setApprover(null)}
          footer={<button type="button" onClick={saveApprover} style={btn(true)}>Save</button>}>
          <div style={{ display: 'grid', gap: 10 }}>
            <Label text="Name" />
            <input aria-label="Approver name" value={approver.name} onChange={(e) => setApprover({ ...approver, name: e.target.value })} style={input} />
            <Label text="Email" />
            <input aria-label="Approver email" type="email" value={approver.email} onChange={(e) => setApprover({ ...approver, email: e.target.value })} style={input} />
          </div>
        </Drawer>
      )}
    </div>
  );
}

/** Move older loose cost records (one per line) into one invoice per number: preview, then Apply; Undo the same way. */
function MoveOldRecords({ projectId, onDone }: { projectId: number; onDone: () => void }) {
  const { toast } = useApp();
  const [rows, setRows] = useState<{ commitmentId: string; number: string; vendorName: string; toMove: number; undoable: number }[] | null>(null);
  const [preview, setPreview] = useState<SubBillMigration | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => api.finance.subBillMigrationList(projectId).then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); }, [projectId]);
  if (!rows?.length) return null;
  const look = async (id: string) => { try { setPreview(await api.finance.subBillMigrationPreview(id)); } catch (e) { failed(toast, e); } };
  const apply = async () => {
    if (!preview || !window.confirm(`Move ${preview.invoices.length} invoice${preview.invoices.length === 1 ? '' : 's'} on ${preview.commitmentNumber}? You can undo it until one of them moves on.`)) return;
    setBusy(true);
    try { const r = await api.finance.subBillMigrationApply(preview.commitmentId); setPreview(r.preview); toast(`${r.made} invoices made`); load(); onDone(); } catch (e) { failed(toast, e); } finally { setBusy(false); }
  };
  const undo = async (id: string, number: string) => {
    try {
      const dry = await api.finance.subBillMigrationUndo(id, true);
      if (!window.confirm(`Undo the move on ${number}? ${dry.invoices.length} invoices go back to ${dry.invoices.reduce((a: number, i: any) => a + i.lines, 0)} separate cost records.`)) return;
      await api.finance.subBillMigrationUndo(id); toast('Move undone'); setPreview(null); load(); onDone();
    } catch (e) { failed(toast, e); }
  };
  return (
    <div style={{ display: 'grid', gap: 8 }} aria-label="Move older cost records">
      <h3 style={{ fontFamily: BG, fontSize: 16, margin: '6px 0 0' }}>Older sub bills recorded line by line</h3>
      <div style={{ fontSize: 12, color: MUTED }}>Group them into one invoice per invoice number, keeping their dates, statuses, payments and attachments. Anything not yet approved becomes a Draft the sub sends again. See the preview first.</div>
      <div style={{ ...card, overflow: 'hidden' }}>
        {rows.map((r, i) => (
          <div key={r.commitmentId} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '10px 14px', borderTop: i ? '1px solid ' + LINE : 'none', fontSize: 13, flexWrap: 'wrap' }}>
            <b style={{ flex: '1 1 200px' }}>{r.number} · {r.vendorName}</b>
            {r.toMove > 0 && <span>{r.toMove} invoice number{r.toMove === 1 ? '' : 's'} to move</span>}
            {r.toMove > 0 && <button type="button" onClick={() => look(r.commitmentId)} style={btn(true)}>Preview</button>}
            {r.undoable > 0 && <button type="button" onClick={() => undo(r.commitmentId, r.number)} style={btn()}>Undo the move</button>}
          </div>
        ))}
      </div>
      {preview && (
        <Drawer title={`Preview: ${preview.commitmentNumber} · ${preview.vendorName}`} subtitle="Nothing has changed yet." width={760} onClose={() => setPreview(null)}
          footer={preview.invoices.length ? <button type="button" disabled={busy} onClick={apply} style={btn(true, busy)}>{busy ? 'Moving…' : `Apply — make ${preview.invoices.length} invoices`}</button> : undefined}>
          <div style={{ display: 'grid', gap: 12 }}>
            <div style={{ ...card, overflow: 'hidden' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 60px 120px 130px 110px', gap: 8, padding: '8px 12px', fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', color: MUTED }}>
                <span>Invoice</span><span style={{ textAlign: 'right' }}>Lines</span><span style={{ textAlign: 'right' }}>Total</span><span>Becomes</span><span>Dated</span>
              </div>
              {preview.invoices.map((i) => (
                <div key={i.number} style={{ display: 'grid', gridTemplateColumns: '1.4fr 60px 120px 130px 110px', gap: 8, padding: '8px 12px', borderTop: '1px solid ' + LINE, fontSize: 13, alignItems: 'center' }}>
                  <b>{i.number}{i.numberTaken && <span style={{ color: DANGER, fontWeight: 600 }}> — number already used</span>}</b>
                  <span style={{ textAlign: 'right' }}>{i.lines}</span>
                  <span style={{ textAlign: 'right', fontWeight: 700 }}>{usd(i.total)}</span>
                  <span><Badge tone={BILL_TONE[i.status]}>{i.statusLabel}</Badge></span>
                  <span style={{ fontSize: 12, color: MUTED }}>{fmtDate(i.issueDate)}</span>
                </div>
              ))}
            </div>
            <div style={{ ...card, padding: '10px 14px', display: 'grid', gap: 4, fontSize: 13 }} aria-label="Totals check">
              <div>Invoiced in total <b>{usd(preview.totals.invoiced)}</b> of a <b>{usd(preview.totals.committed)}</b> contract</div>
              <div>Paid <b>{usd(preview.totals.paid)}</b> · Draft (not counted as billed) <b>{usd(preview.totals.draft)}</b></div>
              <div>Not yet invoiced <b>{usd(preview.totals.notYetInvoiced)}</b></div>
            </div>
            {preview.skipped.length > 0 && <div style={{ fontSize: 12, color: MUTED }}>Left as they are: {preview.skipped.map((s) => `${s.description || s.id} (${s.why})`).join('; ')}</div>}
          </div>
        </Drawer>
      )}
    </div>
  );
}
