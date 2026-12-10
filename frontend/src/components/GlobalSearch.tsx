import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useApp } from '../AppContext';
import { Icon } from '../icons';
import { taskHeadline } from '../data/tasks';
import { buildIndex, searchIndex, type IndexSources, type SearchItem, type SearchKind } from './globalSearchIndex';
import { PERM_BY_ROUTE } from '../data/nav';
import { newActions, matchNewActions } from '../data/newActions';
import { NEW_TASK_EVENT } from './NewMenu';

/** Fire to open the search from anywhere. */
export const OPEN_SEARCH_EVENT = 'origami:open-search';
export const openGlobalSearch = (query = '') => window.dispatchEvent(new CustomEvent(OPEN_SEARCH_EVENT, { detail: { query } }));
import './GlobalSearch.css';

export interface SearchPage { label: string; route: string; icon: string }

const KIND_LABEL: Record<SearchKind, string> = {
  page: 'Pages', project: 'Projects', deal: 'Leads', person: 'People', employee: 'Employees', task: 'Tasks',
  contract: 'Contracts', co: 'Change orders', rfi: 'RFIs', meeting: 'Meetings', file: 'Files', create: 'Create',
};
const KIND_ICON: Record<SearchKind, string> = {
  page: 'dash', project: 'folder', deal: 'crm', person: 'people', employee: 'crew', task: 'check',
  contract: 'clip', co: 'swap', rfi: 'q', meeting: 'cal', file: 'folder', create: 'plus',
};

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/**
 * The top-bar search: click it or press ⌘K / Ctrl+K. Searches the records the
 * signed-in user can open (pages, projects, leads, people, employees and
 * tasks) and jumps straight to the one picked.
 */
const EMPTY_SOURCES = { projects: [], deals: [], people: [], employees: [], projectTasks: [], logTasks: [], contracts: [], changeOrders: [], rfis: [], meetings: [] };

export function GlobalSearch({ pages }: { pages: SearchPage[] }) {
  const navigate = useNavigate();
  const { can, authUser } = useApp();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [sources, setSources] = useState<IndexSources | null>(null);
  const [files, setFiles] = useState<any[]>([]);
  const items = useMemo(() => (sources ? buildIndex({ ...sources, files }) : []), [sources, files]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Fetch fresh records each time the search opens; whatever loaded last stays
  // searchable meanwhile, and a source that fails is simply left out.
  const load = useCallback(async () => {
    setLoading(true);
    // Dec 10: each source is searchable as soon as it arrives, and one that hangs
    // (a slow server) gives up after 20s instead of keeping the spinner going.
    const headline = (t: string) => taskHeadline(t).title;
    const one = (key: string, ok: boolean, fn: () => Promise<unknown>) => {
      if (!ok) return Promise.resolve();
      const timeout = new Promise<unknown>((res) => window.setTimeout(() => res(null), 20_000));
      return Promise.race([fn().catch(() => null), timeout]).then((r) => {
        if (!Array.isArray(r)) return;
        setSources((prev) => ({ ...(prev ?? EMPTY_SOURCES), pages, headline, [key]: r } as IndexSources));
      });
    };
    const allowed = (route: string) => can(PERM_BY_ROUTE[route] || route, 'view');
    setSources((prev) => ({ ...(prev ?? EMPTY_SOURCES), pages, headline } as IndexSources));
    await Promise.all([
      one('projects', can('projects', 'view'), () => api.projects.list()),
      one('deals', can('pipeline', 'view'), () => api.pipeline.list()),
      one('people', can('people', 'view'), () => api.people.list()),
      one('employees', can('manpower_con', 'view'), () => api.employees.list()),
      one('projectTasks', can('tasks', 'view'), () => api.projectTasks.list(undefined, { slim: true })),
      one('logTasks', can('tasks', 'view'), () => api.tasks.list(undefined, undefined, { slim: true })),
      one('contracts', allowed('contracts'), () => api.contracts.list()),
      one('changeOrders', allowed('changeorders'), () => api.finance.allChangeOrders()),
      one('rfis', allowed('rfis'), () => api.rfis.list()),
      one('meetings', allowed('meetings'), () => api.meetings.list()),
    ]);
    setLoading(false);
  }, [can, pages]);

  const show = useCallback(() => { setOpen(true); setQuery(''); setActive(0); load(); }, [load]);
  const hide = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); open ? hide() : show(); }
    };
    // Other buttons (the sidebar search box, Help) open it with this event.
    const onOpen = (e: Event) => { if (!open) show(); const q = (e as CustomEvent).detail?.query; if (q) window.setTimeout(() => setQuery(q), 0); };
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_SEARCH_EVENT, onOpen);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener(OPEN_SEARCH_EVENT, onOpen); };
  }, [open, show, hide]);

  useEffect(() => { if (open) window.setTimeout(() => inputRef.current?.focus(), 10); }, [open]);

  // Dec 10 (Phase 2): "new rfi", "change order", "log a call" offer to create one, first.
  const creates = useMemo<SearchItem[]>(() => matchNewActions(newActions(can, { internal: authUser?.tier === 'internal', superintendent: !!authUser?.isSuperintendent }), query)
    .map((a) => ({ kind: 'create' as const, id: a.key, title: a.key === 'call' ? a.label : `New ${a.key === 'rfi' || a.key === 'co' ? a.label : a.label.toLowerCase()}`, sub: a.hint, to: a.to, hay: '' })), [can, authUser, query]);
  const results = useMemo(() => [...creates, ...searchIndex(items.length ? items : buildIndex({ pages }), query)], [creates, items, pages, query]);
  useEffect(() => { setActive(0); }, [query]);
  // Files are searched on the server as you type (there can be thousands).
  const canFiles = can(PERM_BY_ROUTE.allfiles || 'allfiles', 'view');
  useEffect(() => {
    const q = query.trim();
    if (!open || !canFiles || q.length < 3) { setFiles([]); return; }
    let live = true;
    const t = window.setTimeout(() => {
      api.fileRoom.filesPage({ q, latest: true, size: 8 }).then((r) => { if (live) setFiles(r?.rows || []); }).catch(() => { if (live) setFiles([]); });
    }, 250);
    return () => { live = false; window.clearTimeout(t); };
  }, [query, open, canFiles]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const go = (it: SearchItem | undefined) => {
    if (!it) return;
    hide();
    if (it.to === '#task') window.dispatchEvent(new Event(NEW_TASK_EVENT));
    else navigate(it.to);
  };

  const onInputKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); go(results[active]); }
    else if (e.key === 'Escape') { e.preventDefault(); hide(); }
  };

  let lastKind: SearchKind | null = null;

  return (
    <>
      <button type="button" className="search-box" onClick={show} aria-label="Search" title={`Search (${isMac ? '⌘' : 'Ctrl+'}K)`}>
        <Icon name="search" size={16} stroke="var(--muted)" strokeWidth={2} />
        <span className="search-placeholder">Search...</span>
        <span className="search-kbd">{isMac ? '⌘K' : 'Ctrl K'}</span>
      </button>

      {open && (
        <div className="gsearch-overlay" onMouseDown={hide}>
          <div className="gsearch" role="dialog" aria-label="Search" onMouseDown={(e) => e.stopPropagation()}>
            <div className="gsearch-input-row">
              <Icon name="search" size={18} stroke="var(--muted)" strokeWidth={2} />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onInputKey}
                placeholder="Search projects, leads, people, tasks…"
                aria-label="Search"
                className="gsearch-input"
              />
              {loading && <span className="gsearch-spin" aria-label="Loading" />}
              <button type="button" className="gsearch-esc" onClick={hide}>Esc</button>
            </div>
            <div className="gsearch-list" ref={listRef}>
              {results.length === 0 && (
                <div className="gsearch-empty">{query.trim() ? (loading ? `Still loading — nothing matches “${query.trim()}” yet.` : `Nothing matches “${query.trim()}”.`) : loading ? 'Loading…' : 'Start typing to search.'}</div>
              )}
              {results.map((it, i) => {
                const head = it.kind !== lastKind ? KIND_LABEL[it.kind] : null;
                lastKind = it.kind;
                return (
                  <div key={it.kind + ':' + it.id}>
                    {head && <div className="gsearch-group">{head}</div>}
                    <div
                      data-idx={i}
                      className={'gsearch-item' + (i === active ? ' is-active' : '')}
                      onMouseMove={() => setActive(i)}
                      onClick={() => go(it)}
                    >
                      <span className="gsearch-icon"><Icon name={it.icon || KIND_ICON[it.kind]} size={15} strokeWidth={1.9} /></span>
                      <span className="gsearch-text">
                        <span className="gsearch-title">{it.title}</span>
                        {it.sub && <span className="gsearch-sub">{it.sub}</span>}
                      </span>
                      {it.badge && <span className="gsearch-badge">{it.badge}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="gsearch-foot">
              <span><kbd>↑</kbd><kbd>↓</kbd> move</span>
              <span><kbd>Enter</kbd> open</span>
              <span><kbd>Esc</kbd> close</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
