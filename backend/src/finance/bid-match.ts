/**
 * Dec 10 (client email, item 6: "drywall → drywall subs"): which subs fit a
 * bid package. A sub matches by licence (its trades' CSI divisions cover a
 * scope's CSI code, Nov 19) or by trade name (a scope's title shares a word
 * with the sub's trades, prequal trades or its People entry's trade), so a
 * sub with no licence classifications set still comes up for its trade.
 */
const STOP = new Set(['work', 'works', 'general', 'install', 'installation', 'installed', 'system', 'systems', 'other', 'misc', 'miscellaneous', 'labor', 'labour', 'material', 'materials', 'scope', 'item', 'items', 'allowance', 'repair', 'repairs', 'new', 'existing', 'demo', 'contractor', 'subcontractor', 'services', 'service', 'supply', 'complete', 'phase', 'level', 'floor', 'area', 'room', 'rooms', 'interior', 'exterior']);

/** The meaningful words of a trade or scope name: lower case, 4+ letters, a plural "s" dropped. */
export function tradeWords(text: unknown): Set<string> {
  const out = new Set<string>();
  for (const raw of String(text ?? '').toLowerCase().split(/[^a-z]+/)) {
    if (raw.length < 4 || STOP.has(raw)) continue;
    const w = raw.length > 4 && raw.endsWith('s') && !raw.endsWith('ss') ? raw.slice(0, -1) : raw;
    if (!STOP.has(w)) out.add(w);
  }
  return out;
}

export interface ScopeRef { title?: string | null; csi?: string | null }
export interface SubTrades { divisions: Iterable<string>; names: unknown[] }

/** What a sub matches on: CSI divisions (licence) and trade words. Empty both = not a match. */
export function matchScopes(scopes: ScopeRef[], sub: SubTrades): { divisions: string[]; words: string[] } {
  const want = new Set(scopes.map((s) => String(s.csi || '').match(/^(\d{2})/)?.[1]).filter((x): x is string => !!x));
  const have = new Set(sub.divisions);
  const divisions = [...want].filter((d) => have.has(d)).sort();
  const subWords = new Set(sub.names.flatMap((n) => [...tradeWords(n)]));
  const words = [...new Set(scopes.flatMap((s) => [...tradeWords(s.title)]))].filter((w) => subWords.has(w)).sort();
  return { divisions, words };
}
