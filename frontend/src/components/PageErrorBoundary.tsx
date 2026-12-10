import { Component, type CSSProperties, type ReactNode } from 'react';
import { isChunkError } from './chunkError';

const BTN: CSSProperties = { minHeight: 44, padding: '0 20px', borderRadius: 999, border: '1px solid rgba(var(--rgb-shade), 0.2)', background: 'var(--surface)', color: 'var(--ink)', font: 'inherit', fontSize: 14, fontWeight: 600, cursor: 'pointer' };

/**
 * Dec 10 (UI review): one page failing no longer blanks the whole app. The
 * menu and top bar stay; the page shows what happened with a way out.
 * Keyed by the page address in AppShell, so moving to another page clears it.
 */
export class PageErrorBoundary extends Component<{ children: ReactNode; onHome?: () => void }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) { return { error }; }

  componentDidCatch(error: Error) {
    // Kept in the console for support; nothing is sent anywhere.
    console.error('Page error', error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    // A page file that failed to load stays failed until the browser reloads.
    const stale = isChunkError(this.state.error);
    return (
      <div role="alert" style={{ maxWidth: 520, margin: '48px auto', padding: 24, background: 'var(--surface)', border: '1px solid rgba(var(--rgb-shade), 0.12)', borderRadius: 14, textAlign: 'center' }}>
        <div style={{ fontWeight: 700, fontSize: 18, color: 'var(--ink)', marginBottom: 6 }}>This page couldn’t be shown</div>
        <div style={{ fontSize: 14, color: 'var(--body)', lineHeight: 1.5, marginBottom: 18 }}>
          {stale
            ? 'Origami was just updated and this page needs a fresh load. Nothing you saved is lost.'
            : 'Something in it didn’t load as expected. Nothing you saved is lost. Try again, or go back and carry on elsewhere.'}
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button type="button" style={{ ...BTN, background: 'var(--ink)', borderColor: 'var(--ink)', color: 'var(--surface)' }} onClick={() => (stale ? window.location.reload() : this.setState({ error: null }))}>{stale ? 'Reload' : 'Try again'}</button>
          <button type="button" style={BTN} onClick={() => { this.setState({ error: null }); this.props.onHome?.(); }}>Go to the dashboard</button>
        </div>
        {!stale && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 16 }}>{String(this.state.error.message || '').slice(0, 160)}</div>}
      </div>
    );
  }
}
