import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { SignaturePad } from '../components/SignaturePad';
import { Skeleton } from '../components/Skeleton';

const BG = 'var(--font-display)';
const money = (v: string) => {
  const t = (v || '').trim();
  if (!t) return '';
  const n = Number(t.replace(/[$,\s]/g, ''));
  return Number.isFinite(n) && n > 0 ? n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n % 1 ? 2 : 0 }) : t;
};

/**
 * The prospect's own page for reviewing and signing a proposal -- reached
 * from the link in the proposal email, no Origami account needed. Access is
 * entirely the signed, 10-day token in the URL; there is no login here.
 */
export function SignProposal() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [doc, setDoc] = useState<{
    dealName: string; subject: string; html: string; amount: string;
    signedAt: string; signedByName: string; signatureImage?: string;
    requiresSecondSignatory?: boolean; signedAt2?: string; signedByName2?: string; signatureImage2?: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [image, setImage] = useState('');
  const [certified, setCertified] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) { setError('This link is missing its signing code.'); setLoading(false); return; }
    api.proposals.public.get(token)
      .then((res: any) => setDoc(res))
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [token]);

  // Which signature slot the form on screen is for -- the second signatory
  // (e.g. a spouse) only signs once the first slot is filled, using the
  // same link.
  const slot: 1 | 2 = doc?.signedAt ? 2 : 1;
  const needsSecondSignature = !!doc?.requiresSecondSignatory && !!doc?.signedAt && !doc?.signedAt2;
  const fullySigned = !!doc?.signedAt && (!doc?.requiresSecondSignatory || !!doc?.signedAt2);

  const submit = () => {
    if (!name.trim()) { setError('Type your name to certify the signature.'); return; }
    if (!image) { setError('Draw your signature above.'); return; }
    if (!reviewed) { setError('Confirm you have reviewed the entire document above.'); return; }
    if (!certified) { setError('Check the certification box first.'); return; }
    setError('');
    setSubmitting(true);
    api.proposals.public.sign(token, name.trim(), email.trim(), image, reviewed, slot)
      .then((res: any) => {
        setDoc(res);
        // Reset the form for a second signatory, who is not the same person.
        setName(''); setEmail(''); setImage(''); setCertified(false); setReviewed(false);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setSubmitting(false));
  };

  const shell = (children: React.ReactNode) => (
    <div style={{ minHeight: '100vh', background: 'var(--panel)', padding: '24px 16px', boxSizing: 'border-box' }}>
      <div style={{ maxWidth: 780, margin: '0 auto' }}>
        <div style={{ fontFamily: BG, fontWeight: 800, fontSize: 18, color: 'var(--forest)', marginBottom: 18 }}>Origami Design + Build</div>
        {children}
      </div>
    </div>
  );

  // The real, rendered PDF -- a template's own {{clientSignature}}/{{signedDate}}
  // tokens are merged in server-side, so the drawn signature appears right
  // where the document put it once signed. Cache-busted on signedAt so the
  // just-submitted signature shows immediately instead of the cached blank copy.
  const pdfUrl = token ? `${api.proposals.public.pdfUrl(token)}&v=${encodeURIComponent((doc?.signedAt || '0') + (doc?.signedAt2 || ''))}` : '';

  if (loading) return shell(<Skeleton label="Loading…" />);
  if (!doc) return shell(<div style={{ fontSize: 13.5, color: '#8E2E0A', fontWeight: 600 }}>{error || 'This proposal could not be found.'}</div>);

  return shell(
    <div>
      <div style={{ background: 'var(--surface)', border: '1px solid rgba(var(--rgb-shade), 0.06)', borderRadius: 'var(--r-14)', padding: 18, marginBottom: 16 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{doc.dealName}</div>
        <div style={{ fontFamily: BG, fontWeight: 700, fontSize: 21, color: 'var(--ink)', marginTop: 4, marginBottom: 4 }}>{doc.subject}</div>
        {/* Dec 10: the amount was fetched but never shown. */}
        {money(doc.amount) && <div style={{ fontSize: 15, color: 'var(--ink)', marginBottom: 6 }}>Proposed amount: <b>{money(doc.amount)}</b></div>}
        <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 14 }}>Scroll through the document below — the signing section is at the end.</div>
        <iframe
          title={doc.subject}
          src={pdfUrl}
          style={{ width: '100%', height: '70vh', minHeight: 420, border: '1px solid rgba(var(--rgb-shade), 0.08)', borderRadius: 10, display: 'block' }}
        />
      </div>

      <div style={{ background: 'var(--surface)', border: '1px solid rgba(var(--rgb-shade), 0.06)', borderRadius: 'var(--r-14)', padding: 22 }}>
        <div style={{ fontFamily: BG, fontWeight: 700, fontSize: 16, color: 'var(--ink)', marginBottom: 4 }}>Approval</div>
        {fullySigned ? (
          <div>
            <div style={{ fontSize: 13, color: 'var(--success-deep)', fontWeight: 600 }}>
              Signed by {doc.signedByName}{doc.signedByName2 ? ` and ${doc.signedByName2}` : ''} on {new Date(doc.signedAt).toLocaleString()}. Your project team has been notified.
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 4 }}>Your signature now appears on the document above.</div>
          </div>
        ) : (
          <>
            {needsSecondSignature ? (
              <div style={{ fontSize: 12.5, color: 'var(--success-deep)', marginBottom: 14, lineHeight: 1.6 }}>
                Signed by {doc.signedByName}. This agreement needs a second signatory — sign below to complete it.
              </div>
            ) : (
              <div style={{ fontSize: 12.5, color: 'var(--muted)', marginBottom: 14, lineHeight: 1.6 }}>
                Review the proposal above, then sign below to approve it and move your project forward.
              </div>
            )}
            {error && <div style={{ padding: '9px 12px', borderRadius: 9, background: '#F7E4DB', color: '#8E2E0A', fontSize: 12, fontWeight: 600, marginBottom: 12 }}>{error}</div>}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
              <div>
                <label style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Your name</label>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" style={{ width: '100%', boxSizing: 'border-box', padding: '9px 11px', borderRadius: 9, border: '1px solid rgba(var(--rgb-shade), 0.14)', fontSize: 13.5, marginTop: 4 }} />
              </div>
              <div>
                <label style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Email (optional)</label>
                <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" style={{ width: '100%', boxSizing: 'border-box', padding: '9px 11px', borderRadius: 9, border: '1px solid rgba(var(--rgb-shade), 0.14)', fontSize: 13.5, marginTop: 4 }} />
              </div>
            </div>
            <SignaturePad onChange={setImage} />
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12, color: 'var(--body)', marginTop: 12, cursor: 'pointer', lineHeight: 1.5 }}>
              <input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} style={{ marginTop: 2 }} />
              I have reviewed the entire document above, page by page.
            </label>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12, color: 'var(--body)', marginTop: 8, cursor: 'pointer', lineHeight: 1.5 }}>
              <input type="checkbox" checked={certified} onChange={(e) => setCertified(e.target.checked)} style={{ marginTop: 2 }} />
              I certify that this is my legal signature and that I intend to sign this document electronically.
            </label>
            <div
              onClick={submitting ? undefined : submit}
              style={{ marginTop: 14, display: 'inline-block', padding: '11px 22px', borderRadius: 999, fontSize: 13.5, fontWeight: 700, cursor: submitting ? 'default' : 'pointer', background: submitting ? 'var(--c-9ab0a4)' : 'var(--forest)', color: 'white' }}
            >
              {submitting ? 'Submitting…' : 'Sign & approve'}
            </div>
          </>
        )}
      </div>
    </div>,
  );
}
