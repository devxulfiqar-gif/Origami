/**
 * Dec 10: after a deploy, a browser still running the old app asks for page
 * files that no longer exist (or asks while the server is restarting). The
 * browser then remembers the failed load, so only a full reload fixes it.
 */
const CHUNK_RE = /dynamically imported module|Importing a module script failed|error loading dynamically imported|Unable to preload CSS|ChunkLoadError/i;

export function isChunkError(err: unknown): boolean {
  const msg = err && typeof err === 'object' && 'message' in err ? String((err as { message: unknown }).message) : String(err ?? '');
  return CHUNK_RE.test(msg);
}

const KEY = 'origami:chunk-reload';
const GAP_MS = 60_000;

/** Reloads the page once a minute at most; returns false when it did not (so the error shows instead of a loop). */
export function reloadOnce(now = Date.now()): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (now - last < GAP_MS) return false;
    sessionStorage.setItem(KEY, String(now));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}
