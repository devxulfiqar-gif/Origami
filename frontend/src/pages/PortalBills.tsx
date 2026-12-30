import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, type SubBill, type SubBillLine, type SubBillMilestone } from '../api';
import { useApp } from '../AppContext';
import { ACCENT, BG, DANGER, LINE, MUTED, Label, btn, card, input, todayISO } from '../components/manpowerUi';
import { Skeleton } from '../components/Skeleton';
import { BillDetail, BillRow, openBytes, usd } from '../components/finance/SubBillView';

/**
 * The sub's invoices in the portal (Dec 29): one number, all its lines. Write a
 * draft, send it for approval, answer a "Return for changes" (accept suggested
 * amounts or reply) and resend, then confirm the payment arrived.
 */

const err = (e: unknown) => (e as Error)?.message || 'Something went wrong';

export function PortalBills({ subcontracts }: { subcontracts: { id: string; number: string; title: string; status: string; projectName: string }[] }) {
  const navigate = useNavigate();
  const [rows, setRows] = useState<SubBill[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const { toast } = useApp();
  useEffect(() => { api.portal.bills().then(setRows).catch((e) => { toast(err(e)); setRows([]); }); }, []);
  const live = subcontracts.filter((s) => s.status === 'approved');
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 220 }}>
          <h1 style={{ fontFamily: BG, fontSize: 26, fontWeight: 700, margin: 0 }}>Invoices</h1>
          <div style={{ fontSize: 13, color: MUTED, marginTop: 2 }}>One invoice number, all its lines. Draft it, send it for approval, and follow it to paid.</div>
        </div>
        {live.length > 0 && <button type="button" onClick={() => navigate(`/portal/invoices/write${live.length === 1 ? `?sc=${live[0].id}` : ''}`)} style={btn(true)}>+ New invoice</button>}
      </div>
      {rows === null ? <Skeleton label="Loading…" /> : !rows.length ? (
        <div style={{ ...card, padding: 18, fontSize: 12.5, color: MUTED }}>No invoices yet.</div>
      ) : (
        <div style={{ ...card, overflow: 'hidden' }}>
          {rows.map((b) => (
            <BillRow key={b.id} bill={b} sub={b.commitmentNumber} open={open === b.id} onToggle={() => setOpen(open === b.id ? null : b.id)}>
              <BillDetail bill={b} showVendor={false} onPdf={() => openBytes(() => api.portal.billPdf(b.id), 'application/pdf', (e) => toast(err(e)))}
                actions={<button type="button" onClick={() => navigate(`/portal/invoices/bill/${b.id}`)} style={btn(true)}>Open</button>} />
            </BillRow>
          ))}
        </div>
      )}
    </div>
  );
}

/** Write or edit a draft: number, dates, notes, and an amount on any milestone (never more than is left on it). */
export function BillEditor({ subcontracts }: { subcontracts: { id: string; number: string; title: string; status: string; projectName: string }[] }) {
  const { id } = useParams();
  const [q] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useApp();
  const [sc, setSc] = useState(q.get('sc') || '');
  const [ms, setMs] = useState<SubBillMilestone[] | null>(null);
  const [head, setHead] = useState({ number: '', issueDate: todayISO(), dueDate: '', notes: '' });
  const [amounts, setAmounts] = useState<Record<string, { id?: string; amount: string; description: string }>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const editing = !!id;

  useEffect(() => {
    if (!id) return;
    api.portal.bill(id).then((b) => {
      setSc(b.commitmentId); setMs(b.milestones);
      setHead({ number: b.number, issueDate: b.issueDate || todayISO(), dueDate: b.dueDate || '', notes: b.notes || '' });
      setAmounts(Object.fromEntries(b.lines.map((l) => [l.commitmentLineId || l.id, { id: l.id, amount: String(l.amount), description: l.description }])));
    }).catch((e) => toast(err(e)));
  }, [id]);
  useEffect(() => { if (!id && sc) api.portal.billNew(sc).then((r) => setMs(r.milestones)).catch((e) => toast(err(e))); }, [sc, id]);

  const cents = (s: string) => { const m = /^\s*\$?([\d,]*)(?:\.(\d{0,2}))?\s*$/.exec(s || ''); if (!m || (!m[1] && !m[2])) return null; return Number(m[1].replace(/,/g, '') || 0) * 100 + Number((m[2] || '').padEnd(2, '0')); };
  const totalC = useMemo(() => Object.values(amounts).reduce((a, x) => a + (cents(x.amount) || 0), 0), [amounts]);
  const save = async () => {
    setProblem('');
    const lines = Object.entries(amounts).filter(([, x]) => x.amount.trim() !== '').map(([commitmentLineId, x]) => ({ id: x.id, commitmentLineId, amount: x.amount.trim(), description: x.description }));
    for (const l of lines) if (cents(l.amount) == null) { setProblem('Give amounts in dollars and cents, e.g. 1,250.00'); return; }
    setBusy(true);
    try {
      const d = { number: head.number, issueDate: head.issueDate, dueDate: head.dueDate || undefined, notes: head.notes, lines };
      const b = editing ? await api.portal.billSave(id!, d) : await api.portal.billCreate({ ...d, commitmentId: sc });
      toast(editing ? 'Draft saved' : 'Draft saved — check it, then send it for approval');
      navigate(`/portal/invoices/bill/${b.id}`);
    } catch (e) { setProblem(err(e)); } finally { setBusy(false); }
  };
  const live = subcontracts.filter((s) => s.status === 'approved');
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <h1 style={{ fontFamily: BG, fontSize: 24, margin: 0 }}>{editing ? `Edit ${head.number}` : 'New invoice'}</h1>
      {!editing && (
        <div style={{ maxWidth: 420 }}>
          <Label text="Subcontract" />
          <select aria-label="Subcontract" value={sc} onChange={(e) => { setSc(e.target.value); setAmounts({}); setMs(null); }} style={input}>
            <option value="">Pick one…</option>
            {live.map((s) => <option key={s.id} value={s.id}>{s.number} · {s.title} ({s.projectName})</option>)}
          </select>
        </div>
      )}
      {sc && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 10 }}>
            <div><Label text="Invoice number" /><input aria-label="Invoice number" value={head.number} onChange={(e) => setHead({ ...head, number: e.target.value })} style={input} placeholder="e.g. Invoice #7" /></div>
            <div><Label text="Issue date" /><input aria-label="Issue date" type="date" value={head.issueDate} onChange={(e) => setHead({ ...head, issueDate: e.target.value })} style={input} /></div>
            <div><Label text="Due date" /><input aria-label="Due date" type="date" value={head.dueDate} onChange={(e) => setHead({ ...head, dueDate: e.target.value })} style={input} placeholder="30 days" /></div>
          </div>
          <div><Label text="Notes (optional)" /><textarea aria-label="Notes" rows={2} value={head.notes} onChange={(e) => setHead({ ...head, notes: e.target.value })} style={{ ...input, resize: 'vertical' }} /></div>
          {!ms ? <Skeleton label="Loading milestones…" /> : (
            <div style={{ ...card, overflow: 'auto' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px,2fr) 110px 120px 110px 150px', gap: 10, padding: '9px 14px', fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', color: MUTED, minWidth: 700 }}>
                <span>Milestone</span><span style={{ textAlign: 'right' }}>Budget</span><span style={{ textAlign: 'right' }}>Billed before</span><span style={{ textAlign: 'right' }}>Left to bill</span><span style={{ textAlign: 'right' }}>This invoice</span>
              </div>
              {ms.map((m) => {
                const x = amounts[m.id] || { amount: '', description: '' };
                const c = cents(x.amount);
                const leftC = Math.round(m.remaining * 100);
                const over = c != null && c > leftC;
                return (
                  <div key={m.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(220px,2fr) 110px 120px 110px 150px', gap: 10, padding: '9px 14px', borderTop: '1px solid ' + LINE, alignItems: 'center', fontSize: 13, minWidth: 700 }}>
                    <div><b>{m.milestone}{m.subMilestone && m.subMilestone !== m.milestone ? ` › ${m.subMilestone}` : ''}</b>
                      {x.amount && <input aria-label={`Description for ${m.milestone}`} value={x.description} onChange={(e) => setAmounts({ ...amounts, [m.id]: { ...x, description: e.target.value } })} placeholder={m.description} style={{ ...input, marginTop: 4, fontSize: 12 }} />}
                    </div>
                    <span style={{ textAlign: 'right' }}>{usd(m.budget)}</span>
                    <span style={{ textAlign: 'right' }}>{usd(m.previouslyBilled)}</span>
                    <span style={{ textAlign: 'right' }}>{usd(m.remaining)}</span>
                    <span style={{ textAlign: 'right' }}>
                      <input aria-label={`Amount for ${m.milestone}`} inputMode="decimal" value={x.amount} disabled={m.remaining <= 0} onChange={(e) => setAmounts({ ...amounts, [m.id]: { ...x, amount: e.target.value } })} style={{ ...input, textAlign: 'right', borderColor: over ? DANGER : undefined }} placeholder="0.00" />
                      {over && <div style={{ fontSize: 11, color: DANGER }}>Only {usd(m.remaining)} left</div>}
                    </span>
                  </div>
                );
              })}
              <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '10px 14px', borderTop: '1px solid ' + LINE, fontWeight: 700, fontSize: 14 }}>Total {usd(totalC / 100)}</div>
            </div>
          )}
          {problem && <div role="alert" style={{ color: DANGER, fontSize: 13 }}>{problem}</div>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" disabled={busy} onClick={save} style={btn(true, busy)}>{busy ? 'Saving…' : 'Save draft'}</button>
            <button type="button" onClick={() => navigate(editing ? `/portal/invoices/bill/${id}` : '/portal/invoices')} style={btn()}>Cancel</button>
          </div>
        </>
      )}
    </div>
  );
}

/** One invoice: send it, answer changes, confirm payment. */
export function PortalBillPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useApp();
  const [b, setB] = useState<SubBill | null>(null);
  const [reply, setReply] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.portal.bill(id!).then(setB).catch((e) => toast(err(e))); }, [id]);
  if (!b) return <Skeleton label="Loading…" />;
  const run = async (fn: () => Promise<SubBill>, done: string) => {
    setBusy(true);
    try { const x = await fn(); setB(x); toast(done); if (x.clientLink) window.prompt('No approver email is set on this subcontract yet, so no email went out. Share this link with whoever approves it:', x.clientLink); }
    catch (e) { toast(err(e)); } finally { setBusy(false); }
  };
  const send = () => {
    const resend = b.status === 'changes_requested';
    const comment = window.prompt(resend ? 'A note for the client with your changes (optional):' : 'A note for the client (optional):', resend ? 'Updated as suggested.' : '');
    if (comment === null) return;
    run(() => api.portal.billSend(b.id, comment), resend ? 'Resent for approval' : 'Sent for approval');
  };
  const suggested = b.lines.filter((l) => l.suggested != null);
  const lineAction = (l: SubBillLine) => b.can.edit && (l.suggested != null || l.notes.length > 0) ? (
    <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
      {l.suggested != null && <button type="button" disabled={busy} onClick={() => run(() => api.portal.billAccept(b.id, l.id), 'Suggestion accepted')} style={btn(true)}>Accept suggestion ({usd(l.suggested)})</button>}
      <input aria-label={`Reply on ${l.milestone}`} value={reply[l.id] || ''} onChange={(e) => setReply({ ...reply, [l.id]: e.target.value })} placeholder="Reply on this line" style={{ ...input, flex: '1 1 220px' }} />
      <button type="button" disabled={busy || !(reply[l.id] || '').trim()} onClick={() => run(async () => { const x = await api.portal.billComment(b.id, l.id, reply[l.id]); setReply({ ...reply, [l.id]: '' }); return x; }, 'Reply added')} style={btn()}>Reply</button>
    </div>
  ) : null;
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <button type="button" onClick={() => navigate('/portal/invoices')} style={{ ...btn(), justifySelf: 'start' }}>← Invoices</button>
      <div style={{ ...card, padding: 18 }}>
        <BillDetail bill={b} showVendor={false} lineAction={lineAction}
          releaseTools={{ onUpload: async (file, kind) => { try { await api.portal.invoiceRelease(b.id, file, kind || undefined); setB(await api.portal.bill(b.id)); toast('Lien release sent'); } catch (e) { toast(err(e)); } } }}
          onPdf={() => openBytes(() => api.portal.billPdf(b.id), 'application/pdf', (e) => toast(err(e)))}
          onProof={b.payment?.proof ? () => openBytes(() => api.portal.billProof(b.id), b.payment!.proof!.mimeType, (e) => toast(err(e))) : undefined}
          actions={<>
            {b.can.edit && <button type="button" onClick={() => navigate(`/portal/invoices/bill/${b.id}/edit`)} style={btn()}>Edit</button>}
            {b.can.edit && suggested.length > 1 && <button type="button" disabled={busy} onClick={() => run(() => api.portal.billAccept(b.id, 'all'), 'Suggestions accepted')} style={btn()}>Accept all suggestions</button>}
            {b.can.send && <button type="button" disabled={busy} onClick={send} style={btn(true, busy)}>{b.status === 'changes_requested' ? 'Resend for approval' : 'Send for approval'}</button>}
            {b.can.confirmPaid && <button type="button" disabled={busy} onClick={() => window.confirm(`Confirm the payment for ${b.number} arrived?`) && run(() => api.portal.billConfirmPaid(b.id), 'Marked paid')} style={btn(true, busy)}>Confirm payment received</button>}
            {b.status === 'draft' && !b.migrated && !b.history.some((h) => /Sent/.test(h.action)) && <button type="button" onClick={async () => { if (!window.confirm('Delete this draft?')) return; try { await api.portal.billDelete(b.id); navigate('/portal/invoices'); } catch (e) { toast(err(e)); } }} style={{ ...btn(), color: DANGER }}>Delete draft</button>}
          </>} />
        {b.status === 'sent' && <div style={{ fontSize: 12.5, color: MUTED, marginTop: 12 }}>With {b.approverName || 'the client'} for approval{b.linkExpiresAt ? ` — their link works until ${new Date(b.linkExpiresAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : ''}.</div>}
        {b.status === 'payment_sent' && <div style={{ fontSize: 12.5, color: ACCENT, marginTop: 12 }}>The client recorded the payment. When it arrives, press “Confirm payment received”.</div>}
      </div>
    </div>
  );
}
