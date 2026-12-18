import { useEffect, useState } from 'react';
import { api } from '../api';
import { useApp } from '../AppContext';
import type { WelcomeEmailTemplate } from '../data/pipeline';
import { Skeleton } from '../components/Skeleton';

const BG = 'var(--font-display)';
const input = { boxSizing: 'border-box', width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid rgba(var(--rgb-shade), 0.12)', background: 'var(--surface)', fontSize: 13, fontFamily: 'inherit', color: 'var(--ink)', outline: 'none', lineHeight: 1.5 } as const;
const label = { fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.08em', margin: '16px 0 6px' } as const;
const hint = { fontSize: 11.5, color: 'var(--c-9aa39d)', marginTop: 4 } as const;

type Row = { name: string; text: string };

/**
 * Settings → Client emails (Dec 4 sync, Edward): "these templated emails --
 * I don't know where they're coming from." The welcome email that asks a new
 * client for as-builts and other documents is edited here by an administrator
 * or a principal: subject, opening line, a short explanation of each document
 * (clients don't know what an as-built is), an "anything else" line and the
 * closing. The first-meeting agenda lives under CRM stages.
 */
export function ClientEmailSettings() {
  const { toast, authUser } = useApp();
  const canEdit = ['admin', 'principal'].includes(String(authUser?.roleKey || ''));
  const [tpl, setTpl] = useState<WelcomeEmailTemplate | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const take = (t: WelcomeEmailTemplate) => { setTpl(t); setRows(Object.entries(t.definitions || {}).map(([name, text]) => ({ name, text }))); };
  useEffect(() => { api.pipeline.config().then((c) => take(c.welcomeEmail)).catch((e: Error) => setError(e.message)); }, []);

  if (!tpl) return error ? <div style={{ color: '#8E2E0A', fontSize: 13 }}>{error}</div> : <Skeleton label="Loading…" />;
  const set = (p: Partial<WelcomeEmailTemplate>) => setTpl({ ...tpl, ...p });
  const setRow = (i: number, p: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));

  const save = () => {
    setSaving(true); setError('');
    const definitions = Object.fromEntries(rows.filter((r) => r.name.trim()).map((r) => [r.name.trim(), r.text]));
    api.pipeline.setConfig({ welcomeEmail: { ...tpl, definitions } })
      .then((c) => { take(c.welcomeEmail); toast('Client email saved'); })
      .catch((e: Error) => setError(e.message))
      .finally(() => setSaving(false));
  };
  const reset = () => {
    if (!confirm('Put the welcome email back to the standard wording?')) return;
    api.pipeline.setConfig({ welcomeEmail: null })
      .then((c) => { take(c.welcomeEmail); toast('Back to the standard wording'); })
      .catch((e: Error) => setError(e.message));
  };

  const field = (key: keyof Omit<WelcomeEmailTemplate, 'definitions'>, title: string, rowsN: number, note?: string) => (
    <>
      <div style={label}>{title}</div>
      {rowsN === 1
        ? <input aria-label={title} disabled={!canEdit} value={tpl[key]} maxLength={150} onChange={(e) => set({ [key]: e.target.value })} style={input} />
        : <textarea aria-label={title} disabled={!canEdit} value={tpl[key]} rows={rowsN} maxLength={2000} onChange={(e) => set({ [key]: e.target.value })} style={{ ...input, resize: 'vertical' }} />}
      {note && <div style={hint}>{note}</div>}
    </>
  );

  return (
    <div style={{ maxWidth: 860 }}>
      <div style={{ fontFamily: BG, fontWeight: 700, fontSize: 18, color: 'var(--ink)' }}>Client emails</div>
      <div style={{ fontSize: 12.5, color: 'var(--c-5c6b65)', marginTop: 4, lineHeight: 1.6 }}>
        The <b>welcome email</b> a client gets after Initial Questions: it thanks them, sums up what they told us, asks for documents and
        gives them a private upload link. It’s sent from a lead → <b>Client</b> tab → <i>Welcome email &amp; upload link</i>.
        Write <code>{'{project}'}</code> for the project name and <code>{'{days}'}</code> for how long the link works.
        The first-meeting agenda is under <b>CRM stages</b>.
        {!canEdit && <b> Only an administrator or a principal changes these.</b>}
      </div>

      {error && <div style={{ padding: '11px 14px', borderRadius: 10, background: '#F7E4DB', border: '1px solid rgba(142,46,10,0.18)', margin: '14px 0', fontSize: 12.5, fontWeight: 600, color: '#8E2E0A' }}>{error}</div>}

      {field('subject', 'Subject', 1)}
      {field('intro', 'Opening line', 2, 'After “Thank you for taking the time to walk us through your project.” A personal note written when sending replaces it.')}
      {field('documentsHeading', 'Heading above the documents they have', 1, 'The documents the client told us they have (ticked on the lead).')}
      {field('haveIntro', 'Line under that heading', 2, 'Leave empty to leave it out.')}
      {field('othersHeading', 'Heading above the other documents', 1, 'Every other document in the list below, in case they have it.')}
      {field('othersIntro', 'Line under that heading', 2, 'Leave empty to leave it out.')}
      {field('noneYet', 'Line when they have none yet', 2, 'Used instead when the client said they have none of the documents.')}

      <div style={label}>What each document is</div>
      <div style={{ ...hint, marginTop: 0, marginBottom: 8 }}>Shown next to each document the client is asked for. These documents can also be picked when sending, even if they weren’t ticked on the lead.</div>
      <div style={{ background: 'var(--surface)', border: '1px solid rgba(var(--rgb-shade), 0.08)', borderRadius: 'var(--r-12)', padding: 6 }}>
        {rows.map((r, i) => (
          <div key={i} style={{ display: 'flex', gap: 8, padding: '6px', borderTop: i ? '1px solid rgba(var(--rgb-shade), 0.05)' : 'none', flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <input aria-label={`Document ${i + 1}`} disabled={!canEdit} value={r.name} maxLength={80} onChange={(e) => setRow(i, { name: e.target.value })} style={{ ...input, width: 210, flex: '0 0 auto', fontWeight: 600 }} />
            <textarea aria-label={`What ${r.name || 'this document'} is`} disabled={!canEdit} value={r.text} rows={2} maxLength={400} onChange={(e) => setRow(i, { text: e.target.value })} style={{ ...input, flex: '1 1 300px', width: 'auto', resize: 'vertical' }} placeholder="One or two plain sentences (optional)" />
            {canEdit && <button type="button" aria-label={`Remove ${r.name}`} onClick={() => setRows(rows.filter((_, j) => j !== i))} style={{ border: 0, background: 'transparent', color: 'var(--muted)', cursor: 'pointer', fontSize: 16, padding: '6px 4px' }}>×</button>}
          </div>
        ))}
        {canEdit && <button type="button" onClick={() => setRows([...rows, { name: '', text: '' }])} style={{ margin: 6, padding: '6px 12px', borderRadius: 999, fontSize: 12, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', border: '1px dashed rgba(var(--rgb-shade), 0.2)', background: 'transparent', color: 'var(--forest)' }}>+ Add a document</button>}
      </div>

      {field('moreDocuments', '“Anything else” line', 2, 'Below the list — leave empty to leave it out.')}
      {field('closing', 'Closing', 3)}
      {field('privacy', 'Privacy note', 3, 'Small print at the bottom: how their information is used. Leave empty to leave it out.')}

      {canEdit && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 18 }}>
          <button type="button" onClick={save} disabled={saving} style={{ padding: '10px 20px', borderRadius: 999, border: 0, fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: saving ? 'default' : 'pointer', background: saving ? 'var(--c-9ab0a4)' : 'var(--forest)', color: 'white' }}>
            {saving ? 'Saving…' : 'Save client email'}
          </button>
          <button type="button" onClick={reset} style={{ padding: '10px 16px', borderRadius: 999, fontSize: 12.5, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', border: '1px solid rgba(var(--rgb-shade), 0.12)', background: 'transparent', color: 'var(--forest)' }}>
            Standard wording
          </button>
        </div>
      )}
    </div>
  );
}
