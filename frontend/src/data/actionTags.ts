/**
 * Access tags on a special action (Oct 26 review notes), one or more. Anything
 * Financial comes in Internal too (it can be untagged later); Internal or
 * Financial items are never shown to client or consultant accounts. Mirrors
 * backend database/task.types.ts.
 */
export const ACTION_TAGS: [string, string][] = [
  ['internal', 'Internal'], ['client', 'Client'], ['external', 'External'], ['financial', 'Financial'],
  ['crm', 'CRM'], ['design', 'Design'], ['construction', 'Construction'],
];
export const tagLabel = (k: string) => ACTION_TAGS.find(([x]) => x === k)?.[1] || k;

/**
 * Toggle one tag. Nov 27 (Weekly Sync, "tick = who sees it"): Internal,
 * Client and External go together in any combination -- a task starts
 * Internal and Client / External are added as it's shared. Financial still
 * brings Internal with it.
 */
/**
 * Dec 4 notes (Edward): Internal is ticked on every task. One from before the
 * tags, with no audience at all, is our team's -- it reads (and saves) as Internal.
 */
export function withInternal(tags: string[] | null | undefined): string[] {
  const t = tags || [];
  return t.some((x) => x === 'internal' || x === 'client' || x === 'external') ? t : ['internal', ...t];
}

export function toggleTag(raw: string[], key: string): string[] {
  const tags = withInternal(raw);
  const on = tags.includes(key);
  const next = on ? tags.filter((t) => t !== key) : [...tags, key];
  if (!on && key === 'financial' && !next.includes('internal')) next.push('internal');
  return ACTION_TAGS.map(([k]) => k).filter((k) => next.includes(k));
}

/** Who sees it, in words (Nov 27): "Our team + client". */
export function audienceOf(tags: string[]): string {
  if (tags.includes('financial')) return 'Our team only (financial)';
  const parts = ['Our team', tags.includes('client') && 'client', tags.includes('external') && 'third parties'].filter(Boolean);
  return parts.length === 1 && tags.some((t) => t === 'internal') ? 'Our team only' : parts.join(' + ');
}
