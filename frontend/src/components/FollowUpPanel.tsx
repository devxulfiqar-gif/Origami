import { useState } from 'react';
import { api } from '../api';
import type { User } from '../data/users';

/** The coordinator gets three chases before the lead is handed on. */
export const MAX_FOLLOW_UPS = 3;

const METHODS = ['Called', 'WhatsApp', 'Voice note', 'Email', 'SMS', 'In person', 'Other'];
/**
 * What came of a chase we made -- it depends on how we tried (Dec 3, Edward):
 * a call is unanswered or gets a voicemail, a message gets no reply.
 */
const CALL_OUTCOMES = ['No answer', 'Left voicemail', 'Spoke to them', 'Call back later', 'Not interested', 'Wrong number'];
const MESSAGE_OUTCOMES = ['No reply', 'Replied', 'Not interested', 'Wrong number'];
const EMAIL_OUTCOMES = ['No reply', 'Replied', 'Not interested', 'Bounced'];
const IN_PERSON_OUTCOMES = ['Spoke to them', 'Call back later', 'Not interested'];
const OTHER_OUTCOMES = ['No answer', 'Left voicemail', 'No reply', 'Spoke to them', 'Call back later', 'Not interested', 'Wrong number'];
/** What they wanted when they got in touch. */
const INBOUND_OUTCOMES = ['Wants to talk', 'Asked a question', 'Ready to proceed', 'Wants to reschedule', 'Not interested', 'Left a message'];

/** The outcomes offered for a chase made this way, or for them getting in touch. */
export function outcomesFor(direction: 'out' | 'in', method: string): string[] {
  if (direction === 'in') return INBOUND_OUTCOMES;
  if (method === 'Called') return CALL_OUTCOMES;
  if (method === 'Email') return EMAIL_OUTCOMES;
  if (method === 'SMS' || method === 'WhatsApp' || method === 'Voice note') return MESSAGE_OUTCOMES;
  if (method === 'In person') return IN_PERSON_OUTCOMES;
  return OTHER_OUTCOMES;
}

/** What each attempt is for, shown before it has been made. */
const PLAN = [
  'First chase',
  'Second chase',
  `Last chase · assign to project manager / admin`,
];

export interface FollowUp {
  /** 'in' when they contacted us; only 'out' entries use an attempt. */
  direction?: 'out' | 'in';
  attempt: number;
  method: string;
  outcome: string;
  note: string;
  target: string;
  contactName: string;
  at: string;
  by: string;
  assignedTo?: string;
}

const chip = (on: boolean, tone: 'method' | 'outcome'): React.CSSProperties => ({
  padding: '5px 11px', borderRadius: 999, fontSize: 11.5, fontWeight: 600, cursor: 'pointer', userSelect: 'none',
  border: '1px solid ' + (on ? (tone === 'method' ? '#5B2BC9' : '#C77A0A') : 'rgba(var(--rgb-shade), 0.12)'),
  background: on ? (tone === 'method' ? '#F1ECFC' : '#FBEEDC') : 'var(--surface)',
  color: on ? (tone === 'method' ? '#5B2BC9' : '#8a5a1e') : '#5c5666',
});

const inputStyle: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 8,
  border: '1px solid rgba(var(--rgb-shade), 0.12)', background: 'var(--surface)', fontSize: 12.5,
  fontFamily: 'inherit', color: 'var(--ink)', outline: 'none',
};

/** Now, in the form a datetime-local input wants (local time). */
const localNow = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

const shortWhen = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

interface Props {
  dealId: string;
  followUps: FollowUp[];
  /** Internal people the lead can be handed to on the last attempt. */
  users: User[];
  onLogged: (followUps: FollowUp[], assignee?: string) => void;
  /**
   * Dec 3 (Edward): the client rings back while you're chasing them -- one
   * click logs it and opens Initial Questions, instead of filling in a
   * contact log mid-call. Offered while the lead is still being chased.
   */
  onCalledBack?: () => void;
}

/**
 * Chasing a lead that has not replied.
 *
 * Three attempts, then it is handed to a manager rather than chased a fourth
 * time by the same person. Each attempt records how it was tried, what came of
 * it, and whether it went to the lead or one of their referrals.
 */
export function FollowUpPanel({ dealId, followUps, users, onLogged, onCalledBack }: Props) {
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState('Called');
  const [outcome, setOutcome] = useState('No answer');
  const [note, setNote] = useState('');
  const [target, setTarget] = useState<'lead' | 'referral'>('lead');
  const [contactName, setContactName] = useState('');
  const [assignToId, setAssignToId] = useState('');
  const [direction, setDirection] = useState<'out' | 'in'>('out');
  /** When it happened -- now, unless it's being logged after the fact (Dec 3, Astrid). */
  const [when, setWhen] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const chases = followUps.filter((f) => f.direction !== 'in');
  const inbound = followUps.filter((f) => f.direction === 'in');
  const done = chases.length;
  const attempt = Math.min(done + 1, MAX_FOLLOW_UPS);
  const isLast = direction === 'out' && attempt === MAX_FOLLOW_UPS;
  const exhausted = done >= MAX_FOLLOW_UPS;
  const outcomes = outcomesFor(direction, method);
  const pickMethod = (m: string) => { setMethod(m); const list = outcomesFor(direction, m); if (!list.includes(outcome)) setOutcome(list[0]); };
  const internal = users.filter((u) => u.tier === 'internal' && u.status !== 'suspended');

  const calledBack = () => {
    setSaving(true); setError('');
    api.pipeline.logFollowUp(dealId, { direction: 'in', method: 'Called', outcome: 'Ready to proceed', note: 'Called back — went straight to Initial Questions', target: 'lead', contactName: '' })
      .then((deal: any) => { onLogged((deal?.followUps || []) as FollowUp[]); setOpen(false); onCalledBack?.(); })
      .catch((e: Error) => setError(e.message))
      .finally(() => setSaving(false));
  };

  const submit = () => {
    if (isLast && !assignToId) { setError('Choose who the lead is handed to.'); return; }
    if (target === 'referral' && !contactName.trim()) { setError('Who did you contact?'); return; }
    setSaving(true);
    setError('');
    const assignTo = internal.find((u) => u.id === assignToId);
    api.pipeline.logFollowUp(dealId, {
      direction, method, outcome, note: note.trim(), target,
      contactName: contactName.trim(),
      at: when ? new Date(when).toISOString() : undefined,
      assignToId: isLast ? assignToId : undefined,
      assignToName: isLast ? assignTo?.name : undefined,
    })
      .then((deal: any) => {
        onLogged((deal?.followUps || []) as FollowUp[], deal?.assignee);
        setOpen(false); setNote(''); setContactName(''); setTarget('lead');
        setMethod('Called'); setOutcome('No answer'); setAssignToId(''); setDirection('out'); setWhen('');
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setSaving(false));
  };

  return (
    <div style={{ padding: '14px 20px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--ink)' }}>Follow-up</span>
        <span onClick={() => { setOpen((v) => !v); if (!open) { setDirection(exhausted ? 'in' : 'out'); setOutcome(exhausted ? 'Wants to talk' : 'No answer'); } }}
          style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 700, color: '#5B2BC9', cursor: 'pointer' }}>
          {open ? 'Cancel' : exhausted ? '+ Log contact' : '+ Log an attempt'}
        </span>
      </div>

      {onCalledBack && (
        <button type="button" onClick={saving ? undefined : calledBack} disabled={saving}
          title="Logs that they called you and opens Initial Questions, so you can go straight into it on the call"
          style={{ display: 'block', width: '100%', marginBottom: 12, padding: '10px 14px', borderRadius: 10, border: '1px solid rgba(var(--rgb-forest), 0.35)', background: 'var(--c-e7f0e8)', color: 'var(--forest)', fontSize: 12.5, fontWeight: 700, fontFamily: 'inherit', cursor: saving ? 'default' : 'pointer', textAlign: 'left' }}>
          📞 They called back → start Initial Questions
        </button>
      )}
      {!open && error && <div style={{ fontSize: 11.5, fontWeight: 600, color: '#8E2E0A', marginBottom: 8 }}>{error}</div>}

      <div style={{ fontSize: 12.5, fontWeight: 700, color: '#14081F', marginBottom: 8 }}>
        {exhausted ? `All ${MAX_FOLLOW_UPS} attempts made` : `Attempt ${attempt} of ${MAX_FOLLOW_UPS}`}
      </div>

      {/* The three chases: what was done, or what is planned. */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        {Array.from({ length: MAX_FOLLOW_UPS }, (_, i) => {
          const made = chases[i];
          const isNext = !made && i === done;
          return (
            <div key={i} style={{ display: 'flex', gap: 9, alignItems: 'flex-start', opacity: made || isNext ? 1 : 0.5 }}>
              <span style={{
                width: 18, height: 18, borderRadius: 999, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 9.5, fontWeight: 700,
                background: made ? 'var(--forest)' : isNext ? '#EDE3CF' : 'var(--c-f0eee9)',
                color: made ? 'white' : '#756E80',
              }}>{i + 1}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                {made ? (
                  <>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)' }}>
                      {PLAN[i].split(' · ')[0]} · {made.method} · {made.outcome}
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--muted)', marginTop: 1 }}>
                      {shortWhen(made.at)} · {made.by}
                      {made.target === 'referral' && made.contactName ? ` · via ${made.contactName}` : ''}
                      {made.assignedTo ? ` · handed to ${made.assignedTo}` : ''}
                    </div>
                    {made.note && (
                      <div style={{ fontSize: 11, color: '#4A4357', marginTop: 4, padding: '6px 9px', background: 'var(--panel)', borderRadius: 7, lineHeight: 1.4 }}>
                        {made.note}
                      </div>
                    )}
                  </>
                ) : (
                  <div style={{ fontSize: 12, color: '#756E80' }}>{PLAN[i]}</div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {inbound.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--muted)', marginBottom: 6 }}>
            They contacted us
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {inbound.map((f, i) => (
              <div key={i} style={{ padding: '7px 10px', borderRadius: 8, background: 'var(--mist)', border: '1px solid rgba(var(--rgb-success), 0.16)' }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)' }}>{f.method} · {f.outcome}</div>
                <div style={{ fontSize: 10.5, color: 'var(--muted)', marginTop: 1 }}>
                  {shortWhen(f.at)} · logged by {f.by}
                  {f.contactName ? ` · ${f.contactName}` : ''}
                </div>
                {f.note && <div style={{ fontSize: 11, color: '#4A4357', marginTop: 4, lineHeight: 1.4 }}>{f.note}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {open && (
        <div style={{ marginTop: 12, padding: 12, borderRadius: 10, background: '#F9F7FE', border: '1px solid rgba(91,43,201,0.12)' }}>
          {error && <div style={{ fontSize: 11.5, fontWeight: 600, color: '#8E2E0A', marginBottom: 8 }}>{error}</div>}

          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--body)', marginBottom: 6 }}>Which way round?</div>
          <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
            <span onClick={() => { if (!exhausted) { setDirection('out'); setOutcome('No answer'); } }}
              title={exhausted ? `All ${MAX_FOLLOW_UPS} chases have been made` : 'A chase we made'}
              style={{ ...chip(direction === 'out', 'method'), opacity: exhausted ? 0.45 : 1, cursor: exhausted ? 'default' : 'pointer' }}>
              We contacted them
            </span>
            <span onClick={() => { setDirection('in'); setOutcome('Wants to talk'); }} style={chip(direction === 'in', 'method')}>
              They contacted us
            </span>
          </div>
          {direction === 'in' && (
            <div style={{ fontSize: 10.5, color: 'var(--muted)', marginBottom: 10, lineHeight: 1.45 }}>
              Recorded without using up a chase — them getting in touch is what the chasing was for.
            </div>
          )}

          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--body)', marginBottom: 6 }}>
            {direction === 'in' ? 'Who got in touch?' : 'Who did you contact?'}
          </div>
          <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
            <span onClick={() => setTarget('lead')} style={chip(target === 'lead', 'method')}>The lead</span>
            <span onClick={() => setTarget('referral')} style={chip(target === 'referral', 'method')}>{direction === 'in' ? 'Someone else' : 'A referral'}</span>
          </div>
          {target === 'referral' && (
            <input value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Name of the person you contacted" style={{ ...inputStyle, marginBottom: 10 }} />
          )}

          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--body)', marginBottom: 6 }}>{direction === 'in' ? 'How did they reach you?' : 'How did you try?'}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
            {METHODS.map((m) => <span key={m} onClick={() => pickMethod(m)} style={chip(method === m, 'method')}>{m}</span>)}
          </div>

          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--body)', marginBottom: 6 }}>What happened?</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
            {outcomes.map((o) => <span key={o} onClick={() => setOutcome(o)} style={chip(outcome === o, 'outcome')}>{o}</span>)}
          </div>

          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--body)', marginBottom: 6 }}>When?</div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10, flexWrap: 'wrap' }}>
            <input type="datetime-local" aria-label="When it happened" value={when} max={localNow()} onChange={(e) => setWhen(e.target.value)} style={{ ...inputStyle, width: 'auto' }} />
            <span style={{ fontSize: 10.5, color: 'var(--muted)' }}>{when ? <span onClick={() => setWhen('')} style={{ cursor: 'pointer', textDecoration: 'underline' }}>Just now instead</span> : 'Leave empty for just now — set it if you’re logging this later.'}</span>
          </div>

          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Anything worth remembering…" style={{ ...inputStyle, resize: 'vertical', marginBottom: 10 }} />

          {isLast && (
            <div style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--body)', marginBottom: 5 }}>
                Hand to <span style={{ color: '#8E2E0A' }}>*</span>
              </div>
              <select value={assignToId} onChange={(e) => setAssignToId(e.target.value)} style={inputStyle}>
                <option value="">Choose a project manager or admin…</option>
                {internal.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
              <div style={{ fontSize: 10.5, color: 'var(--muted)', marginTop: 4, lineHeight: 1.45 }}>
                This is the last chase, so the lead moves to them rather than being called a fourth time.
              </div>
            </div>
          )}

          <div onClick={saving ? undefined : submit} style={{ padding: '9px 16px', borderRadius: 999, fontSize: 12.5, fontWeight: 700, textAlign: 'center', cursor: saving ? 'default' : 'pointer', background: saving ? 'var(--c-9ab0a4)' : 'var(--forest)', color: 'white' }}>
            {saving ? 'Saving…' : direction === 'in' ? 'Log their contact' : `Log attempt ${attempt}`}
          </div>
        </div>
      )}
    </div>
  );
}
