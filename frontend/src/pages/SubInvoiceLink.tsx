import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, type SubBill } from '../api';
import { LinkProblem, PublicFrame } from '../components/PublicFrame';
import { Skeleton } from '../components/Skeleton';
import { BillDetail, PaymentDrawer, ReturnDrawer, usd } from '../components/finance/SubBillView';
import { btn } from '../components/manpowerUi';

/**
 * The client's page for a sub invoice (Dec 29), from the emailed link -- no
 * account. It opens this one invoice only, for 14 days, until it is resent.
 * Approve or return it for changes as a whole; after approval, record the
 * payment with proof.
 */
export function SubInvoiceLink() {
  const [q] = useSearchParams();
  const token = q.get('token') || '';
  const [b, setB] = useState<SubBill | null>(null);
  const [problem, setProblem] = useState('');
  const [note, setNote] = useState('');
  const [giveBack, setGiveBack] = useState(false);
  const [pay, setPay] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.finance.subBillPublic.get(token).then(setB).catch((e) => setProblem((e as Error).message)); }, [token]);
  const shell = (c: React.ReactNode) => <PublicFrame width={980}>{c}</PublicFrame>;
  if (problem && !b) return shell(<LinkProblem message={problem} />);
  if (!b) return shell(<Skeleton label="Opening the invoice…" />);
  const approve = async () => {
    if (!window.confirm(`Approve ${b.number} for ${usd(b.total)}? Its lines lock once approved.`)) return;
    setBusy(true);
    try { setB(await api.finance.subBillPublic.approve(token)); setNote('Approved. The subcontractor has been told. You can record the payment here when it’s sent.'); }
    catch (e) { setNote((e as Error).message); } finally { setBusy(false); }
  };
  return shell(
    <div style={{ background: 'var(--surface)', borderRadius: 16, padding: 'clamp(16px, 3vw, 24px)', boxShadow: '0 10px 40px rgba(var(--rgb-ink), 0.06)' }}>
      {b.viewer && <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>For {b.viewer}{b.linkExpiresAt ? ` · this link works until ${new Date(b.linkExpiresAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}</div>}
      <BillDetail bill={b}
        onPdf={() => window.open(api.finance.subBillPublic.pdfUrl(token), '_blank')}
        onProof={b.payment?.proof ? () => window.open(api.finance.subBillPublic.proofUrl(token), '_blank') : undefined}
        actions={<>
          {b.can.approve && <button type="button" disabled={busy} onClick={approve} style={btn(true, busy)}>Approve</button>}
          {b.can.return && <button type="button" onClick={() => setGiveBack(true)} style={btn()}>Return for changes</button>}
          {b.can.recordPayment && <button type="button" onClick={() => setPay(true)} style={btn(true)}>Record payment</button>}
        </>} />
      {note && <div role="status" style={{ marginTop: 14, fontSize: 13, fontWeight: 600 }}>{note}</div>}
      {b.status === 'changes_requested' && <div style={{ marginTop: 14, fontSize: 13 }}>Returned to the subcontractor. You’ll get a new link when they resend it.</div>}
      {giveBack && <ReturnDrawer bill={b} onClose={() => setGiveBack(false)} onSubmit={async (x) => { setB(await api.finance.subBillPublic.giveBack(token, x)); setGiveBack(false); setNote('Returned for changes. The subcontractor sees your comments.'); }} />}
      {pay && <PaymentDrawer bill={b} onClose={() => setPay(false)} onSubmit={async (x) => { setB(await api.finance.subBillPublic.pay(token, x)); setPay(false); setNote('Payment recorded. The subcontractor confirms when it arrives.'); }} />}
    </div>,
  );
}
