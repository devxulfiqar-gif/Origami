import type { UploadProgress } from '../api';

const mb = (n: number) => (n >= 1024 * 1024 * 1024 ? `${(n / 1024 / 1024 / 1024).toFixed(2)} GB` : `${Math.max(0.1, n / 1024 / 1024).toFixed(1)} MB`);

/** Dec 4 sync: a progress bar while files go up (big drawings take minutes). */
export function UploadProgressBar({ p }: { p: UploadProgress }) {
  const pct = Math.min(100, Math.round((p.sent / Math.max(1, p.total)) * 100));
  return (
    <div role="status" aria-live="polite" aria-label="Upload progress"
      style={{ position: 'fixed', left: '50%', bottom: 22, transform: 'translateX(-50%)', zIndex: 1400, width: 'min(520px, calc(100vw - 32px))', background: 'var(--surface)', borderRadius: 14, boxShadow: '0 14px 40px rgba(0,0,0,.22)', padding: '12px 16px', display: 'grid', gap: 7 }}>
      <div style={{ display: 'flex', gap: 10, fontSize: 12.5, color: 'var(--ink)', alignItems: 'baseline' }}>
        <b style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Uploading {p.file}</b>
        <span style={{ fontWeight: 700 }}>{pct}%</span>
      </div>
      <div style={{ height: 8, borderRadius: 999, background: 'var(--c-efede8)', overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: 'var(--forest)', transition: 'width .25s ease' }} />
      </div>
      <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
        {mb(p.sent)} of {mb(p.total)}{p.count > 1 ? ` · ${p.done} of ${p.count} files done` : ''} — keep this page open until it finishes.
      </div>
    </div>
  );
}
