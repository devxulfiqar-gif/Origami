import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { applyStageConfig } from '../data/pipeline';
import { Suspense, useState, useEffect, useMemo, useRef } from 'react';
import { BusyWhileMounted, PageSkeleton, TopProgress } from './Skeleton';
import { releaseSeen } from '../data/releaseNotes';
import { MY_TABS, MyTabs } from './MyTabs';
import { Icon } from '../icons';
import { Logo, LogoMark } from './Logo';
import { Notifications } from './Notifications';
import { NewMenu } from './NewMenu';
import { GlobalSearch, openGlobalSearch } from './GlobalSearch';
import { useApp } from '../AppContext';
import { projectPlace } from '../data/returnToProject';
import { PageErrorBoundary } from './PageErrorBoundary';
import { installEscapeCloses } from './escapeCloses';
import { TIER_STYLE } from '../data/users';
import { ANY_OF_BY_ROUTE, NAV_GROUPS, PERSONAL_ROUTES, PERM_BY_ROUTE, permOf } from '../data/nav';
import { AutosaveIndicator, AutosaveProvider } from '../autosave';
import { ServerStatusBanner } from './ServerStatusBanner';
import { SessionExpired } from './SessionExpired';
import { ViewAsBanner, ViewAsPicker } from './ViewAs';
import './AppShell.css';


/**
 * TEMPORARY — modules considered ready to test, shown green in the sidebar.
 * Remove this set and the `ready` class below once everything has landed.
 */
/** Titles for pages that aren't menu items themselves (opened from another page). */
const PAGE_TITLES: Record<string, string> = {
  notifications: 'Notifications', requests: 'Request log', actions_design: 'Special actions · Design', actions_con: 'Special actions · Construction',
  'my-program': 'Project program', 'mass-texts': 'Mass texts', 'daily-log': 'Daily log', help: 'Help & Support', settings: 'Settings',
}

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';

export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const { toastMsg, can, loadingAccess, currentUser, currentRole, signOut, authUser } = useApp();
  // Which menu groups are open: what the person chose (kept in this browser), else just Main and the
  // group holding the page they're on -- so the menu doesn't grow with every group open (Nov 4).
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem('origami.nav.open') || '{}') || {}; } catch { return {}; }
  });
  useEffect(() => { try { localStorage.setItem('origami.nav.open', JSON.stringify(openGroups)); } catch { /* private mode */ } }, [openGroups]);
  // Dec 4: renamed CRM stages and their owners show the same on every page (Settings → CRM stages).
  const pipelineOn = !!authUser && authUser.tier === 'internal';
  useEffect(() => { if (pipelineOn) api.pipeline.config().then(applyStageConfig).catch(() => { }); }, [pipelineOn]);

  const slug = location.pathname.slice(1) || 'dashboard';

  // Route guard: if the current user's role can't view this module, bounce to dashboard.
  useEffect(() => {
    if (loadingAccess) return;
    // The daily log decides for itself (superintendents only), so it isn't a role permission either.
    if (slug === 'dashboard' || slug === 'help' || slug === 'login' || slug === 'daily-log' || slug === 'my-program' || PERSONAL_ROUTES.has(slug)) return;
    // A second menu entry for a module (e.g. Schedule under Construction) checks that module's permission.
    // A page that brings modules together opens for anyone who sees one of them.
    if (ANY_OF_BY_ROUTE[slug]) { if (!ANY_OF_BY_ROUTE[slug].some((m) => can(m, 'view'))) navigate('/dashboard', { replace: true }); return; }
    if (!can(PERM_BY_ROUTE[slug] || slug, 'view')) navigate('/dashboard', { replace: true });
  }, [slug, loadingAccess, can, navigate]);

  // Only show nav items the current role can view; drop groups left empty.
  // The phone daily log is only for superintendents (whoever runs a site).
  const runsSite = !!authUser?.isSuperintendent;
  // Pre-construction is for the back office (Oct 30 sync): not for site superintendents or outside accounts.
  const backOffice = authUser?.roleKey === 'admin' || (!runsSite && currentUser?.tier !== 'client' && currentUser?.tier !== 'consultant');
  const visibleGroups = NAV_GROUPS
    .filter((g) => !g.backOffice || backOffice)
    .map((g) => ({ ...g, items: g.items.filter((it) => !it.hidden && (!it.planned || authUser?.roleKey === 'admin') && (it.superintendent ? runsSite || authUser?.roleKey === 'admin' : it.personal ? currentUser?.tier !== 'client' && currentUser?.tier !== 'consultant' : it.anyOf ? it.anyOf.some((m) => can(m, 'view')) : can(permOf(it), 'view'))) }))
    .filter((g) => g.items.length > 0);

  const searchPages = useMemo(() => visibleGroups.flatMap((g) => g.items.map((it) => ({ label: it.label, route: it.route, icon: it.icon }))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(visibleGroups.map((g) => g.items.map((it) => it.route)))]);

  const top = slug.split('/')[0];
  const activeItem = (() => {
    for (const group of NAV_GROUPS) {
      for (const item of group.items) {
        if (item.route === slug || item.route === top || (item.path && (item.path === slug || item.path === top))) return item;
      }
    }
    return null;
  })();

  // Dec 10: pages opened from elsewhere had the title "Module".
  const pageTitle = activeItem?.label ?? PAGE_TITLES[top] ?? 'Origami';
  // Came here from a project's drawer? Offer the way back to it (Nov 3 sync).
  const backToProject = useMemo(() => projectPlace(), [location.pathname, location.search]); // eslint-disable-line react-hooks/exhaustive-deps
  const pageBadge = activeItem?.badge;

  // The sidebar search narrows the menu as you type; Enter opens the first match.
  const [navQuery, setNavQuery] = useState('');
  // Phones and tablets show an icon strip; ☰ opens the full menu over the page (Nov 17).
  const [navExpanded, setNavExpanded] = useState(false);
  /** Phones: the ⋯ tray under the top bar (View as, Search, Theme). */
  const [toolsOpen, setToolsOpen] = useState(false);
  useEffect(() => { setToolsOpen(false); }, [location.pathname]);
  useEffect(() => { setNavExpanded(false); }, [location.pathname]);
  useEffect(() => {
    if (!navExpanded) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setNavExpanded(false); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [navExpanded]);
  const nq = navQuery.trim().toLowerCase();
  const shownGroups = !nq ? visibleGroups : visibleGroups
    .map((g) => ({ ...g, items: g.items.filter((it) => `${it.label} ${it.desc || ''} ${g.label}`.toLowerCase().includes(nq)) }))
    .filter((g) => g.items.length > 0);
  const firstMatch = nq ? shownGroups[0]?.items[0] : undefined;
  const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform || '');

  // Calendar, timesheets and mail are tabs of My Work (Dec 18 sync) for whoever has it; a menu search still finds them.
  const hasMyWork = visibleGroups.some((g) => g.items.some((it) => it.route === 'my-work'));
  const menuGroups = !hasMyWork || nq ? shownGroups : shownGroups
    .map((g) => ({ ...g, items: g.items.filter((it) => !it.under) }))
    .filter((g) => g.items.length > 0);
  const shownRoute = (hasMyWork && activeItem?.under) || top;

  const activeGroup = NAV_GROUPS.find((g) => g.items.some((it) => it.route === shownRoute || it.path === shownRoute))?.key;
  const openByDefault = (key: string) => key === 'main' || key === activeGroup;
  const isOpen = (key: string) => (key in openGroups ? openGroups[key] : openByDefault(key));
  const toggleGroup = (key: string) => setOpenGroups((prev) => ({ ...prev, [key]: !(key in prev ? prev[key] : openByDefault(key)) }));

  // "New" on Help & Support until the latest release notes have been seen.
  const [seenRelease, setSeenRelease] = useState(releaseSeen());
  useEffect(() => {
    const on = () => setSeenRelease(releaseSeen());
    window.addEventListener('origami:release-seen', on);
    return () => window.removeEventListener('origami:release-seen', on);
  }, []);
  const userName = currentUser?.name ?? 'Edward M.';
  // Dec 10: outside people saw our internal role names ("Client Closed Book"); they see their kind instead.
  const outside = authUser?.tier && authUser.tier !== 'internal' ? TIER_STYLE[authUser.tier] : undefined;
  useEffect(() => installEscapeCloses(), []);
  // Nov 28 deck: side panels open up to the left menu's edge on a computer (see .side-overlay).
  const navRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = navRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const set = () => document.documentElement.style.setProperty('--nav-right', `${Math.round(el.getBoundingClientRect().right)}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    window.addEventListener('resize', set);
    return () => { ro.disconnect(); window.removeEventListener('resize', set); };
  }, []);
  const userRoleName = outside?.label ?? currentRole?.name ?? '';

  return (
    <AutosaveProvider>
    <SessionExpired />
    <div className="app-shell">
      {navExpanded && <div className="nav-backdrop" onClick={() => setNavExpanded(false)} aria-hidden />}
      <aside ref={navRef} className={`sidebar${navExpanded ? ' is-expanded' : ''}`}>
        <button type="button" className="nav-expand" onClick={() => setNavExpanded((v) => !v)} aria-expanded={navExpanded} aria-label={navExpanded ? 'Close the menu' : 'Open the full menu'} title={navExpanded ? 'Close the menu' : 'Full menu'}>
          {navExpanded
            ? <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
            : <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><path d="M4 7h16M4 12h16M4 17h16" /></svg>}
        </button>
        <div className="brand">
          <div className="brand-full"><Logo markSize={30} /></div>
          <div className="brand-mark-only"><LogoMark size={28} /></div>
        </div>

        <div className="nav-search">
          <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx={11} cy={11} r={7} /><path d="m21 21-4.3-4.3" /></svg>
          <input
            value={navQuery}
            onChange={(e) => setNavQuery(e.target.value)}
            placeholder="Search menu"
            aria-label="Search the menu"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && firstMatch) { navigate('/' + firstMatch.route); setNavQuery(''); (e.target as HTMLInputElement).blur(); }
              else if (e.key === 'Enter' && nq) { openGlobalSearch(navQuery.trim()); setNavQuery(''); }
              else if (e.key === 'Escape') setNavQuery('');
            }}
          />
          {navQuery
            ? <button type="button" className="nav-search-clear" onClick={() => setNavQuery('')} aria-label="Clear">×</button>
            : <kbd className="nav-search-kbd" onClick={() => openGlobalSearch()} title="Search everything">{isMac ? '⌘K' : 'Ctrl K'}</kbd>}
        </div>
        <button type="button" className="nav-search-icon" onClick={() => openGlobalSearch()} title="Search" aria-label="Search">
          <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx={11} cy={11} r={7} /><path d="m21 21-4.3-4.3" /></svg>
        </button>

        <nav className="nav om-nav-scroll">
          {nq && !shownGroups.length && <div className="nav-search-none">No menu item matches.</div>}
          {menuGroups.map((group) => (
            <div key={group.key} className={`nav-group${group.parent && menuGroups.some((x) => x.key === group.parent) ? ' is-sub' : ''}`}>
              <div className="nav-group-header" onClick={() => toggleGroup(group.key)} title={group.hint}>
                <span className="nav-group-label">{group.label}</span>
                <span
                  className="nav-group-chevron"
                  style={{ transform: isOpen(group.key) ? 'rotate(0deg)' : 'rotate(-90deg)' }}
                >
                  ▼
                </span>
              </div>
              {(nq || isOpen(group.key)) && (
                <div className="nav-group-items">
                  {group.items.map((item) => (
                    <NavLink
                      key={item.route}
                      to={`/${item.path || item.route}`}
                      title={item.desc}
                      onClick={() => { setNavQuery(''); setNavExpanded(false); }}
                      className={({ isActive }) => `nav-item ${isActive || (!nq && item.route === shownRoute) ? 'active' : ''} ${firstMatch?.route === item.route ? 'is-first' : ''}`}
                    >
                      <Icon name={item.icon} size={16} style={{ flexShrink: 0, opacity: 0.8 }} />
                      <span className="nav-item-label">{item.label}</span>
                      {item.note && <span className="nav-item-note">{item.note}</span>}
                      {item.badge && <span className="nav-item-badge">{item.badge}</span>}
                      {item.route === 'help' && !seenRelease && <span className="nav-item-badge" title="New release notes under Help & Support → What’s new">New</span>}
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          ))}
          {nq && (
            <button type="button" className="nav-search-all" onClick={() => { openGlobalSearch(navQuery.trim()); setNavQuery(''); }}>
              Search projects, people and tasks for “{navQuery.trim()}” →
            </button>
          )}
        </nav>

        <div className="user-chip" style={{ position: 'relative' }}>
          <div className="user-avatar">{initialsOf(userName)}</div>
          <div className="user-info">
            <span className="user-name">{userName}</span>
            <span className="user-role">{userRoleName}</span>
          </div>
          <div className="user-signout" title="Sign out" onClick={() => { signOut(); navigate('/login', { replace: true }); }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></svg>
          </div>
        </div>
      </aside>

      <div className="main-column">
        <header className={`topbar${toolsOpen ? ' tools-open' : ''}`}>
          <button type="button" className="topbar-menu" onClick={() => setNavExpanded(true)} aria-label="Open the menu" title="Menu">
            <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          </button>
          <div className="topbar-left">
            {slug !== 'dashboard' && (
              <button type="button" className="topbar-back" aria-label="Back" title="Back"
                // Opened straight from an email or a new tab there is nothing to go back to: go up instead.
                onClick={() => { if (((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0) navigate(-1); else navigate(slug.includes('/') ? `/${top}` : '/dashboard'); }}>
                <Icon name="back" size={18} stroke="var(--body)" strokeWidth={2} />
              </button>
            )}
            <h1 className="page-title">{pageTitle}</h1>
            {pageBadge && <span className="page-badge">{pageBadge}</span>}
            {backToProject && slug !== 'projects' && (
              <button type="button" className="back-to-project" onClick={() => { navigate(backToProject.path); }} title="Back to the project you came from">← Back to {backToProject.label}</button>
            )}
          </div>

          <AutosaveIndicator />

          {/* Phones: View as, Search and Theme sit behind ⋯ so the page title has room. */}
          <div className="topbar-tools">
            {authUser?.roleKey === 'admin' && !authUser?.viewedBy && <ViewAsPicker />}
            <GlobalSearch pages={searchPages} />
          </div>
          <NewMenu />
          <Notifications />
          <button type="button" className="topbar-more" onClick={() => setToolsOpen((v) => !v)} aria-expanded={toolsOpen} aria-label={toolsOpen ? 'Hide search, theme and view as' : 'Search, theme and view as'} title="More">⋯</button>
        </header>

        <ServerStatusBanner />
        <TopProgress />

        {authUser?.viewedBy && <ViewAsBanner as={authUser.viewedBy.as} tier={authUser.tier} scope={authUser.projectScope} />}
        <main className="content">
          <div className="content-inner">
            {hasMyWork && MY_TABS.some((t) => t.route === top) && <MyTabs routes={new Set(searchPages.map((p) => p.route))} />}
            {/* The sidebar stays put while a page's code downloads. */}
            <PageErrorBoundary key={location.pathname} onHome={() => navigate('/dashboard')}><Suspense fallback={<><BusyWhileMounted /><PageSkeleton label="Loading the page…" /></>}><Outlet /></Suspense></PageErrorBoundary>
          </div>
        </main>
      </div>

      {toastMsg && (
        <div className="success-toast">
          <div className="success-toast-check">
            <Icon name="check" size={13} stroke="white" strokeWidth={3} />
          </div>
          {toastMsg}
        </div>
      )}
    </div>
    </AutosaveProvider>
  );
}
