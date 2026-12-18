import { useEffect, useState } from 'react';
import { api } from '../api';
import { useApp } from '../AppContext';

type Style = { key: string; name: string; hint: string };

/**
 * Dec 10: how contracts look on paper. Pick a style, see the General
 * Renovation contract in it with sample details, and use it for every
 * contract PDF from then on.
 */
export function ContractStylePicker({ cardStyle }: { cardStyle: React.CSSProperties }) {
  const { toast } = useApp();
  const [styles, setStyles] = useState<Style[]>([]);
  const [saved, setSaved] = useState('');
  const [shown, setShown] = useState('');
  const [html, setHtml] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.contracts.style()
      .then((r) => { setStyles(r.styles); setSaved(r.style); setShown(r.style); })
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!shown) return;
    let live = true;
    setHtml('');
    api.contracts.stylePreview(shown)
      .then((r) => { if (live) setHtml(r.html); })
      .catch((e: Error) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [shown]);

  const use = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await api.contracts.setStyle(shown);
      setSaved(r.style);
      toast('Contract style saved');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={cardStyle}>
      <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--muted)', marginBottom: 6 }}>Contract style</div>
      <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 12, lineHeight: 1.5 }}>
        The type and layout of every contract PDF, under the letterhead above. Pick one to preview it on the General Renovation contract with sample details.
      </div>
      {error && <div role="alert" style={{ fontSize: 12.5, fontWeight: 600, color: '#8E2E0A', marginBottom: 10 }}>{error}</div>}
      <div role="radiogroup" aria-label="Contract style" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        {styles.map((s) => (
          <button key={s.key} type="button" role="radio" aria-checked={shown === s.key} onClick={() => setShown(s.key)}
                  style={{ minHeight: 44, padding: '8px 14px', borderRadius: 10, cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit',
                    border: shown === s.key ? '2px solid var(--forest)' : '1px solid rgba(var(--rgb-shade), 0.14)', background: shown === s.key ? 'var(--mist)' : 'var(--surface)', color: 'var(--ink)' }}>
            <div style={{ fontSize: 13, fontWeight: 700 }}>{s.name}{saved === s.key ? ' · in use' : ''}</div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{s.hint}</div>
          </button>
        ))}
      </div>
      <div style={{ border: '1px solid rgba(var(--rgb-shade), 0.1)', borderRadius: 10, overflow: 'hidden', background: '#E7E9E8' }}>
        {html
          ? <iframe title="Contract preview" sandbox="" srcDoc={`<style>body{max-width:7in;margin:24px auto !important;padding:0.6in 0.75in;background:#fff;box-shadow:0 1px 6px rgba(0,0,0,.12)}</style>${html}`}
                    style={{ width: '100%', height: 640, border: 0, display: 'block', background: '#E7E9E8' }} />
          : <div style={{ height: 640, display: 'grid', placeItems: 'center', fontSize: 12.5, color: 'var(--muted)' }}>{shown ? 'Loading the preview…' : ''}</div>}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 12 }}>
        <button type="button" onClick={use} disabled={busy || !shown || shown === saved}
                style={{ minHeight: 40, padding: '9px 18px', borderRadius: 999, border: 0, fontSize: 13, fontWeight: 700, fontFamily: 'inherit',
                  cursor: busy || shown === saved ? 'default' : 'pointer', background: busy || shown === saved ? 'var(--c-9ab0a4)' : 'var(--forest)', color: 'white' }}>
          {busy ? 'Saving…' : shown === saved ? 'In use' : 'Use this style'}
        </button>
        <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>Contracts already sent keep their wording; their PDF uses the style in use.</span>
      </div>
    </div>
  );
}
