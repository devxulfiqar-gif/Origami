import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const COLORS = ['#1F2937', '#E0321B', '#2563EB', '#15803D'];

/**
 * A quick sketch (Nov 28 deck): draw with a finger, pen or mouse, then add it to
 * a markup's trail as a picture. Kept simple on purpose -- pen, colour, undo, clear.
 */
export function SketchPad({ onSave, onClose }: { onSave: (file: File, caption: string) => void; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<{ color: string; pts: [number, number][] }[]>([]);
  const drawing = useRef(false);
  const [color, setColor] = useState(COLORS[0]);
  const [count, setCount] = useState(0);
  const [caption, setCaption] = useState('');

  const paint = () => {
    const c = canvas.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.lineWidth = 3;
    for (const s of strokes.current) {
      g.strokeStyle = s.color;
      g.beginPath();
      s.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      if (s.pts.length === 1) g.lineTo(s.pts[0][0] + 0.1, s.pts[0][1]);
      g.stroke();
    }
  };
  useEffect(paint, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const at = (e: React.PointerEvent): [number, number] => {
    const r = canvas.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * canvas.current!.width, ((e.clientY - r.top) / r.height) * canvas.current!.height];
  };
  const down = (e: React.PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); drawing.current = true; strokes.current.push({ color, pts: [at(e)] }); paint(); };
  const move = (e: React.PointerEvent) => { if (!drawing.current) return; strokes.current[strokes.current.length - 1].pts.push(at(e)); paint(); };
  const up = () => { if (drawing.current) { drawing.current = false; setCount(strokes.current.length); } };
  const undo = () => { strokes.current.pop(); setCount(strokes.current.length); paint(); };
  const clear = () => { strokes.current = []; setCount(0); paint(); };
  const save = () => {
    canvas.current?.toBlob((b) => {
      if (!b) return;
      const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
      onSave(new File([b], `Sketch ${stamp}.png`, { type: 'image/png' }), caption.trim());
    }, 'image/png');
  };

  return createPortal(
    <div className="mk-sketch-bg" role="dialog" aria-label="Sketch" onClick={onClose}>
      <div className="mk-sketch" onClick={(e) => e.stopPropagation()}>
        <div className="mk-sketch-bar">
          <b>Sketch</b>
          {COLORS.map((c) => <button key={c} type="button" className={'mk-swatch' + (c === color ? ' is-on' : '')} style={{ background: c }} aria-label={`Draw in ${c}`} onClick={() => setColor(c)} />)}
          <button type="button" className="mk-btn is-text" disabled={!count} onClick={undo}>Undo</button>
          <button type="button" className="mk-btn is-text" disabled={!count} onClick={clear}>Clear</button>
          <button type="button" className="mk-btn" aria-label="Close the sketch" onClick={onClose} style={{ marginLeft: 'auto' }}>✕</button>
        </div>
        <canvas ref={canvas} width={900} height={600} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ touchAction: 'none' }} />
        <div className="mk-sketch-bar">
          <input value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="A note with the sketch (optional)" aria-label="A note with the sketch" style={{ flex: 1 }} />
          <button type="button" className="mk-btn is-text is-dark" disabled={!count} onClick={save}>Add sketch</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
