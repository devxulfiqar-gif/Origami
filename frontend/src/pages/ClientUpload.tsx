import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, CHUNKED_FROM_BYTES } from '../api';
import { Skeleton } from '../components/Skeleton';
import { PublicFrame, LinkProblem } from '../components/PublicFrame';

interface View {
  company: string; accent?: string; project: string; firstName: string; items: string[]; expiresAt: string;
  uploaded: { name: string; item: string; at?: string; link?: boolean }[];
}

/**
 * The client's private upload page (F11) -- opened from the welcome email, no
 * account. One row per document we asked for, each with its own "Upload";
 * anything else goes under "Something else". Works from a phone.
 */
const FIELD: React.CSSProperties = { width: '100%', boxSizing: 'border-box' as const, padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(var(--rgb-shade), 0.16)', fontSize: 14.5, fontFamily: 'inherit', background: 'var(--surface)', color: 'var(--ink)' };

export function ClientUpload() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [v, setV] = useState<View | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState('');
  const [progress, setProgress] = useState('');
  const pickFor = useRef<string>('');
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [link, setLink] = useState({ url: '', note: '', item: '' });

  useEffect(() => { api.clientUpload.view(token).then((r) => setV(r as View)).catch((e: Error) => setError(e.message)); }, [token]);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = Array.from(files); // the input is cleared right after, so take the files now
    const item = pickFor.current;
    setBusy(item || '__other'); setDone(''); setError('');
    try {
      // Dec 3 (plan sets): small files together, big ones in pieces with a progress line.
      const small = list.filter((f) => f.size <= CHUNKED_FROM_BYTES);
      if (small.length) setV(await api.clientUpload.upload(token, small, item) as View);
      for (const f of list.filter((x) => x.size > CHUNKED_FROM_BYTES)) {
        const mb = (n: number) => Math.round(n / 1048576);
        setProgress(`${f.name}: 0 of ${mb(f.size)} MB`);
        const view = await api.clientUpload.uploadBig(token, f, item, (sent) => setProgress(`${f.name}: ${mb(sent)} of ${mb(f.size)} MB — keep this page open`));
        if (view) setV(view as View);
      }
      setDone(`${list.length === 1 ? list[0].name : `${list.length} files`} received — thank you.`);
    } catch (e: any) { setError(e.message || 'That didn’t upload — please try again.'); }
    finally { setBusy(null); setProgress(''); }
  };
  // Nov 28 deck: a link to a cloud folder or a website, with a note on what it is.
  const sendLink = async () => {
    if (!link.url.trim()) return;
    setBusy('__link'); setDone(''); setError('');
    try {
      setV(await api.clientUpload.link(token, { url: link.url.trim(), note: link.note.trim(), item: link.item }) as View);
      setLink({ url: '', note: '', item: '' });
      setDone('Link received — thank you.');
    } catch (e: any) { setError(e.message || 'That link didn’t send — please try again.'); }
    finally { setBusy(null); }
  };
  const choose = (item: string) => { pickFor.current = item; fileRef.current?.click(); };

  const accent = /^#[0-9a-f]{6}$/i.test(v?.accent || '') ? v!.accent! : 'var(--forest)';
  const cardStyle: React.CSSProperties = { width: '100%', background: 'var(--surface)', borderRadius: 16, boxShadow: '0 10px 40px rgba(var(--rgb-ink), 0.08)', padding: '24px 22px', boxSizing: 'border-box' };

  if (!v) return <PublicFrame width={560}>{error ? <LinkProblem message={error} /> : <div style={cardStyle}><Skeleton label="Loading…" /></div>}</PublicFrame>;
  const forItem = (item: string) => v.uploaded.filter((u) => u.item === item);
  const others = v.uploaded.filter((u) => !u.item || !v.items.includes(u.item));
  const row = (item: string, label: string, list: View['uploaded']) => (
    <div key={item || '__other'} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14.5, fontWeight: 600 }}>{label}</div>
        {list.length > 0 && <div style={{ fontSize: 12.5, color: 'var(--success)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis' }}>✓ {list.map((u) => (u.link ? '🔗 ' : '') + u.name).join(', ')}</div>}
      </div>
      <button type="button" disabled={!!busy} onClick={() => choose(item)} style={{ padding: '10px 16px', borderRadius: 999, border: 'none', background: list.length ? 'var(--surface)' : accent, color: list.length ? accent : 'white', outline: list.length ? `1px solid ${accent}` : 'none', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>
        {busy === (item || '__other') ? 'Uploading…' : list.length ? 'Add more' : 'Upload'}
      </button>
    </div>
  );

  return (
    <PublicFrame width={560}>
      <div style={cardStyle}>
        <div style={{ fontSize: 22, fontWeight: 700, margin: '0 0 4px', lineHeight: 1.25 }}>{v.firstName ? `Hi ${v.firstName} — ` : ''}documents for {v.project}</div>
        <div style={{ fontSize: 14, color: 'var(--c-5c6b65)', lineHeight: 1.6, marginBottom: 12 }}>
          Upload whatever you have — PDFs, photos from your phone, scans, full plan sets (up to 2 GB a file). Only our team can see them.
        </div>
        <input ref={fileRef} type="file" multiple style={{ display: 'none' }} onChange={(e) => { void upload(e.target.files); e.target.value = ''; }} />
        {progress && <div role="status" style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--c-e7f0e8)', color: 'var(--forest)', fontSize: 13.5, fontWeight: 600, marginBottom: 8 }}>Uploading {progress}</div>}
        {done && <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--c-e4efe5)', color: 'var(--c-145c33)', fontSize: 13.5, fontWeight: 600, marginBottom: 8 }}>{done}</div>}
        {error && <div style={{ padding: '10px 12px', borderRadius: 10, background: '#F7E4DB', color: '#8E2E0A', fontSize: 13.5, fontWeight: 600, marginBottom: 8 }}>{error}</div>}
        {v.items.map((i) => row(i, i, forItem(i)))}
        {row('', v.items.length ? 'Something else' : 'Your documents', others)}
        <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid rgba(var(--rgb-shade), 0.08)' }}>
          <div style={{ fontSize: 14.5, fontWeight: 600, marginBottom: 2 }}>Or send a link</div>
          <div style={{ fontSize: 13, color: 'var(--c-5c6b65)', lineHeight: 1.5, marginBottom: 10 }}>A shared folder (Google Drive, Dropbox, OneDrive, iCloud), a website or a listing. Add a note so we know what it is.</div>
          <div style={{ display: 'grid', gap: 8 }}>
            <input aria-label="Link" type="url" inputMode="url" value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} placeholder="Paste the link" style={FIELD} />
            <textarea aria-label="Note" value={link.note} onChange={(e) => setLink({ ...link, note: e.target.value })} rows={2} placeholder="What is it? (e.g. our plans from 2019, the original builder’s files)" style={{ ...FIELD, resize: 'vertical' }} />
            {v.items.length > 0 && (
              <select aria-label="What it is for" value={link.item} onChange={(e) => setLink({ ...link, item: e.target.value })} style={FIELD}>
                <option value="">It’s for… (optional)</option>
                {v.items.map((i) => <option key={i} value={i}>{i}</option>)}
              </select>
            )}
            <button type="button" disabled={!!busy || !link.url.trim()} onClick={() => void sendLink()} style={{ justifySelf: 'start', padding: '10px 18px', borderRadius: 999, border: 'none', background: accent, color: 'white', fontSize: 14, fontWeight: 700, cursor: link.url.trim() ? 'pointer' : 'default', opacity: link.url.trim() ? 1 : 0.5, fontFamily: 'inherit' }}>
              {busy === '__link' ? 'Sending…' : 'Send link'}
            </button>
          </div>
        </div>
        <div style={{ fontSize: 12, color: 'var(--c-9aa39d)', marginTop: 14, lineHeight: 1.5 }}>
          This private link works until {new Date(v.expiresAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}. Questions? Just reply to our email.
        </div>
      </div>
    </PublicFrame>
  );
}
