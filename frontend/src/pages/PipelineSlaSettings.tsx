import { useEffect, useState } from 'react';
import { api } from '../api';
import { useApp } from '../AppContext';
import { STAGES, BASE_STAGE, DEFAULT_SLA_DAYS, slaExempt, applyStageConfig, type PipelineConfig } from '../data/pipeline';
import { Skeleton } from '../components/Skeleton';

const BG = 'var(--font-display)';
const DEFAULT_AGENDA = '5-minute introductions, then a walkthrough of the project and next steps.';
const input = { boxSizing: 'border-box', padding: '7px 9px', borderRadius: 8, border: '1px solid rgba(var(--rgb-shade), 0.12)', background: 'var(--surface)', fontSize: 13, fontFamily: 'inherit', color: 'var(--ink)', outline: 'none' } as const;

/**
 * Settings → CRM stages (was "Response Times").
 *
 * Dec 4 sync (Edward): an administrator or a principal changes the CRM board
 * without a developer -- each bucket's name (e.g. "Contact attempted" → "First
 * contact"), who is responsible (PC or PM), how long a lead may sit there,
 * and the default agenda for a first meeting. Renaming keeps the stage's
 * key, so leads, tasks and files filed under it stay put.
 */
export function PipelineSlaSettings() {
  const { toast, authUser } = useApp();
  const canEdit = ['admin', 'principal'].includes(String(authUser?.roleKey || ''));
  const [days, setDays] = useState<Record<string, number>>(DEFAULT_SLA_DAYS);
  const [names, setNames] = useState<Record<string, string>>({});
  const [owners, setOwners] = useState<Record<string, 'PC' | 'PM'>>({});
  const [agenda, setAgenda] = useState(DEFAULT_AGENDA);
  const [siteAgenda, setSiteAgenda] = useState('');
  const [texts, setTexts] = useState({ enabled: true, minutes: 60 });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const tracked = STAGES.filter((s) => !slaExempt(s));
  const others = STAGES.filter((s) => slaExempt(s));

  const take = (cfg: PipelineConfig) => {
    setDays({ ...DEFAULT_SLA_DAYS, ...(cfg.slaDays || {}) });
    setNames({ ...(cfg.stageNames || {}) });
    setOwners({ ...(cfg.stageOwners || {}) });
    setAgenda(cfg.defaultAgenda || DEFAULT_AGENDA);
    setSiteAgenda(cfg.siteVisitAgenda || '');
    if (cfg.meetingTexts) setTexts(cfg.meetingTexts);
  };
  useEffect(() => {
    api.pipeline.config().then(take).catch((e: Error) => setError(e.message)).finally(() => setLoading(false));
  }, []);

  const setDay = (key: string, value: string) => {
    const num = Number(value);
    setDays((prev) => ({ ...prev, [key]: Number.isFinite(num) && num >= 0 ? num : 0 }));
  };

  const save = () => {
    setSaving(true);
    setError('');
    api.pipeline.setConfig({ slaDays: days, stageNames: names, stageOwners: owners, defaultAgenda: agenda, siteVisitAgenda: siteAgenda, meetingTexts: texts })
      .then((cfg) => { take(cfg); applyStageConfig(cfg); toast('CRM stages saved'); })
      .catch((e: Error) => setError(e.message))
      .finally(() => setSaving(false));
  };

  const reset = () => { setDays({ ...DEFAULT_SLA_DAYS }); setNames({}); setOwners({}); setAgenda(DEFAULT_AGENDA); setSiteAgenda(''); toast('Back to the defaults — save to apply'); };

  if (loading) return <Skeleton label="Loading…" />;

  const row = (stage: (typeof STAGES)[number], i: number, tracked: boolean) => {
    const base = BASE_STAGE[stage.key];
    const owner = owners[stage.key] || base.owner;
    return (
      <div key={stage.key} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderTop: i ? '1px solid rgba(var(--rgb-shade), 0.05)' : 'none', flexWrap: 'wrap' }}>
        <span style={{ width: 8, height: 8, borderRadius: 2, background: stage.color, flexShrink: 0 }} />
        <div style={{ flex: '1 1 220px', minWidth: 0 }}>
          {canEdit
            ? <input aria-label={`Name of ${base.name}`} value={names[stage.key] ?? base.name} maxLength={40}
                onChange={(e) => setNames((p) => ({ ...p, [stage.key]: e.target.value }))} style={{ ...input, width: '100%', fontWeight: 600 }} />
            : <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>{names[stage.key] || base.name}</div>}
          {(names[stage.key] && names[stage.key] !== base.name) && <div style={{ fontSize: 10.5, color: 'var(--c-9aa39d)', marginTop: 2 }}>was “{base.name}”</div>}
        </div>
        <select aria-label={`Who is responsible for ${base.name}`} disabled={!canEdit} value={owner}
          onChange={(e) => setOwners((p) => ({ ...p, [stage.key]: e.target.value as 'PC' | 'PM' }))} style={{ ...input, width: 190 }}>
          <option value="PC">PC · Coordinator</option>
          <option value="PM">PM · Project Manager</option>
        </select>
        {tracked ? (
          <>
            <input type="number" min={0} max={90} step={0.5} disabled={!canEdit} aria-label={`Target days for ${base.name}`}
              value={days[stage.key] ?? 0} onChange={(e) => setDay(stage.key, e.target.value)} style={{ ...input, width: 70, textAlign: 'right' }} />
            <span style={{ fontSize: 11.5, color: 'var(--muted)', width: 64 }}>{(days[stage.key] ?? 0) === 1 ? 'day target' : 'days target'}</span>
          </>
        ) : <span style={{ fontSize: 11.5, color: 'var(--muted)', width: 142 }}>not timed</span>}
      </div>
    );
  };

  return (
    <div>
      <div style={{ marginBottom: 18 }}>
        <div style={{ fontFamily: BG, fontWeight: 700, fontSize: 18, color: 'var(--ink)' }}>CRM stages</div>
        <div style={{ fontSize: 12.5, color: 'var(--c-5c6b65)', marginTop: 4, maxWidth: 680, lineHeight: 1.6 }}>
          Rename a stage, choose who is responsible for it, and set how long a lead may sit there before its card asks for
          attention (0 stops the timer). Renaming keeps every lead, task and file where it is.
          {!canEdit && <b> Only an administrator or a principal changes these.</b>}
        </div>
      </div>

      {error && (
        <div style={{ padding: '11px 14px', borderRadius: 10, background: '#F7E4DB', border: '1px solid rgba(142,46,10,0.18)', marginBottom: 16, fontSize: 12.5, fontWeight: 600, color: '#8E2E0A' }}>
          {error}
        </div>
      )}

      <div style={{ background: 'var(--surface)', border: '1px solid rgba(var(--rgb-shade), 0.08)', borderRadius: 'var(--r-12)', padding: 6, marginBottom: 12 }}>
        {tracked.map((s, i) => row(s, i, true))}
      </div>
      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.08em', margin: '14px 0 6px' }}>Hold and closed (not timed — parked work is not late)</div>
      <div style={{ background: 'var(--surface)', border: '1px solid rgba(var(--rgb-shade), 0.08)', borderRadius: 'var(--r-12)', padding: 6, marginBottom: 16 }}>
        {others.map((s, i) => row(s, i, false))}
      </div>

      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: 6 }}>Default agenda for a first meeting</div>
      <textarea aria-label="Default meeting agenda" disabled={!canEdit} value={agenda} onChange={(e) => setAgenda(e.target.value)} rows={3} maxLength={1000}
        style={{ ...input, width: '100%', resize: 'vertical', lineHeight: 1.5, marginBottom: 6 }} />
      <div style={{ fontSize: 11.5, color: 'var(--c-9aa39d)', marginBottom: 16 }}>Fills the agenda when someone schedules a virtual or phone meeting with a lead; it can still be changed for each meeting.</div>

      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: 6 }}>Default agenda for a site visit</div>
      <textarea aria-label="Default site visit agenda" disabled={!canEdit} value={siteAgenda} onChange={(e) => setSiteAgenda(e.target.value)} rows={3} maxLength={1000}
        style={{ ...input, width: '100%', resize: 'vertical', lineHeight: 1.5, marginBottom: 6 }} />
      <div style={{ fontSize: 11.5, color: 'var(--c-9aa39d)', marginBottom: 16 }}>Goes on the site-visit calendar invite the client receives; it can still be changed for each visit. The welcome email asking for documents is under Client emails.</div>

      {/* Dec 3 (Edward): an automatic text before each meeting. */}
      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: 6 }}>Reminder texts</div>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--ink)', marginBottom: 6, flexWrap: 'wrap' }}>
        <input type="checkbox" aria-label="Text the client before meetings" disabled={!canEdit} checked={texts.enabled} onChange={(e) => setTexts({ ...texts, enabled: e.target.checked })} />
        Text the client
        <select aria-label="How long before" disabled={!canEdit || !texts.enabled} value={texts.minutes} onChange={(e) => setTexts({ ...texts, minutes: Number(e.target.value) })} style={{ ...input, width: 'auto', padding: '4px 8px' }}>
          {[30, 60, 120, 1440].map((m) => <option key={m} value={m}>{m === 1440 ? '1 day' : m >= 60 ? `${m / 60} hour${m > 60 ? 's' : ''}` : `${m} minutes`}</option>)}
        </select>
        before their virtual meeting and their site visit
      </label>
      <div style={{ fontSize: 11.5, color: 'var(--c-9aa39d)', marginBottom: 16 }}>Sent automatically when texting is set up (Settings → SMS), to the lead’s phone — not to anyone who replied STOP or said no to texts. It ends “We never sell your personal information.” and shows in the lead’s texts.</div>

      {canEdit && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button type="button" onClick={save} disabled={saving} style={{ padding: '10px 20px', borderRadius: 999, border: 0, fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: saving ? 'default' : 'pointer', background: saving ? 'var(--c-9ab0a4)' : 'var(--forest)', color: 'white' }}>
            {saving ? 'Saving…' : 'Save CRM stages'}
          </button>
          <button type="button" onClick={reset} style={{ padding: '10px 16px', borderRadius: 999, fontSize: 12.5, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', border: '1px solid rgba(var(--rgb-shade), 0.12)', background: 'transparent', color: 'var(--forest)' }}>
            Restore defaults
          </button>
        </div>
      )}
    </div>
  );
}
