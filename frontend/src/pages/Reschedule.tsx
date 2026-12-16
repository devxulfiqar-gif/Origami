import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { Skeleton } from '../components/Skeleton';
import { PublicFrame, LinkProblem } from '../components/PublicFrame';

interface View {
  company: string; accent?: string; kind: 'meeting' | 'site'; label: string; project: string; firstName: string;
  currentAt: string | null; requested: { times: string[]; note: string; at: string } | null;
}

const FIELD: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(var(--rgb-shade), 0.16)', fontSize: 15, fontFamily: 'inherit', background: 'var(--surface)', color: 'var(--ink)' };
const nice = (iso: string) => {
  const d = new Date(iso.length === 16 ? iso + ':00' : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};
/** The earliest a client can pick: tomorrow, as a datetime-local value. */
const minLocal = () => { const d = new Date(Date.now() + 86_400_000); d.setMinutes(0, 0, 0); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

/**
 * Nov 28 deck (slide 4): the private page behind "Need a different time?" in a
 * client's invite. They suggest up to three times and a note; the office picks
 * one and updates the invite. No account, works from a phone.
 */
export function Reschedule() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [v, setV] = useState<View | null>(null);
  const [error, setError] = useState('');
  const [times, setTimes] = useState<string[]>(['', '', '']);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => { api.reschedule.view(token).then((r) => setV(r as View)).catch((e: Error) => setError(e.message)); }, [token]);

  const accent = /^#[0-9a-f]{6}$/i.test(v?.accent || '') ? v!.accent! : 'var(--forest)';
  const card: React.CSSProperties = { width: '100%', background: 'var(--surface)', borderRadius: 16, boxShadow: '0 10px 40px rgba(var(--rgb-ink), 0.08)', padding: '24px 22px', boxSizing: 'border-box' };
  if (!v) return <PublicFrame width={560}>{error ? <LinkProblem message={error} /> : <div style={card}><Skeleton label="Loading…" /></div>}</PublicFrame>;

  const picked = times.filter(Boolean);
  const send = async () => {
    setBusy(true); setError('');
    try {
      setV(await api.reschedule.request(token, { times: picked.map((t) => new Date(t).toISOString()), note: note.trim() }) as View);
      setSent(true);
    } catch (e) { setError((e as Error).message || 'That didn’t send — please try again.'); }
    finally { setBusy(false); }
  };

  return (
    <PublicFrame width={560}>
      <div style={card}>
        <div style={{ fontSize: 22, fontWeight: 700, margin: '0 0 6px', lineHeight: 1.25 }}>{v.firstName ? `Hi ${v.firstName} — ` : ''}need a different time?</div>
        <div style={{ fontSize: 14, color: 'var(--c-5c6b65)', lineHeight: 1.6, marginBottom: 14 }}>
          {v.currentAt ? <>Your {v.label} for {v.project} is set for <b>{nice(v.currentAt)}</b>. </> : <>About your {v.label} for {v.project}. </>}
          Suggest up to three times that suit you and we’ll confirm one and update your invite.
        </div>
        {sent || v.requested ? (
          <div role="status" style={{ padding: '12px 14px', borderRadius: 12, background: 'var(--c-e4efe5)', color: 'var(--c-145c33)', fontSize: 14, lineHeight: 1.6, marginBottom: 14 }}>
            <b>{sent ? 'Thank you — we have your times.' : 'We have your suggested times.'}</b> We’ll confirm one shortly and send you the updated invite.
            {v.requested && <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{v.requested.times.map((t) => <li key={t}>{nice(t)}</li>)}</ul>}
            {!sent && <div style={{ marginTop: 6, fontSize: 13 }}>Want to change them? Pick new times below.</div>}
          </div>
        ) : null}
        {!sent && (
          <div style={{ display: 'grid', gap: 10 }}>
            {times.map((t, i) => (
              <label key={i} style={{ display: 'grid', gap: 4, fontSize: 13, fontWeight: 600 }}>
                {i === 0 ? 'Best time' : `Another option${i === 2 ? ' (optional)' : ''}`}
                <input type="datetime-local" min={minLocal()} value={t} onChange={(e) => setTimes(times.map((x, j) => (j === i ? e.target.value : x)))} style={FIELD} />
              </label>
            ))}
            <label style={{ display: 'grid', gap: 4, fontSize: 13, fontWeight: 600 }}>
              Anything we should know? (optional)
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} placeholder="e.g. mornings work best, or call me instead" style={{ ...FIELD, resize: 'vertical' }} />
            </label>
            {error && <div role="alert" style={{ padding: '10px 12px', borderRadius: 10, background: '#F7E4DB', color: '#8E2E0A', fontSize: 13.5, fontWeight: 600 }}>{error}</div>}
            <button type="button" disabled={busy || !picked.length} onClick={() => void send()} style={{ justifySelf: 'start', padding: '11px 20px', borderRadius: 999, border: 'none', background: accent, color: 'white', fontSize: 15, fontWeight: 700, cursor: picked.length ? 'pointer' : 'default', opacity: picked.length ? 1 : 0.5, fontFamily: 'inherit' }}>
              {busy ? 'Sending…' : 'Send my times'}
            </button>
          </div>
        )}
        <div style={{ fontSize: 12, color: 'var(--c-9aa39d)', marginTop: 16, lineHeight: 1.5 }}>Times are in your own time zone. Questions? Just reply to our email.</div>
      </div>
    </PublicFrame>
  );
}
