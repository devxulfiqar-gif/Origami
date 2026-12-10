import { useEffect, useState, type CSSProperties } from 'react';
import { api, type WhoCanSeeRow } from '../api';

const pill = (on = false): CSSProperties => ({ padding: '4px 10px', borderRadius: 999, border: '1px solid rgba(var(--rgb-shade), 0.15)', background: on ? 'var(--ink)' : 'var(--surface)', color: on ? 'var(--surface)' : 'var(--ink)', font: 'inherit', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', lineHeight: 1.3, minHeight: 0, minWidth: 0, width: 'auto', height: 'auto' });

const SIDES: { key: string; label: string; match: (r: WhoCanSeeRow) => boolean }[] = [
  { key: 'outside', label: 'Third party', match: (r) => r.tier === 'consultant' },
  { key: 'client', label: 'Clients', match: (r) => r.tier === 'client' },
  { key: 'internal', label: 'Our team', match: (r) => r.tier === 'internal' },
];

/**
 * Dec 10 (HOM Café, External Superintendent): who can open this file, and
 * for anyone who can't, the one thing in the way -- not on the project, a
 * restricted folder, or the file isn't ticked for their side.
 */
export function WhoCanSee({ fileId }: { fileId: string }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<WhoCanSeeRow[] | null>(null);
  const [err, setErr] = useState('');
  const [side, setSide] = useState('outside');
  const [q, setQ] = useState('');
  useEffect(() => { setOpen(false); setRows(null); setErr(''); }, [fileId]);
  useEffect(() => {
    if (!open || rows) return;
    api.fileRoom.whoCanSee(fileId).then(setRows).catch((e) => setErr(e?.message || 'Couldn’t check.'));
  }, [open, rows, fileId]);
  if (!open) return <button type="button" onClick={() => setOpen(true)} style={{ ...pill(), marginTop: 8 }}>Who can see this?</button>;
  const qn = q.trim().toLowerCase();
  const pick = SIDES.find((s) => s.key === side)!;
  const list = (rows || []).filter((r) => pick.match(r) && (!qn || `${r.name} ${r.email}`.toLowerCase().includes(qn)));
  const yes = list.filter((r) => r.ok), no = list.filter((r) => !r.ok);
  return (
    <div style={{ marginTop: 10, border: '1px solid rgba(var(--rgb-shade), 0.08)', borderRadius: 10, padding: 10 }}>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        <b style={{ fontSize: 12, flex: 1 }}>Who can see this?</b>
        <button type="button" onClick={() => setOpen(false)} aria-label="Close" style={pill()}>×</button>
      </div>
      <div role="tablist" style={{ display: 'flex', flexWrap: 'wrap', gap: 4, margin: '6px 0' }}>
        {SIDES.map((s) => (
          <button key={s.key} type="button" role="tab" aria-selected={side === s.key} style={pill(side === s.key)} onClick={() => setSide(s.key)}>
            {s.label}{rows ? ` (${rows.filter(s.match).length})` : ''}
          </button>
        ))}
      </div>
      <input placeholder="Find a person…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a person" style={{ width: '100%', boxSizing: 'border-box', marginBottom: 6, padding: '5px 8px', borderRadius: 8, border: '1px solid rgba(var(--rgb-shade), 0.15)', font: 'inherit', fontSize: 12 }} />
      {err && <div style={{ color: 'var(--danger, #b42318)', fontSize: 12 }}>{err}</div>}
      {!rows && !err && <div style={{ fontSize: 12, color: 'var(--muted)' }}>Checking…</div>}
      {rows && !list.length && <div style={{ fontSize: 12, color: 'var(--muted)' }}>Nobody here.</div>}
      {no.map((r) => (
        <div key={r.id} style={{ fontSize: 12, padding: '4px 0', borderTop: '1px solid rgba(var(--rgb-shade), 0.05)' }}>
          <span aria-label="Can’t see" style={{ color: 'var(--danger, #b42318)' }}>✕</span> <b>{r.name}</b> <span style={{ color: 'var(--muted)' }}>{r.email}</span>
          <div style={{ color: 'var(--muted)', marginLeft: 16 }}>{r.reason}</div>
        </div>
      ))}
      {yes.map((r) => (
        <div key={r.id} style={{ fontSize: 12, padding: '4px 0', borderTop: '1px solid rgba(var(--rgb-shade), 0.05)' }}>
          <span aria-label="Can see" style={{ color: 'var(--success, #067647)' }}>✓</span> <b>{r.name}</b> <span style={{ color: 'var(--muted)' }}>{r.email}</span>
        </div>
      ))}
    </div>
  );
}
