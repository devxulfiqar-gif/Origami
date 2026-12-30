import { useState, type ReactNode } from 'react';
import { RELEASE_KINDS, type ReleaseKind, type SubBill, type SubBillLine, type SubBillPayment, type SubBillReturn, type SubBillStatus } from '../../api';
import { ACCENT, BG, DANGER, INK, LINE, MUTED, Badge, Drawer, Label, btn, card, fmtDate, input, todayISO } from '../manpowerUi';

/**
 * One invoice per sub bill (Dec 29): the same picture for the sub (portal),
 * the client (their link) and staff -- every line with its budget, what was
 * billed before and what's left, the comments and suggested amounts from a
 * "Return for changes", the payment and its proof, and who did what when.
 */

export const usd = (n: number | null | undefined) => '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const BILL_TONE: Record<SubBillStatus, 'grey' | 'amber' | 'blue' | 'green' | 'red'> = {
  draft: 'grey', sent: 'amber', changes_requested: 'red', approved: 'blue', payment_sent: 'blue', paid: 'green',
};
const PARTY: Record<string, string> = { contractor: 'Subcontractor', client: 'Client', staff: 'Staff' };
const METHODS: [string, string][] = [['check', 'Check'], ['ach', 'ACH transfer'], ['wire', 'Wire transfer'], ['card', 'Card'], ['cash', 'Cash'], ['other', 'Other']];
export const methodLabel = (m: string | null | undefined) => METHODS.find(([k]) => k === m)?.[1] || m || '';

/** Open bytes (a PDF or the proof image) in a new tab. */
export async function openBytes(get: () => Promise<ArrayBuffer>, mime: string, onError: (e: unknown) => void) {
  const w = window.open('', '_blank');
  try {
    const url = URL.createObjectURL(new Blob([await get()], { type: mime }));
    if (w) w.location.href = url; else window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 120_000);
  } catch (e) { w?.close(); onError(e); }
}

/** Draft → Sent for approval → Approved → Payment sent → Paid (Changes requested sits on the second step). */
export function BillSteps({ status }: { status: SubBillStatus }) {
  const steps: [SubBillStatus, string][] = [['draft', 'Draft'], ['sent', 'Sent for approval'], ['approved', 'Approved'], ['payment_sent', 'Payment sent'], ['paid', 'Paid']];
  const at = status === 'changes_requested' ? 1 : steps.findIndex(([k]) => k === status);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, flexWrap: 'wrap' }} aria-label="Where the invoice is">
      {steps.map(([k, l], i) => {
        const done = i < at || (i === at && status === 'paid');
        const here = i === at;
        const amber = here && status === 'changes_requested';
        const color = amber ? DANGER : done || here ? 'var(--c-1e6b36)' : MUTED;
        return (
          <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {i > 0 && <span style={{ width: 16, height: 2, background: i <= at ? 'var(--success)' : '#E4E0D8' }} />}
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color, fontWeight: here ? 700 : 500 }}>
              <span style={{ width: 8, height: 8, borderRadius: 99, background: amber ? DANGER : i <= at ? 'var(--success)' : '#E4E0D8' }} />{amber ? 'Changes requested' : l}
            </span>
          </span>
        );
      })}
    </div>
  );
}

function Fact({ k, v }: { k: string; v: ReactNode }) {
  return <div style={{ minWidth: 120 }}><div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: MUTED }}>{k}</div><div style={{ fontSize: 13, fontWeight: 600, marginTop: 2 }}>{v}</div></div>;
}

function Thread({ notes }: { notes: SubBillLine['notes'] }) {
  if (!notes.length) return null;
  return (
    <div style={{ display: 'grid', gap: 4, marginTop: 6 }}>
      {notes.map((n, i) => (
        <div key={i} style={{ fontSize: 12, lineHeight: 1.5, padding: '6px 9px', borderRadius: 8, background: n.party === 'contractor' ? 'var(--mint)' : 'var(--amber-light)' }}>
          <b>{n.by}</b> <span style={{ color: MUTED }}>· {PARTY[n.party] || n.party} · {fmtDate(n.at.slice(0, 10))}</span>
          <div>{n.text}{n.suggested != null && !/Suggested/.test(n.text) ? <> — suggests <b>{usd(n.suggested)}</b></> : null}</div>
        </div>
      ))}
    </div>
  );
}

/** The invoice in full. `lineAction` adds per-line controls (accept a suggestion, reply). */
/** What each side may do with the invoice's lien releases: the sub sends them, staff open and check them. */
export interface ReleaseTools { onUpload?: (file: File, kind: ReleaseKind | '') => Promise<unknown>; onOpen?: (id: string) => void; onMark?: (id: string, kind: ReleaseKind) => Promise<unknown> }

function Releases({ bill, tools }: { bill: SubBill; tools?: ReleaseTools }) {
  const [kind, setKind] = useState<ReleaseKind | ''>(bill.status === 'paid' || bill.status === 'payment_sent' ? 'unconditional_progress' : 'conditional_progress');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [mark, setMark] = useState<Record<string, ReleaseKind>>({});
  if (!bill.releases.length && !tools?.onUpload) return null;
  const run = async (f: () => Promise<unknown>) => { setBusy(true); try { await f(); } finally { setBusy(false); } };
  return (
    <div style={{ ...card, padding: '10px 14px', display: 'grid', gap: 8, fontSize: 13 }} aria-label="Lien releases">
      <b>Lien releases</b>
      {!bill.releases.length && <span style={{ color: MUTED, fontSize: 12.5 }}>None yet. A checked conditional release is needed before this invoice can be paid; the unconditional one follows the payment.</span>}
      {bill.releases.map((r) => (
        <div key={r.id} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ flex: '1 1 200px' }}>{r.label}{r.name ? <span style={{ color: MUTED }}> · {r.name}</span> : null}</span>
          <Badge tone={r.checked ? 'green' : 'amber'}>{r.checked ? 'Checked' : 'Not checked yet'}</Badge>
          {tools?.onOpen && <button type="button" onClick={() => tools.onOpen!(r.id)} style={btn()}>Open</button>}
          {tools?.onMark && !r.checked && (
            <>
              <select aria-label={`Type of ${r.name || 'release'}`} value={mark[r.id] || r.kind || ''} onChange={(e) => setMark({ ...mark, [r.id]: e.target.value as ReleaseKind })} style={{ ...input, width: 'auto' }}>
                <option value="" disabled>Pick the type…</option>
                {RELEASE_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
              </select>
              <button type="button" disabled={busy || !(mark[r.id] || r.kind)} onClick={() => run(() => tools.onMark!(r.id, (mark[r.id] || r.kind) as ReleaseKind))} style={btn(true)}>Mark checked</button>
            </>
          )}
        </div>
      ))}
      {tools?.onUpload && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', borderTop: `1px solid ${LINE}`, paddingTop: 8 }}>
          <select aria-label="Release type" value={kind} onChange={(e) => setKind(e.target.value as ReleaseKind | '')} style={{ ...input, width: 'auto' }}>
            {RELEASE_KINDS.filter((k) => /progress/.test(k.key) || bill.status === 'paid').map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
            <option value="">Not sure</option>
          </select>
          <input aria-label="Signed lien release (PDF or photo)" type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          <button type="button" disabled={busy || !file} onClick={() => run(async () => { await tools.onUpload!(file!, kind); setFile(null); })} style={btn(true)}>Send lien release</button>
        </div>
      )}
    </div>
  );
}

export function BillDetail({ bill, onPdf, onProof, actions, lineAction, showVendor = true, releaseTools }: {
  bill: SubBill; onPdf: () => void; onProof?: () => void; actions?: ReactNode; lineAction?: (l: SubBillLine) => ReactNode; showVendor?: boolean; releaseTools?: ReleaseTools;
}) {
  const cols = 'minmax(220px,2.2fr) 110px 120px 110px 120px';
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 260px' }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <h2 style={{ fontFamily: BG, fontSize: 22, margin: 0 }}>{bill.number}</h2>
            <Badge tone={BILL_TONE[bill.status]}>{bill.statusLabel}</Badge>
            {bill.locked && <span style={{ fontSize: 11.5, color: MUTED }}>🔒 Lines locked</span>}
          </div>
          <div style={{ fontSize: 12.5, color: MUTED, marginTop: 3 }}>{[showVendor && bill.vendorName, `${bill.commitmentNumber} · ${bill.commitmentTitle}`, bill.projectName].filter(Boolean).join(' · ')}</div>
        </div>
        <button type="button" onClick={onPdf} style={btn()}>⬇ PDF</button>
        {actions}
      </div>
      <BillSteps status={bill.status} />
      <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap' }}>
        <Fact k="Issued" v={fmtDate(bill.issueDate)} />
        <Fact k="Due" v={fmtDate(bill.dueDate)} />
        <Fact k="Total" v={usd(bill.total)} />
        <Fact k={`Retention ${bill.retentionPct}%`} v={'−' + usd(bill.retention)} />
        <Fact k="Net payable" v={usd(bill.net)} />
        {bill.approverName && <Fact k="Approver" v={bill.approverName} />}
      </div>
      {bill.status === 'changes_requested' && bill.returnComment && (
        <div role="note" style={{ border: '1px solid #E8C9B8', background: '#FBEFE8', borderRadius: 10, padding: '10px 12px', fontSize: 13, lineHeight: 1.55 }}>
          <b>Returned for changes:</b> “{bill.returnComment}” <span style={{ color: MUTED }}>See the comments on each line below.</span>
        </div>
      )}
      {bill.notes && <div style={{ fontSize: 12.5, color: INK, whiteSpace: 'pre-wrap' }}><b>Notes:</b> {bill.notes}</div>}

      <div style={{ ...card, overflow: 'auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 10, padding: '9px 14px', fontSize: 10.5, fontWeight: 700, letterSpacing: '.05em', textTransform: 'uppercase', color: MUTED, borderBottom: '1px solid ' + LINE, minWidth: 700 }}>
          <span>Milestone · description</span><span style={{ textAlign: 'right' }}>Budget</span><span style={{ textAlign: 'right' }}>Billed before</span><span style={{ textAlign: 'right' }}>Remaining</span><span style={{ textAlign: 'right' }}>This invoice</span>
        </div>
        {bill.lines.map((l) => (
          <div key={l.id} style={{ padding: '10px 14px', borderBottom: '1px solid ' + LINE, minWidth: 700 }}>
            <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 10, alignItems: 'baseline', fontSize: 13 }}>
              <div>
                <b>{l.milestone}{l.subMilestone && l.subMilestone !== l.milestone ? ` › ${l.subMilestone}` : ''}</b>
                {l.description && <div style={{ fontSize: 12, color: MUTED }}>{l.description}</div>}
              </div>
              <span style={{ textAlign: 'right' }}>{l.budget == null ? '—' : usd(l.budget)}</span>
              <span style={{ textAlign: 'right' }}>{l.previouslyBilled == null ? '—' : usd(l.previouslyBilled)}</span>
              <span style={{ textAlign: 'right' }}>{l.remaining == null ? '—' : usd(l.remaining)}</span>
              <span style={{ textAlign: 'right', fontWeight: 700 }}>
                {usd(l.amount)}
                {l.suggested != null && <div style={{ fontSize: 11.5, fontWeight: 700, color: DANGER }}>Suggested {usd(l.suggested)}</div>}
              </span>
            </div>
            <Thread notes={l.notes} />
            {lineAction?.(l)}
          </div>
        ))}
        <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 10, padding: '10px 14px', fontSize: 13, fontWeight: 700, minWidth: 700 }}>
          <span>Invoice total · {bill.lines.length} line{bill.lines.length === 1 ? '' : 's'}</span><span /><span /><span /><span style={{ textAlign: 'right' }}>{usd(bill.total)}</span>
        </div>
      </div>

      <div style={{ ...card, padding: '10px 14px', display: 'flex', gap: 22, flexWrap: 'wrap', fontSize: 12.5 }} aria-label="Subcontract balance">
        <span>Contract value <b>{usd(bill.contract.committed)}</b></span>
        <span>Billed before this invoice <b>{usd(bill.contract.billedBefore)}</b></span>
        <span>Remaining contract balance after it <b>{usd(bill.contract.remainingAfter)}</b></span>
      </div>

      {bill.payBlock && <div style={{ fontSize: 12.5, color: 'var(--c-8a6d12)' }}>Can’t be paid yet: {bill.payBlock}</div>}
      {(bill.status !== 'draft' || releaseTools?.onUpload) && <Releases key={bill.releases.length + bill.status} bill={bill} tools={releaseTools} />}
      {bill.payment && (
        <div style={{ ...card, padding: '10px 14px', fontSize: 13, display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
          <span>💳 Paid <b>{fmtDate(bill.payment.date)}</b>{bill.payment.method ? ` by ${methodLabel(bill.payment.method)}` : ''}{bill.payment.reference ? ` · ref ${bill.payment.reference}` : ''}</span>
          {bill.payment.proof && onProof && <button type="button" onClick={onProof} style={btn()}>📎 Proof of payment ({bill.payment.proof.name})</button>}
        </div>
      )}
      {bill.waitingUnconditional && <div style={{ fontSize: 12.5, color: 'var(--c-8a6d12)' }}>Paid — waiting for the sub’s unconditional lien release.</div>}

      {bill.history.length > 0 && (
        <details>
          <summary style={{ cursor: 'pointer', fontSize: 12.5, fontWeight: 700, color: ACCENT }}>History · {bill.history.length}</summary>
          <div style={{ display: 'grid', gap: 4, marginTop: 8 }}>
            {bill.history.map((h, i) => (
              <div key={i} style={{ fontSize: 12, lineHeight: 1.5 }}>
                <span style={{ color: MUTED }}>{new Date(h.at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</span> · <b>{h.by}</b> <span style={{ color: MUTED }}>({PARTY[h.party] || h.party})</span> — {h.action}{h.comment ? <i> “{h.comment}”</i> : null}
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

/** Return for changes: a general comment (required), and per line a comment and a suggested amount. */
export function ReturnDrawer({ bill, onClose, onSubmit }: { bill: SubBill; onClose: () => void; onSubmit: (d: SubBillReturn) => Promise<void> }) {
  const [comment, setComment] = useState('');
  const [lines, setLines] = useState<Record<string, { text: string; suggestedAmount: string }>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (id: string, k: 'text' | 'suggestedAmount', v: string) => setLines({ ...lines, [id]: { ...(lines[id] || { text: '', suggestedAmount: '' }), [k]: v } });
  const go = async () => {
    if (!comment.trim()) { setErr('Say what needs to change — the subcontractor sees this.'); return; }
    setBusy(true); setErr('');
    try { await onSubmit({ comment: comment.trim(), lines: Object.entries(lines).map(([lineId, x]) => ({ lineId, text: x.text.trim() || undefined, suggestedAmount: x.suggestedAmount.trim() || undefined })).filter((x) => x.text || x.suggestedAmount) }); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Drawer title={`Return ${bill.number} for changes`} subtitle="It goes back to the subcontractor to revise and resend." onClose={onClose}
      footer={<button type="button" disabled={busy} onClick={go} style={btn(true, busy)}>{busy ? 'Returning…' : 'Return for changes'}</button>}>
      <div style={{ display: 'grid', gap: 10 }}>
        <Label text="What needs to change (required)" />
        <textarea aria-label="What needs to change" value={comment} onChange={(e) => setComment(e.target.value)} rows={3} style={{ ...input, resize: 'vertical' }} placeholder="e.g. Automation is only half done — please bill 50% this month." />
        <div style={{ fontSize: 12, color: MUTED }}>Optional, per line: a comment, and an amount you’d approve. The subcontractor can accept the suggestion in one click or reply.</div>
        {bill.lines.map((l) => (
          <div key={l.id} style={{ ...card, padding: 10, display: 'grid', gap: 6 }}>
            <div style={{ fontSize: 12.5 }}><b>{l.milestone}{l.subMilestone && l.subMilestone !== l.milestone ? ` › ${l.subMilestone}` : ''}</b> · billed <b>{usd(l.amount)}</b> <span style={{ color: MUTED }}>(up to {usd(l.remaining)} left)</span></div>
            <input aria-label={`Comment on ${l.milestone}`} value={lines[l.id]?.text || ''} onChange={(e) => set(l.id, 'text', e.target.value)} style={input} placeholder="Comment on this line" />
            <input aria-label={`Suggested amount for ${l.milestone}`} inputMode="decimal" value={lines[l.id]?.suggestedAmount || ''} onChange={(e) => set(l.id, 'suggestedAmount', e.target.value)} style={{ ...input, maxWidth: 200 }} placeholder="Suggested amount, e.g. 500.00" />
          </div>
        ))}
        {err && <div role="alert" style={{ color: DANGER, fontSize: 12.5 }}>{err}</div>}
      </div>
    </Drawer>
  );
}

/** Record the payment: date, method, reference and proof (required). */
export function PaymentDrawer({ bill, onClose, onSubmit }: { bill: SubBill; onClose: () => void; onSubmit: (d: SubBillPayment) => Promise<void> }) {
  const [d, setD] = useState({ date: todayISO(), method: 'wire', reference: '' });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    if (!d.reference.trim()) { setErr('Give the payment reference.'); return; }
    if (!file) { setErr('Attach the proof of payment (PDF or image).'); return; }
    setBusy(true); setErr('');
    try { await onSubmit({ ...d, reference: d.reference.trim(), proof: file }); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Drawer title={`Record payment for ${bill.number}`} subtitle={`Net payable ${usd(bill.net)} (total ${usd(bill.total)} less ${bill.retentionPct}% retention).`} onClose={onClose}
      footer={<button type="button" disabled={busy} onClick={go} style={btn(true, busy)}>{busy ? 'Saving…' : 'Record payment'}</button>}>
      <div style={{ display: 'grid', gap: 10 }}>
        {bill.payBlock && <div style={{ fontSize: 12.5, color: 'var(--c-8a6d12)' }}>{bill.payBlock}</div>}
        <Label text="Payment date" />
        <input aria-label="Payment date" type="date" value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} style={input} />
        <Label text="Method" />
        <select aria-label="Payment method" value={d.method} onChange={(e) => setD({ ...d, method: e.target.value })} style={input}>{METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <Label text="Reference" />
        <input aria-label="Payment reference" value={d.reference} onChange={(e) => setD({ ...d, reference: e.target.value })} style={input} placeholder="Check number or transfer reference" />
        <Label text="Proof of payment (PDF or image, required)" />
        <input aria-label="Proof of payment" type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        {err && <div role="alert" style={{ color: DANGER, fontSize: 12.5 }}>{err}</div>}
      </div>
    </Drawer>
  );
}

/** A row of the invoice list: number, total, status and due date; click to see the lines. */
export function BillRow({ bill, open, onToggle, children, sub }: { bill: SubBill; open: boolean; onToggle: () => void; children?: ReactNode; sub?: string }) {
  const overdue = bill.dueDate && bill.dueDate < todayISO() && !['paid', 'payment_sent'].includes(bill.status) && bill.status !== 'draft';
  return (
    <div style={{ borderTop: '1px solid ' + LINE }}>
      <div role="button" tabIndex={0} aria-expanded={open} onClick={onToggle} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(); } }}
        style={{ display: 'grid', gridTemplateColumns: '20px minmax(160px,1.6fr) 120px 170px 120px', gap: 10, alignItems: 'center', padding: '11px 14px', cursor: 'pointer', fontSize: 13 }}>
        <span style={{ color: MUTED }}>{open ? '▾' : '▸'}</span>
        <span><b>{bill.number}</b>{sub && <span style={{ color: MUTED, fontSize: 12 }}> · {sub}</span>}<div style={{ fontSize: 11.5, color: MUTED }}>{bill.lines.length} line{bill.lines.length === 1 ? '' : 's'}{bill.migrated ? ' · moved from cost records' : ''}</div></span>
        <span style={{ textAlign: 'right', fontWeight: 700 }}>{usd(bill.total)}</span>
        <span><Badge tone={BILL_TONE[bill.status]}>{bill.statusLabel}</Badge></span>
        <span style={{ fontSize: 12, color: overdue ? DANGER : MUTED }}>Due {fmtDate(bill.dueDate)}</span>
      </div>
      {open && <div style={{ padding: '4px 16px 16px 44px' }}>{children}</div>}
    </div>
  );
}
