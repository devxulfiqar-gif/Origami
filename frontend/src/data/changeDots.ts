/**
 * Change dots (Dec 4 sync, Edward): orange = changed from what was first
 * filled in; red = a change since you last looked ("take a look at this").
 * Once you've looked at that section it goes back to orange. Your own changes
 * never show red. What each person has seen is kept in their browser.
 */
export const CHANGE_DOT = '#E08A2E';
export const NEW_DOT = '#C62828';
/** Changes from before red dots existed count as seen. */
export const NEW_DOTS_FROM = '2026-12-04T12:00:00.000Z';

const key = (scope: string) => `origami.changesSeen.${scope}`;

export function readSeen(scope: string): Record<string, string> {
  try { const o = JSON.parse(localStorage.getItem(key(scope)) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; }
}

export function markSeen(scope: string, part: string, at = new Date().toISOString()) {
  try { localStorage.setItem(key(scope), JSON.stringify({ ...readSeen(scope), [part]: at })); } catch { /* private mode */ }
}

/** A change made after you last looked at this part, by someone else. */
export function isNewChange(ch: { at: string; by?: string } | undefined, seenAt: string | undefined, me?: string | null): boolean {
  if (!ch?.at) return false;
  if (me && ch.by && ch.by.trim().toLowerCase() === me.trim().toLowerCase()) return false;
  const since = seenAt && seenAt > NEW_DOTS_FROM ? seenAt : NEW_DOTS_FROM;
  return ch.at > since;
}
