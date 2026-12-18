import { useEffect, useMemo, useState } from 'react';
import { RfiDrawings } from './RfiDrawings';
import { createPortal } from 'react-dom';
import { api, attachmentUrl } from '../../api';
import type { Attachment } from '../../data/projectTasks';
import type { Rfi } from './Rfis';
import { Skeleton } from '../Skeleton';

const isImage = (a?: Attachment) => !!a && (/^image\//.test(a.mimeType || '') || /\.(jpe?g|png|gif|webp|heic)$/i.test(a.name || ''));
const day = (iso?: string | null) => (iso ? new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—');
const STATUS: Record<string, string> = { draft: 'Draft', open: 'Awaiting answer', answered: 'Answered', closed: 'Closed', void: 'Void' };
const ORDER: Record<string, number> = { open: 0, draft: 1, answered: 2, closed: 3 };

/** Everything on an RFI in the order it happened: created, each note with its photos, files and sketches, answers. */
export function rfiTimeline(r: Pick<Rfi, 'history' | 'notes' | 'attachments'>) {
  const byId = new Map((r.attachments || []).map((a) => [a.id, a]));
  const inNotes = new Set((r.notes || []).flatMap((n) => n.attachmentIds || []));
  const items: { at: string; by?: string; text?: string; files: Attachment[] }[] = [
    ...(r.notes || []).map((n) => ({ at: n.at, by: n.by, text: n.text, files: (n.attachmentIds || []).map((id) => byId.get(id)).filter(Boolean) as Attachment[] })),
    // Files added on their own (not with a note) still belong in the story, at the time they went up.
    ...(r.attachments || []).filter((a) => !inNotes.has(a.id)).map((a) => ({ at: (a as any).uploadedAt || '', by: (a as any).uploadedBy, files: [a] })),
    ...(r.history || []).map((h) => ({ at: h.at, by: h.by, text: h.action[0].toUpperCase() + h.action.slice(1) + (h.note ? ` — ${h.note}` : ''), files: [] as Attachment[] })),
  ];
  return items.filter((x) => x.text || x.files.length).sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

/**
 * The RFI report (Dec 4 sync, Edward): a contents page saying what is on
 * which page, then one RFI per page -- where it is, the question, the answer,
 * and its notes, photos and sketches in the order they were added. Click a
 * photo to see it large. Print or save it as a PDF from here. Private RFIs
 * are left out.
 */
export function RfiReport({ projectId, projectName, onClose }: { projectId: number; projectName?: string; onClose: () => void }) {
  const [rows, setRows] = useState<Rfi[] | null>(null);
  const [big, setBig] = useState<{ rfi: string; a: Attachment } | null>(null);
  useEffect(() => { api.rfis.list(projectId).then((r) => setRows((Array.isArray(r) ? r : []) as Rfi[])).catch(() => setRows([])); }, [projectId]);
  const list = useMemo(() => (rows || [])
    .filter((r) => r.status !== 'void' && (!r.privacy || r.privacy === 'public'))
    .sort((a, b) => (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9) || a.number.localeCompare(b.number)), [rows]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (big) setBig(null); else onClose(); } };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [big, onClose]);
  const name = projectName || list[0]?.projectName || 'Project';

  return createPortal(
    <div className="rfi-report-wrap" style={{ position: 'fixed', inset: 0, zIndex: 140, background: 'rgba(var(--rgb-shade), 0.55)', overflowY: 'auto' }}>
      <style>{`
        .rfi-page { background: #fff; color: #1B2A24; width: min(860px, 100%); margin: 0 auto 18px; padding: 36px 40px; box-sizing: border-box; border-radius: 6px; box-shadow: 0 8px 30px rgba(0,0,0,.18); font-family: Arial, sans-serif; }
        .rfi-page h1 { font-size: 22px; margin: 2px 0 6px; } .rfi-page h2 { font-size: 18px; margin: 0 0 4px; }
        .rfi-k { font-size: 10px; font-weight: 700; color: #5C6B65; text-transform: uppercase; letter-spacing: .08em; margin: 14px 0 4px; }
        .rfi-toc a { color: inherit; text-decoration: none; } .rfi-toc a:hover { text-decoration: underline; }
        .rfi-photo { width: 160px; height: 120px; object-fit: contain; background: #F4F6F5; border-radius: 6px; border: 1px solid #DDE3E0; cursor: zoom-in; }
        .rfi-draw { display: flex; gap: 8px; align-items: baseline; font-size: 12.5px; padding: 3px 0; } .rfi-draw a { color: #1F5F52; text-decoration: underline; }
        .rfi-drawings { display: grid; gap: 10px; margin: 6px 0; } .rfi-drawing-img { width: 100%; height: auto; border: 1px solid #DDE3E0; border-radius: 4px; break-inside: avoid; }
        @media (max-width: 600px) { .rfi-page { padding: 20px 16px; border-radius: 0; } .rfi-photo { width: 120px; height: 90px; } }
        @media print {
          .rfi-noprint { display: none !important; }
          /* Dec 10: the app behind is taken out of the layout (hidden, it still made blank pages). */
          body > *:not(.rfi-report-wrap) { display: none !important; }
          .rfi-report-wrap { position: static; inset: auto; background: none; overflow: visible; }
          .rfi-page:last-of-type { page-break-after: auto; break-after: auto; }
          .rfi-bar, .rfi-big { display: none !important; }
          .rfi-page { box-shadow: none; margin: 0; width: 100%; page-break-after: always; break-after: page; }
        }
      `}</style>
      <div className="rfi-bar" style={{ position: 'sticky', top: 0, zIndex: 2, display: 'flex', gap: 8, alignItems: 'center', padding: '10px 16px', background: 'var(--surface)', borderBottom: '1px solid rgba(var(--rgb-shade), .1)', marginBottom: 18 }}>
        <b style={{ flex: 1, fontSize: 14, color: 'var(--ink)' }}>RFI report — {name}</b>
        <button type="button" className="ak-btn" onClick={() => window.print()}>Print / save as PDF</button>
        <button type="button" className="ak-btn" onClick={onClose} aria-label="Close the report">Close</button>
      </div>

      {rows === null ? <div className="rfi-page"><Skeleton label="Loading RFIs…" /></div> : (
        <>
          <section className="rfi-page rfi-toc" aria-label="Contents">
            <div style={{ fontSize: 11, color: '#5C6B65' }}>As of {day(new Date().toISOString())}</div>
            <h1>RFI report — {name}</h1>
            <div style={{ fontSize: 12.5, color: '#5C6B65', marginBottom: 14 }}>{list.length} RFI{list.length === 1 ? '' : 's'} · one per page · click a photo to see it large</div>
            <div className="rfi-k">Contents</div>
            {!list.length && <div style={{ fontSize: 13, color: '#5C6B65' }}>No published RFIs on this project yet.</div>}
            <ol style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {list.map((r, i) => (
                <li key={r.id} style={{ display: 'flex', gap: 10, alignItems: 'baseline', padding: '6px 0', borderBottom: '1px dotted #CBD3CF', fontSize: 13 }}>
                  <a href={`#rfi-${r.id}`} style={{ flex: 1, minWidth: 0 }}><b>{r.number}</b> · {r.shortLabel || r.subject}</a>
                  <span style={{ color: '#5C6B65', fontSize: 11.5, whiteSpace: 'nowrap' }}>{STATUS[r.status] || r.status}</span>
                  <span style={{ whiteSpace: 'nowrap', fontWeight: 700 }}>p. {i + 2}</span>
                </li>
              ))}
            </ol>
          </section>

          {list.map((r, i) => {
            const where = [...(r.drawings || []).map((d) => `${d.name}${d.page ? ` · p.${d.page}` : ''}`), r.drawingRef, r.specSection && `Spec ${r.specSection}`].filter(Boolean).join(' · ');
            const steps = rfiTimeline(r);
            return (
              <section key={r.id} id={`rfi-${r.id}`} className="rfi-page" aria-label={r.number}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#5C6B65' }}><span>{name}</span><span>Page {i + 2}</span></div>
                <h2>{r.number} · {r.subject}</h2>
                <div style={{ fontSize: 12.5, color: '#43514D' }}>
                  {STATUS[r.status] || r.status}{r.to?.name ? ` · to ${r.to.name}${r.to.company ? `, ${r.to.company}` : ''}` : ''} · sent {day(r.dateSent)} · due {day(r.dateDue)}{r.ballInCourt ? ` · ball in court: ${r.ballInCourt}` : ''}
                </div>
                <div className="rfi-k">Location</div>
                <div style={{ fontSize: 13 }}>{where || '—'}</div>
                {/* Dec 10: the markups this RFI came from -- each opens at its spot; the RFI PDF has them drawn in and cropped. */}
                {(r.drawings || []).some((d) => d.fileId) && (
                  <>
                    <div className="rfi-k">On the drawings</div>
                    {(r.drawings || []).filter((d) => d.fileId).map((d, j) => (
                      <div key={j} className="rfi-draw">
                        <b>{j + 1}.</b>
                        <a href={`/planroom?file=${encodeURIComponent(d.fileId)}${d.markupId ? `&markup=${encodeURIComponent(d.markupId)}` : ''}`} target="_blank" rel="noopener noreferrer">{d.name}{d.page ? ` · p. ${d.page}` : ''}</a>
                      </div>
                    ))}
                    <RfiDrawings rfiId={r.id} number={r.number} />
                    <div className="rfi-draw rfi-noprint"><a href={api.rfis.pdfUrl(r.id)} target="_blank" rel="noopener noreferrer">Open {r.number} as a PDF</a></div>
                  </>
                )}
                <div className="rfi-k">Question</div>
                <div style={{ fontSize: 13, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{r.question || '—'}</div>
                {r.suggestion && <><div className="rfi-k">Suggested answer</div><div style={{ fontSize: 13, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{r.suggestion}</div></>}
                {r.answer && <><div className="rfi-k">Answer{r.answeredBy ? ` — ${r.answeredBy}` : ''}{r.dateAnswered ? `, ${day(r.dateAnswered)}` : ''}</div><div style={{ fontSize: 13, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{r.answer}</div></>}
                <div className="rfi-k">Notes, photos and sketches — in the order they were added</div>
                {!steps.length && <div style={{ fontSize: 12.5, color: '#5C6B65' }}>Nothing added yet.</div>}
                {steps.map((s, j) => (
                  <div key={j} style={{ padding: '7px 0', borderTop: j ? '1px solid #EEF1EF' : 'none' }}>
                    <div style={{ fontSize: 11, color: '#5C6B65' }}>{s.at ? day(s.at) : ''}{s.by ? ` · ${s.by}` : ''}</div>
                    {s.text && <div style={{ fontSize: 12.5, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{s.text}</div>}
                    {s.files.length > 0 && (
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
                        {s.files.map((a) => isImage(a)
                          ? <img key={a.id} className="rfi-photo" src={attachmentUrl('rfis', r.id, a.id, true)} alt={a.name} title={`${a.name} — click to see it large`} onClick={() => setBig({ rfi: r.id, a })} />
                          : <a key={a.id} href={attachmentUrl('rfis', r.id, a.id)} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12.5 }}>📎 {a.name}</a>)}
                      </div>
                    )}
                  </div>
                ))}
              </section>
            );
          })}
        </>
      )}

      {big && (
        <div className="rfi-big" role="dialog" aria-label={big.a.name} onClick={() => setBig(null)} style={{ position: 'fixed', inset: 0, zIndex: 3, background: 'rgba(0,0,0,.85)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 16, cursor: 'zoom-out' }}>
          <img src={attachmentUrl('rfis', big.rfi, big.a.id, /\.heic$/i.test(big.a.name || '') || /heic/i.test(big.a.mimeType || ''))} alt={big.a.name} style={{ maxWidth: '100%', maxHeight: 'calc(100% - 40px)', objectFit: 'contain', borderRadius: 4 }} />
          <div style={{ color: '#fff', fontSize: 12.5, marginTop: 10 }}>{big.a.name} — click anywhere to close</div>
        </div>
      )}
    </div>,
    document.body,
  );
}
