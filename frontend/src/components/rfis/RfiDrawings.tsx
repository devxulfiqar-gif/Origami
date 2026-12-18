import { useEffect, useRef, useState } from 'react';

let pdfjsOnce: Promise<any> | null = null;
const loadPdfjs = () => (pdfjsOnce ??= Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]).then(([lib, worker]) => {
  lib.GlobalWorkerOptions.workerSrc = worker.default;
  return lib;
}));

/**
 * Dec 10 email (loose end): the RFI's drawings in the report on screen -- each
 * markup's sheet cropped around it, numbered, with its note (the same pages the
 * RFI PDF has). Loaded only when the RFI scrolls into view; drawn as images so
 * they print with the report.
 */
export function RfiDrawings({ rfiId, number }: { rfiId: string; number: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const [pages, setPages] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver === 'undefined') { setSeen(true); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: '400px' });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);

  useEffect(() => {
    if (!seen) return;
    let live = true;
    (async () => {
      try {
        const res = await fetch(`/api/rfis/${encodeURIComponent(rfiId)}/drawings.pdf`, { credentials: 'same-origin' });
        if (!res.ok) throw new Error(String(res.status));
        const bytes = new Uint8Array(await res.arrayBuffer());
        const lib = await loadPdfjs();
        const doc = await lib.getDocument({ data: bytes }).promise;
        const out: string[] = [];
        for (let i = 1; i <= Math.min(doc.numPages, 40); i++) {
          const page = await doc.getPage(i);
          const base = page.getViewport({ scale: 1 });
          const vp = page.getViewport({ scale: Math.min(2.5, 1400 / base.width) });
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
          await page.render({ canvasContext: canvas.getContext('2d')!, viewport: vp }).promise;
          out.push(canvas.toDataURL('image/jpeg', 0.85));
          if (!live) return;
        }
        if (live) setPages(out);
      } catch {
        if (live) setFailed(true);
      }
    })();
    return () => { live = false; };
  }, [seen, rfiId]);

  return (
    <div ref={box} className="rfi-drawings">
      {!seen || (!pages && !failed) ? <div className="rfi-draw" style={{ color: 'var(--muted)' }}>Preparing the marked-up drawings…</div>
        : failed ? <div className="rfi-draw" style={{ color: 'var(--muted)' }}>The drawings couldn’t be shown here — open {number} as a PDF instead.</div>
        : pages!.length === 0 ? null
        : pages!.map((src, i) => <img key={i} src={src} alt={`${number} — drawing ${i + 1}`} className="rfi-drawing-img" />)}
    </div>
  );
}
