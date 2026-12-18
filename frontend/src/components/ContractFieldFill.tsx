import { useState } from 'react';
import { Link } from 'react-router-dom';

/**
 * Dec 10: the fields a contract draft still needs, as a small form. Typing a
 * value fills it in everywhere in this contract; "where it comes from" opens
 * the record that fills it automatically (then "Fill fields again").
 */
type Source = { label: string; to: string };

/** Where each field is filled from, so fixing it there fills every future contract too. */
export function fieldSource(key: string, ids: { projectId?: number | null; leadId?: string | null }): Source | null {
  const project = ids.projectId ? { label: 'the project', to: `/projects?open=${ids.projectId}` } : null;
  const lead = ids.leadId ? { label: 'the client’s CRM card', to: `/pipeline?open=${encodeURIComponent(ids.leadId)}` } : null;
  if (key.startsWith('company.')) return { label: 'Settings → Branding', to: '/settings?tab=branding' };
  if (['contract.start', 'project.name', 'project.scope', 'project.type'].includes(key)) return project;
  if (key === 'project.address') return project || lead;
  if (['project.county', 'owner.phone', 'owner.email', 'owner.name'].includes(key)) return lead || project;
  return null;
}

/** Date-like fields get a date picker; the date goes into the contract written out ("May 1, 2027"). */
const isDate = (key: string) => /(^|\.)(start|completion|date)$/.test(key);
const longDate = (iso: string) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Puts each typed value into the contract wherever its {{field}} appears. */
export function fillFields(html: string, values: Record<string, string>): string {
  let out = html;
  for (const [key, raw] of Object.entries(values)) {
    const v = raw.trim();
    if (!v) continue;
    const text = isDate(key) && /^\d{4}-\d{2}-\d{2}$/.test(v) ? longDate(v) : v;
    out = out.replace(new RegExp(`\\{\\{\\s*${key.replace(/\./g, '\\.')}\\s*\\}\\}`, 'g'), esc(text));
  }
  return out;
}

export function ContractFieldFill({ fields, labels, projectId, leadId, busy, onFill, onRefill }: {
  fields: string[]; labels: Record<string, string>; projectId?: number | null; leadId?: string | null; busy?: boolean;
  onFill: (values: Record<string, string>) => void; onRefill: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const ready = fields.some((f) => (values[f] || '').trim());
  const input = { padding: '7px 10px', borderRadius: 8, border: '1px solid rgba(var(--rgb-shade), 0.18)', background: 'var(--surface)', color: 'var(--ink)', font: 'inherit', fontSize: 13, minHeight: 36, width: '100%' } as const;
  return (
    <div role="group" aria-label="Fill in the missing details" style={{ padding: '12px 14px', borderRadius: 10, background: '#FFF6E5', border: '1px solid #F1D29A', display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 13, color: '#7A4A0B' }}>Fill in before sending ({fields.length})</strong>
        <span style={{ fontSize: 12, color: '#7A4A0B' }}>Type it here for this contract, or fix it where it comes from and fill the fields again.</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 10 }}>
        {fields.map((f) => {
          const src = fieldSource(f, { projectId, leadId });
          const id = `cf-${f.replace(/\./g, '-')}`;
          return (
            <div key={f} style={{ display: 'grid', gap: 4 }}>
              <label htmlFor={id} style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink)' }}>{labels[f] || f}</label>
              <input id={id} type={isDate(f) ? 'date' : 'text'} value={values[f] || ''} onChange={(e) => setValues((v) => ({ ...v, [f]: e.target.value }))} style={input} />
              {src && <Link to={src.to} style={{ fontSize: 11.5, color: 'var(--forest)' }}>Comes from {src.label} ↗</Link>}
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" disabled={!ready || busy} onClick={() => { onFill(values); setValues({}); }}
          style={{ minHeight: 36, padding: '0 16px', borderRadius: 999, border: 0, background: ready ? 'var(--ink)' : 'rgba(var(--rgb-shade), 0.25)', color: 'var(--surface)', font: 'inherit', fontSize: 13, fontWeight: 700, cursor: ready && !busy ? 'pointer' : 'default' }}>Fill in</button>
        <button type="button" disabled={busy} onClick={onRefill}
          style={{ minHeight: 36, padding: '0 16px', borderRadius: 999, border: '1px solid rgba(var(--rgb-shade), 0.2)', background: 'var(--surface)', color: 'var(--ink)', font: 'inherit', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Fill fields again from the records</button>
      </div>
    </div>
  );
}
