import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { useApp } from '../AppContext';
import { CHANGE_DOT, NEW_DOT, isNewChange, markSeen, readSeen } from '../data/changeDots';

type Row = [label: string, value: string, field?: string];
type Version = { id: number; at: string; by?: string; changes: Record<string, { from: unknown; to: unknown }> };

/** A stored value as one readable line. */
const show = (v: unknown): string => {
  if (v === null || v === undefined || v === '') return '—';
  if (Array.isArray(v)) return v.map(show).join(', ') || '—';
  if (typeof v === 'object') return Object.values(v as Record<string, unknown>).filter((x) => x !== '' && x != null && typeof x !== 'object').join(', ') || '—';
  return String(v);
};
const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const filled = (v: unknown) => !(v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length));

// Taken once each time a lead is opened, so the panel re-rendering or remounting doesn't turn red to orange mid-look.
let opened: { leadId: string; seen: Record<string, string> } | null = null;
function seenWhenOpened(leadId: string) {
  if (opened?.leadId !== leadId) opened = { leadId, seen: readSeen('lead.' + leadId) };
  return opened.seen;
}

/**
 * Full Details (Oct 26 review notes): everything collected on the lead, latest
 * values only, a tab per section. A value that was changed after it was first
 * filled in is shown in orange (hover for what it was), and each section ends
 * with its earlier versions -- who changed what, when.
 * Nov 28 deck (slide 18): laid out like the form it was collected on, read-only,
 * with an Edit button per section.
 */
export function LeadFullDetails({ leadId, stamp, sections, onEdit }: { leadId: string; stamp?: string; sections: { key: string; title: string; rows: Row[] }[]; onEdit?: (sectionKey: string) => void }) {
  const [tab, setTab] = useState(sections[0]?.key || '');
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [showAll, setShowAll] = useState(false);
  const { authUser } = useApp();
  // What you had seen when the lead opened -- red stays while you're looking, and is orange next time.
  const seen = seenWhenOpened(leadId);
  useEffect(() => {
    let live = true;
    api.leads.history(leadId).then((v) => { if (live) setVersions(Array.isArray(v) ? v : []); }).catch(() => { if (live) setVersions([]); });
    return () => { live = false; };
  }, [leadId, stamp]);
  const current = sections.find((s) => s.key === tab) || sections[0];
  useEffect(() => { setShowAll(false); }, [tab]);
  useEffect(() => { if (current?.key && versions) markSeen('lead.' + leadId, current.key); }, [leadId, current?.key, versions]);

  // The latest real change (not the first time it was filled in) for each field.
  const lastChange = useMemo(() => {
    const m = new Map<string, { at: string; by?: string; from: unknown }>();
    for (const v of versions || []) for (const [k, c] of Object.entries(v.changes || {})) if (!m.has(k) && filled(c.from)) m.set(k, { at: v.at, by: v.by, from: c.from });
    return m;
  }, [versions]);
  if (!current) return null;
  const fields = new Set(current.rows.map((r) => r[2]).filter(Boolean) as string[]);
  const labelOf = (k: string) => current.rows.find((r) => r[2] === k)?.[0] || k;
  const history = (versions || []).map((v) => ({ ...v, changes: Object.entries(v.changes || {}).filter(([k]) => fields.has(k)) })).filter((v) => v.changes.length);
  const shown = showAll ? history : history.slice(0, 5);

  return (
    <div>
      <div role="tablist" aria-label="Sections" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
        {sections.map((s) => {
          const changed = s.rows.some((r) => r[2] && lastChange.has(r[2]));
          const fresh = s.rows.some((r) => r[2] && isNewChange(lastChange.get(r[2]), seen[s.key], authUser?.name));
          const on = s.key === current.key;
          return (
            <button key={s.key} type="button" role="tab" aria-selected={on} onClick={() => setTab(s.key)}
              style={{ padding: '5px 11px', borderRadius: 999, border: '1px solid ' + (on ? 'var(--forest)' : 'rgba(var(--rgb-shade), 0.12)'), background: on ? 'var(--forest)' : 'var(--surface)', color: on ? '#fff' : 'var(--body)', fontFamily: 'inherit', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              {s.title.replace(/^\d+\.\s*/, '')}
              {changed && <span className={fresh ? 'dot-new' : 'dot-changed'} title={fresh ? 'Changed since you last looked — take a look' : 'Something here was changed'} style={{ width: 7, height: 7, borderRadius: 999, background: fresh ? NEW_DOT : CHANGE_DOT, boxShadow: on ? '0 0 0 1.5px #fff' : undefined }} />}
            </button>
          );
        })}
      </div>

      {lastChange.size > 0 && (
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 11, color: 'var(--muted)', marginBottom: 8 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><span style={{ width: 7, height: 7, borderRadius: 999, background: CHANGE_DOT }} />Changed from the original</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><span style={{ width: 7, height: 7, borderRadius: 999, background: NEW_DOT }} />New change since you last looked</span>
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '4px 0 10px' }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)', flex: 1 }}>{current.title}</div>
        {onEdit && <button type="button" className="ak-btn" style={{ height: 30 }} onClick={() => onEdit(current.key)} aria-label={`Edit ${current.title.replace(/^\d+\.\s*/, '')}`}>✎ Edit</button>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '10px 14px' }}>
        {current.rows.map(([label, raw, field], i) => {
          // Dec 18: a value that isn't text (a number, a list, a missing note) used to take the whole view down.
          const value = typeof raw === 'string' ? raw : show(raw);
          const ch = field ? lastChange.get(field) : undefined;
          const fresh = isNewChange(ch, seen[current.key], authUser?.name);
          const long = value.length > 60 || value.includes('\n');
          return (
            <div key={label + i} className={fresh ? 'row-new' : undefined} title={ch ? `${fresh ? 'New change — ' : ''}Changed ${when(ch.at)}${ch.by ? ` by ${ch.by}` : ''} — was: ${show(ch.from)}` : undefined}
              style={{ gridColumn: long ? '1 / -1' : undefined, minWidth: 0 }}>
              <div style={{ fontSize: 11.5, color: ch ? '#8A4B0F' : 'var(--muted)', fontWeight: 600, marginBottom: 4 }}>{label}</div>
              <div style={{ fontSize: 13, color: ch ? '#5A300A' : 'var(--ink)', padding: '8px 12px', minHeight: 36, borderRadius: 10, background: fresh ? '#FBDCD8' : ch ? '#FBE3C6' : 'var(--panel)', border: fresh ? '1px solid #D9645A' : ch ? '1px solid #E8A55C' : '1px solid rgba(var(--rgb-shade), 0.1)', wordBreak: 'break-word', whiteSpace: 'pre-wrap' }}>{value}</div>
            </div>
          );
        })}
      </div>

      <div style={{ marginTop: 16 }}>
        <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)', marginBottom: 8 }}>Earlier versions of this section</div>
        {versions === null ? <div style={{ fontSize: 12, color: 'var(--c-9aa39d)' }}>Loading…</div>
          : !history.length ? <div style={{ fontSize: 12, color: 'var(--c-9aa39d)', fontStyle: 'italic' }}>No changes since it was filled in.</div>
            : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {shown.map((v) => (
                  <div key={v.id} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid rgba(var(--rgb-shade), 0.08)' }}>
                    <div style={{ fontSize: 10.5, color: 'var(--muted)', marginBottom: 4 }}>{when(v.at)}{v.by ? ` · ${v.by}` : ''}</div>
                    {v.changes.map(([k, c]) => (
                      <div key={k} style={{ fontSize: 12, color: 'var(--body)', lineHeight: 1.5 }}>
                        <strong style={{ fontWeight: 600 }}>{labelOf(k)}</strong>: <span style={{ textDecoration: 'line-through', color: 'var(--muted)' }}>{show(c.from)}</span> → {show(c.to)}
                      </div>
                    ))}
                  </div>
                ))}
                {history.length > 5 && <button type="button" onClick={() => setShowAll((x) => !x)} style={{ alignSelf: 'flex-start', border: 0, background: 'transparent', padding: 0, fontFamily: 'inherit', fontSize: 12, fontWeight: 700, color: 'var(--forest)', cursor: 'pointer' }}>{showAll ? 'Show fewer' : `Show all ${history.length}`}</button>}
              </div>
            )}
      </div>
    </div>
  );
}
