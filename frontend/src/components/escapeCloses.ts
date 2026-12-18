/**
 * Dec 10: Esc closes the topmost drawer or dialog, everywhere.
 *
 * Most overlays are a full-screen backdrop (position: fixed; inset: 0) whose
 * click closes them. Rather than give each of them its own key handler, Esc
 * "clicks" the backdrop of the overlay on top, so every overlay closes the
 * way it already does, unsaved-change prompts included.
 *
 * Overlays that already handle Esc themselves win: when one of them closes
 * (or calls preventDefault), this does nothing. Mark an overlay with
 * data-no-esc to opt out.
 */
const isBackdrop = (el: Element, vw: number, vh: number) => {
  if (!(el instanceof HTMLElement) || el.closest('[data-no-esc]')) return false;
  const cs = getComputedStyle(el);
  if (cs.position !== 'fixed' || cs.pointerEvents === 'none' || cs.visibility === 'hidden') return false;
  const r = el.getBoundingClientRect();
  return r.left <= 1 && r.top <= 1 && r.right >= vw - 1 && r.bottom >= vh - 1 && el.children.length > 0;
};

/** The backdrop of the overlay drawn on top, if any. */
export function topBackdrop(): HTMLElement | null {
  const vw = window.innerWidth, vh = window.innerHeight;
  // Sample a few points: a drawer covers one side, a dialog the middle.
  for (const [x, y] of [[4, vh / 2], [vw - 4, vh / 2], [vw / 2, 4], [vw / 2, vh - 4]]) {
    const hit = document.elementsFromPoint(x, y).find((el) => isBackdrop(el, vw, vh));
    if (hit) return hit as HTMLElement;
  }
  return null;
}

export function installEscapeCloses(): () => void {
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
    const target = topBackdrop();
    if (!target) return;
    // Give the overlay's own Esc handling (if any) a moment to act first.
    window.setTimeout(() => {
      if (target.isConnected && topBackdrop() === target) target.click();
    }, 40);
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}
