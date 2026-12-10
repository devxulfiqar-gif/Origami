import type { ReactNode } from 'react';
import { Logo, useBrand } from './Logo';

/**
 * The page frame for every link we send to someone without an account
 * (sign a proposal, estimate or contract, approve, bid, upload, prequalify,
 * text settings). Dec 10 UI review: each page drew its own header, some
 * none at all; now they all show the workspace logo, the same width rules
 * and a short footer saying whose private link it is.
 */
export function PublicFrame({ width = 820, children }: { width?: number; children: ReactNode }) {
  const brand = useBrand();
  const company = brand?.companyName || 'Origami Design + Build';
  return (
    <div style={{ minHeight: '100vh', background: 'var(--panel)', padding: 'clamp(16px, 4vw, 28px) 16px 32px', boxSizing: 'border-box', color: 'var(--ink)' }}>
      <div style={{ maxWidth: width, margin: '0 auto' }}>
        <header style={{ marginBottom: 18 }}><Logo markSize={22} /></header>
        <main>{children}</main>
        <footer style={{ marginTop: 24, fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
          A private link from {company}. Please don’t forward it.
        </footer>
      </div>
    </div>
  );
}

/**
 * What a public link shows when it can't open: expired, withdrawn, already
 * used or mistyped. Says so plainly and what to do next, instead of a bare
 * red error line.
 */
export function LinkProblem({ message }: { message?: string }) {
  const brand = useBrand();
  const company = brand?.companyName || 'Origami Design + Build';
  return (
    <div role="alert" style={{ background: 'var(--surface)', borderRadius: 16, padding: '22px 20px', boxShadow: '0 10px 40px rgba(var(--rgb-ink), 0.06)' }}>
      <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 700, margin: '0 0 6px' }}>This link isn’t working</h1>
      {message && <p style={{ fontSize: 14, color: 'var(--body)', lineHeight: 1.6, margin: '0 0 8px' }}>{message}</p>}
      <p style={{ fontSize: 14, color: 'var(--muted)', lineHeight: 1.6, margin: 0 }}>
        Links can expire or be replaced by a newer one. Reply to the email or text it came in, and your {company} contact will send a fresh link.
      </p>
    </div>
  );
}
