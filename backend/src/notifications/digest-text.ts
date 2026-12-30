import { NOTIFY_EVENTS } from './matrix';

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

/**
 * Dec 18 (Astrid): the digest text said only "74 updates". Now it says what
 * they are -- a line per kind with its first couple of items -- and links to
 * the full list. Kept short enough for a few text segments.
 */
export function digestText(cadence: 'daily' | 'weekly', list: { event: string; title: string }[], url: string, max = 600): string {
  const head = `Your ${cadence} digest — ${list.length} update${list.length === 1 ? '' : 's'}:`;
  const tail = `See all: ${url}`;
  const order = [...NOTIFY_EVENTS.map((e) => e.key), ...new Set(list.map((i) => i.event))];
  const keys = [...new Set(order)].filter((k) => list.some((i) => i.event === k));
  const lines: string[] = [];
  // Keep room for the "+N more kinds" line at the end.
  let room = max - head.length - tail.length - 2 - 32;
  for (const k of keys) {
    const items = list.filter((i) => i.event === k);
    const label = NOTIFY_EVENTS.find((e) => e.key === k)?.label || 'Other';
    const firsts = items.slice(0, 2).map((i) => cut(String(i.title || '').replace(/\s+/g, ' ').trim(), 48)).filter(Boolean);
    const more = items.length - firsts.length;
    const line = `• ${label} (${items.length})${firsts.length ? ': ' + firsts.join('; ') : ''}${more > 0 ? `; +${more} more` : ''}`;
    if (line.length + 1 > room) {
      const left = keys.length - lines.length;
      lines.push(`• +${left} more kind${left === 1 ? '' : 's'} of update`);
      break;
    }
    lines.push(line);
    room -= line.length + 1;
  }
  return [head, ...lines, tail].join('\n');
}
