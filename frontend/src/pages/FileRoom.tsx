import { useEffect, useMemo, useRef, useState } from 'react';
import { ButtonBar } from '../components/ButtonBar';
import { LazyThumb } from '../components/LazyThumb';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { PdfMarkupViewer } from '../components/markup/PdfMarkupViewer';
import { sketchFile } from '../data/sketch';
import { api, uploadToFileRoom, type UploadProgress } from '../api';
import { UploadProgressBar } from '../components/UploadProgressBar';
import { isPhotoFile } from '../data/markup';
import { RecipientPicker } from '../components/RecipientPicker';
import { ShareHistory } from '../components/ShareHistory';
import { Pager } from '../components/Pager';
import { useApp } from '../AppContext';
import { useWindowWidth } from '../useWindowWidth';
import {
  extStyle, isImage, pathKey, prettySize, revLabel, shortDate, subfoldersOf,
  type FileRoomData, type FileRoomFile,
} from '../data/fileRoom';
import { MARKUP_LEADS } from '../data/markup';
import { BuildSetTagBanner, FileAccessChip, FileAccessPicker } from '../components/FileAccessTag';
import { WhoCanSee } from '../components/WhoCanSee';
import { DrawingSetsAdmin } from '../components/DrawingSetsAdmin';
import { Skeleton } from '../components/Skeleton';
import { AkSeg } from '../components/ActionKit';
import { DRAWING_TAB_LABEL, savedTab, saveTab, tabOptions, type DrawingTab } from '../data/drawingTabs';
import { DrawingAuditDialog } from '../components/DrawingAuditDialog';
import { FolderAccessDialog, type FolderRule } from '../components/FolderAccessDialog';

const BG = 'var(--font-display)';
/** Documents Drive can show as a PDF (images have their own preview). */
const PREVIEWABLE = new Set(['pdf', 'doc', 'docx', 'rtf', 'odt', 'xls', 'xlsx', 'ods', 'csv', 'ppt', 'pptx', 'odp', 'txt']);
const canPreview = (f: { ext?: string; mimeType?: string }) =>
  PREVIEWABLE.has((f.ext || '').toLowerCase().replace(/^\./, '')) || /^application\/vnd\.google-apps\.(document|spreadsheet|presentation)$/.test(f.mimeType || '');

/** PDFs can be marked up (drawings, specs, submittals), and photos too (Oct 31). */
const isPdf = (f: { ext?: string; mimeType?: string; name?: string }) =>
  (f.ext || '').toLowerCase().replace(/^\./, '') === 'pdf' || f.mimeType === 'application/pdf' || /\.pdf$/i.test(f.name || '');

/** "Last synced 12 min ago" for the project's Drive folder. */
function syncedLabel(iso?: string | null) {
  if (!iso) return 'Not synced with Drive yet';
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'Last synced just now';
  if (mins < 60) return `Last synced ${mins} min ago`;
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return `Last synced ${sameDay ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ', '}${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
}

const EMPTY: FileRoomData = { projects: [], categories: [], files: [], folders: [] };

const card: React.CSSProperties = {
  background: 'var(--surface)', borderRadius: 'var(--r-14)', border: '1px solid rgba(var(--rgb-shade), 0.06)',
};

const inputStyle: React.CSSProperties = {
  boxSizing: 'border-box', padding: '7px 10px', borderRadius: 8,
  border: '1px solid rgba(var(--rgb-shade), 0.12)', background: 'var(--surface)', fontFamily: 'inherit',
  fontSize: 12.5, color: 'var(--ink)', outline: 'none',
};

const FolderIcon = ({ size = 15, c = 'var(--muted)' }: { size?: number; c?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ stroke: c }} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
  </svg>
);

/**
 * File Room — browse a project's documents by folder, upload, and manage
 * revisions. Files live in the connected Google Drive; the folder tree and
 * version grouping are held here.
 */
export function FileRoom() {
  const { can, toast, authUser } = useApp();
  // Nov 19 (Edward): only i-1 and i-2 (administrators and principals) say who a file is for.
  const canTag = MARKUP_LEADS.includes(String(authUser?.roleKey || '')) && !authUser?.viewedBy;
  // Opened as All Files, that module's own permission counts too.
  const canManage = can('planroom', 'manage') || (window.location.pathname === '/allfiles' && can('allfiles', 'manage'));
  const width = useWindowWidth();
  const isNarrow = width < 900;
  const isPhone = width < 600;

  // The tree comes first (folders and how many files each holds); files come a page at a time.
  type Tree = Awaited<ReturnType<typeof api.fileRoom.tree>>;
  const [treeData, setTreeData] = useState<Tree | null>(null);
  // Every file seen so far (pages, opened files), for the details panel and the markup viewer.
  const [known, setKnown] = useState<Record<string, FileRoomFile>>({});
  const remember = (list: FileRoomFile[]) => setKnown((k) => { const n = { ...k }; list.forEach((f) => { n[f.id] = f; }); return n; });
  // Stand-ins for the folder paths that hold files, so subfoldersOf() can find folders implied by files.
  const data: FileRoomData = useMemo(() => ({
    ...EMPTY,
    projects: (treeData?.projects || []) as FileRoomData['projects'],
    categories: treeData?.categories || [],
    folders: treeData?.folders || [],
    files: Object.entries(treeData?.counts || {}).flatMap(([pid, byPath]) => Object.keys(byPath).map((k) => ({ id: `${pid}:${k}`, projectId: Number(pid), folderPath: k ? k.split('>') : [], name: '', ext: '', size: 0 } as FileRoomFile))),
  }), [treeData]);
  /** Files at or below a folder (all of a project's when folder is empty). */
  const countUnder = (pid: number, folder: string[]) => {
    const byPath = treeData?.counts[String(pid)] || {};
    const k = pathKey(folder);
    return Object.entries(byPath).reduce((n, [p, c]) => n + (!folder.length || p === k || p.startsWith(k + '>') ? c : 0), 0);
  };
  const [loading, setLoading] = useState(true);
  const [storageReady, setStorageReady] = useState(false);

  // ['all'] or [projectId, ...folderNames]
  const [path, setPath] = useState<string[]>(['all']);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [search, setSearch] = useState('');
  const [latestOnly, setLatestOnly] = useState(false);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  // Sort by name or by date changed (Nov 3 sync: photo folders had no way to find the newest).
  const [sortBy, setSortBy] = useState<'name' | 'date'>('name');
  const [openProjects, setOpenProjects] = useState<Record<string, boolean>>({});
  // Restricted folders (Nov 13): per project, which folders are kept to some people.
  const [restricted, setRestricted] = useState<Record<number, FolderRule[]>>({});
  const [restricting, setRestricting] = useState<{ projectId: number; path: string[] } | null>(null);
  const loadRestricted = (pid: number) => { api.fileRoom.folderAccess(pid).then((r) => setRestricted((s) => ({ ...s, [pid]: Array.isArray(r) ? r as FolderRule[] : [] }))).catch(() => undefined); };
  const ruleFor = (pid: number, p: string[]) => (restricted[pid] || []).find((r) => r.pathKey.toLowerCase() === p.join('>').toLowerCase()) || null;
  const lockIcon = (pid: number, p: string[]) => {
    const r = ruleFor(pid, p);
    return r ? <span title={r.audience === 'internal' ? 'Staff only' : 'Only chosen people'} aria-label="Restricted folder" style={{ fontSize: 11 }}>🔒</span> : null;
  };
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderTreeFor, setNewFolderTreeFor] = useState<number | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState<string[]>([]);
  // Dec 4 sync: how much has gone up -- big drawings take a while.
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState('');
  const [shareUrl, setShareUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [emailTo, setEmailTo] = useState('');
  const [emailNote, setEmailNote] = useState('');
  const [emailOpen, setEmailOpen] = useState(false);
  // Several files picked at once (inside one project): share, email or move them together.
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<'' | 'email' | 'move' | 'access'>('');
  const [bulkTo, setBulkTo] = useState('');
  const [bulkNote, setBulkNote] = useState('');
  const [bulkLinks, setBulkLinks] = useState<{ id: string; name: string; url: string }[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [sharesTick, setSharesTick] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const fileInput = useRef<HTMLInputElement | null>(null);

  // /planroom?file=<id> (e.g. a drawing linked from an RFI) opens that file in its folder.
  const [params] = useSearchParams();
  const linkedFile = params.get('file');
  // /planroom?project=<id> (the project page's Files button) opens that project's folder.
  const linkedProject = params.get('project');
  // /planroom?file=<id>&markup=<id> (from an RFI or task made from a markup) opens the drawing at that markup.
  const linkedMarkup = params.get('markup');
  // /planroom?file=<id>&rfi=<id>&rfiNumber=&layer= (Nov 17: "Mark up for this RFI") draws on that RFI's own draft layer.
  const linkedRfi = params.get('rfi');
  const rfiDraft = linkedRfi && params.get('layer') ? { rfiId: linkedRfi, number: params.get('rfiNumber') || 'RFI', layer: params.get('layer')! } : null;
  const [markingUp, setMarkingUp] = useState<{ id: string; focus?: string | null; page?: number; from?: { id: string; page?: number; name: string }[]; rfiDraft?: typeof rfiDraft } | null>(
    linkedFile && (linkedMarkup || rfiDraft) ? { id: linkedFile, focus: linkedMarkup, rfiDraft } : null);
  const [filesTick, setFilesTick] = useState(0);
  const load = () => {
    setFilesTick((n) => n + 1);
    api.fileRoom.tree()
      .then((t) => {
        setTreeData(t);
        if (linkedProject && !linkedFile && t.projects.some((p) => String(p.id) === linkedProject)) {
          setPath((cur) => (cur[0] === 'all' ? [linkedProject] : cur));
          setOpenProjects((o) => ({ ...o, [linkedProject]: true }));
        }
      })
      .catch(() => { })
      .finally(() => setLoading(false));
  };
  // A link to one file opens its folder with it selected.
  useEffect(() => {
    if (!linkedFile) return;
    api.fileRoom.meta(linkedFile).then(({ file, versions }) => {
      remember(versions);
      setPath([String(file.projectId), ...(file.folderPath || [])]);
      setSelectedFileId(file.id);
    }).catch(() => { });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedFile]);
  useEffect(() => {
    load();
    api.google.status().then((s) => setStorageReady(!!s?.connected)).catch(() => setStorageReady(false));
  }, []);

  // The markup viewer needs the drawing, its revisions and its project's other files (for links).
  const [viewer, setViewer] = useState<{ versions: FileRoomFile[]; projectFiles: FileRoomFile[] }>({ versions: [], projectFiles: [] });
  useEffect(() => {
    if (!markingUp) return;
    let live = true;
    api.fileRoom.meta(markingUp.id).then(async ({ file, versions }) => {
      if (!live) return;
      remember([file, ...versions]);
      const all: any = await api.fileRoom.list(Number(file.projectId)).catch(() => null);
      const projectFiles = Array.isArray(all?.files) ? (all.files as FileRoomFile[]) : [];
      if (live) setViewer({ versions: file.groupId ? versions : [], projectFiles });
    }).catch(() => { if (live) toast('That file is no longer in the File Room'); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markingUp?.id]);

  const atRoot = path[0] === 'all';
  const projectId = atRoot ? null : Number(path[0]);
  const folder = atRoot ? [] : path.slice(1);
  const project = data.projects.find((p) => p.id === projectId);
  useEffect(() => { for (const id of [...Object.keys(openProjects).filter((k) => openProjects[k]).map(Number), ...(projectId ? [projectId] : [])]) if (!(id in restricted)) loadRestricted(id); }, [openProjects, projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- what the current folder holds -------------------------------------

  // This folder's files (or every file, at the top), one page at a time.
  const [filesPg, setFilesPg] = useState(1);
  const [filesSize, setFilesSize] = useState(50);
  const [pageData, setPageData] = useState<{ total: number; page: number; size: number; pages: number } | null>(null);
  const [visibleFiles, setVisibleFiles] = useState<FileRoomFile[]>([]);
  // Nov 27 (Weekly Sync): drawing-set tabs -- Approved / Under review / Not city-approved / Other.
  const [drawTab, setDrawTabState] = useState<DrawingTab | 'all'>(savedTab);
  const setDrawTab = (v: DrawingTab | 'all') => { setDrawTabState(v); saveTab(v); };
  const [tabInfo, setTabInfo] = useState<{ tabs?: DrawingTab[]; tabCounts?: Partial<Record<DrawingTab, number>>; tab?: string | null } | null>(null);
  const [auditOpen, setAuditOpen] = useState(false);
  const tabChoices = useMemo(() => tabOptions(tabInfo?.tabs, tabInfo?.tabCounts, canManage), [tabInfo, canManage]);
  // A tab that isn't offered here (or "All" for someone who doesn't manage the File Room) falls back to the first one -- the approved set.
  useEffect(() => {
    if (tabChoices.length && !tabChoices.some((o) => o[0] === drawTab)) setDrawTab(tabChoices[0][0]);
    // A folder without drawings: show everything (the saved choice is kept for the next drawings folder).
    if (tabInfo && !tabChoices.length && drawTab !== 'all') setDrawTabState('all');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabChoices]);
  const [searchQ, setSearchQ] = useState('');
  useEffect(() => { const t = window.setTimeout(() => setSearchQ(search.trim()), 300); return () => window.clearTimeout(t); }, [search]);
  const filesKey = [pathKey(path), searchQ, latestOnly, sortDir, sortBy, filesSize, drawTab].join('|');
  const lastFilesKey = useRef(filesKey);
  useEffect(() => {
    const changed = lastFilesKey.current !== filesKey;
    lastFilesKey.current = filesKey;
    if (changed && filesPg !== 1) { setFilesPg(1); return; }
    let live = true;
    api.fileRoom.filesPage({ projectId: atRoot ? undefined : (projectId as number), path: atRoot ? undefined : folder, q: searchQ, latest: latestOnly, dir: sortDir, sort: sortBy, page: filesPg, size: filesSize, tab: drawTab })
      .then((r) => { if (!live) return; setVisibleFiles(r.rows); setPageData(r); setTabInfo(r); remember(r.rows); })
      .catch(() => { if (live) { setVisibleFiles([]); setPageData(null); } });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filesKey, filesPg, filesTick]);
  // Thumbnails being made (just uploaded): look again a few times so they appear without a reload.
  const previewPolls = useRef(0);
  useEffect(() => {
    if (!visibleFiles.some((f) => f.previewState === 'pending')) { previewPolls.current = 0; return; }
    if (previewPolls.current >= 8) return;
    const t = window.setTimeout(() => { previewPolls.current++; setFilesTick((n) => n + 1); }, 6000 + previewPolls.current * 2000);
    return () => window.clearTimeout(t);
  }, [visibleFiles]);

  const visibleFolders = useMemo(() => {
    if (atRoot) {
      return data.projects
        .map((p) => ({ key: String(p.id), name: p.name, count: countUnder(p.id, []) }))
        .sort((a, b) => (sortDir === 'asc' ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)));
    }
    return subfoldersOf(data, projectId as number, folder)
      .map((name) => ({
        key: name,
        name,
        count: countUnder(projectId as number, [...folder, name]),
      }))
      .sort((a, b) => (sortDir === 'asc' ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)));
  }, [data, atRoot, projectId, folder, sortDir]);

  const selected = (selectedFileId && known[selectedFileId]) || null;
  // The selected file's revisions, asked for when it's opened.
  const [versionList, setVersionList] = useState<FileRoomFile[]>([]);
  useEffect(() => {
    if (!selectedFileId) { setVersionList([]); return; }
    let live = true;
    api.fileRoom.meta(selectedFileId).then(({ file, versions }) => { if (!live) return; remember(versions); setVersionList(versions.length ? versions : [file]); }).catch(() => { });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFileId, filesTick]);
  const versions = useMemo(
    () => (versionList.length ? versionList : selected ? [selected] : []).slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))),
    [versionList, selected],
  );

  const stats = useMemo(() => ({
    total: treeData?.totals.total || 0, recent: treeData?.totals.recent || 0, storage: prettySize(treeData?.totals.bytes || 0),
  }), [treeData]);

  // ---- actions ------------------------------------------------------------

  /** Pull in whatever is sitting in the project's Drive folder. */
  const sync = async (id: number, quiet = false) => {
    setSyncing(true);
    try {
      const r = await api.fileRoom.sync(id);
      if (!quiet || r.added || r.removed || r.updated) {
        toast(r.added || r.removed || r.updated
          ? `Drive synced — ${r.added} added, ${r.updated} updated, ${r.removed} removed`
          : 'Already up to date with Drive');
      }
      load();
    } catch (e) {
      if (!quiet) toast('⚠ ' + ((e as Error).message || 'Sync failed'));
    } finally { setSyncing(false); }
  };

  // Opening a project reconciles it with Drive, so files added there show up.
  const syncedFor = useRef<number | null>(null);
  useEffect(() => {
    if (!projectId || !storageReady || syncedFor.current === projectId) return;
    syncedFor.current = projectId;
    sync(projectId, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, storageReady]);

  const openFolder = (segment: string) => setPath((p) => [...p, segment]);
  const jumpTo = (depth: number) => setPath((p) => p.slice(0, depth + 1));

  const sendFiles = async (files: File[]) => {
    if (!files.length) return;
    if (atRoot || !projectId) { toast('⚠ Open a project first — files belong to one'); return; }
    if (!storageReady) { toast('⚠ Connect a Google account under Settings → Integrations to store files'); return; }
    setUploading(files.map((f) => f.name));
    setProgress({ sent: 0, total: files.reduce((n, f) => n + f.size, 0), file: files[0].name, done: 0, count: files.length });
    try {
      await uploadToFileRoom(projectId, folder, files, setProgress);
      toast(files.length === 1 ? 'File uploaded' : `${files.length} files uploaded`);
      load();
      setUploadOpen(false);
    } catch (e) {
      toast('⚠ ' + ((e as Error).message || 'Upload failed'));
    } finally {
      setUploading([]);
      setProgress(null);
    }
  };

  /** A blank sheet in the project's Sketches folder, opened straight away to draw on (Nov 10 sync). */
  const newSketch = async () => {
    if (atRoot || !projectId) { toast('⚠ Open a project first'); return; }
    if (!storageReady) { toast('⚠ Connect a Google account under Settings → Integrations to store files'); return; }
    try {
      const name = data.projects.find((p) => p.id === projectId)?.name;
      const saved = (await api.fileRoom.upload(projectId, ['Sketches'], [sketchFile(name)])) as FileRoomFile[];
      const f = Array.isArray(saved) ? saved[0] : null;
      if (!f) throw new Error('Not saved');
      remember([f]);
      load();
      setMarkingUp({ id: f.id });
      toast('Sketch saved in Sketches — draw away');
    } catch (e) { toast('⚠ ' + ((e as Error).message || 'Could not start a sketch')); }
  };

  const createFolder = async (forProject: number, parent: string[], name: string) => {
    if (!name.trim()) return;
    try {
      await api.fileRoom.createFolder(forProject, parent, name.trim());
      toast('Folder created');
      load();
    } catch (e) { toast('⚠ ' + ((e as Error).message || 'Could not create folder')); }
    setNewFolderName(''); setNewFolderOpen(false); setNewFolderTreeFor(null);
  };

  // A different folder or project starts a fresh selection.
  const here = path.join('>');
  useEffect(() => { setPicked(new Set()); setBulk(''); setBulkLinks([]); }, [here]);
  const canPick = canManage && !atRoot;
  const togglePick = (id: string) => setPicked((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const pickBox = (id: string) => canPick ? (
    <input type="checkbox" checked={picked.has(id)} aria-label="Select file"
      onClick={(e) => e.stopPropagation()} onChange={() => togglePick(id)}
      style={{ width: 17, height: 17, margin: 0, flexShrink: 0, cursor: 'pointer', accentColor: 'var(--ink)' }} />
  ) : null;
  const pickedIds = [...picked];
  const bulkRun = async (fn: () => Promise<void>) => {
    setBulkBusy(true);
    try { await fn(); } catch (e) { toast('⚠ ' + ((e as Error).message || 'Failed')); } finally { setBulkBusy(false); }
  };
  const bulkShare = () => bulkRun(async () => {
    const links = await api.fileRoom.shareMany(pickedIds);
    setBulkLinks(links);
    const text = links.map((l) => `${l.name} — ${l.url}`).join('\n');
    try { await navigator.clipboard.writeText(text); toast(`${links.length} share link${links.length === 1 ? '' : 's'} copied`); }
    catch { toast('Share links ready'); }
  });
  const bulkEmail = () => bulkRun(async () => {
    if (!bulkTo.trim()) { toast('⚠ Add a recipient'); return; }
    await api.fileRoom.emailMany(pickedIds, bulkTo, bulkNote);
    toast(`Sent ${pickedIds.length} file${pickedIds.length === 1 ? '' : 's'} to ${bulkTo.trim()}`);
    setSharesTick((n) => n + 1);
    setBulk(''); setBulkTo(''); setBulkNote('');
  });
  const bulkMove = (to: string[]) => bulkRun(async () => {
    const r = await api.fileRoom.moveMany(pickedIds, to);
    toast(r.moved ? `Moved ${r.moved} file${r.moved === 1 ? '' : 's'} to ${to.length ? to.join(' › ') : 'the project root'}` : 'They’re already there');
    setPicked(new Set()); setBulk(''); load();
  });

  const act = (p: Promise<unknown>, ok: string) =>
    p.then(() => { toast(ok); load(); }).catch((e: Error) => toast('⚠ ' + (e.message || 'Failed')));

  if (loading) return <Skeleton label="Loading File Room…" />;

  // ---- tree ---------------------------------------------------------------

  // Two file areas (Oct 30 sync): All Files shows everything; a project's Plan & File Room
  // shows its build set -- the folders marked ★ -- once it has one.
  const isPlanRoom = window.location.pathname === '/planroom';
  const buildSetOf = (pid: number) => treeData?.projects.find((x) => x.id === pid)?.buildSet || [];
  const inBuildSet = (pid: number, name: string) => buildSetOf(pid).some((f) => f.toLowerCase() === name.toLowerCase());
  // People who manage the File Room see every folder (★ marks the build set); everyone else sees the build set.
  const buildSetOnly = (pid: number) => isPlanRoom && !canManage && buildSetOf(pid).length > 0;
  const toggleBuildSet = async (pid: number, name: string) => {
    const now = buildSetOf(pid);
    const next = inBuildSet(pid, name) ? now.filter((f) => f.toLowerCase() !== name.toLowerCase()) : [...now, name];
    try {
      const r = await api.fileRoom.setBuildSet(pid, next);
      setTreeData((t) => (t ? { ...t, projects: t.projects.map((x) => (x.id === pid ? { ...x, buildSet: r.buildSet } : x)) } : t));
      toast(inBuildSet(pid, name) ? `${name} taken out of the build set` : `${name} is in the build set`);
    } catch (e) { toast('⚠ ' + (e as Error).message); }
  };

  const treeRow = (
    label: string, count: number | null, active: boolean, onClick: () => void,
    opts: { indent?: number; chevron?: 'open' | 'closed' | null; onChevron?: () => void } = {},
  ) => (
    <div
      onClick={onClick}
      style={{
        display: 'flex', alignItems: 'center', gap: 7, padding: '7px 9px', borderRadius: 8, cursor: 'pointer',
        marginLeft: opts.indent ?? 0, background: active ? 'var(--mint)' : 'transparent',
        color: active ? 'var(--forest)' : 'var(--body)', fontWeight: active ? 700 : 500, fontSize: 12,
      }}
    >
      {opts.chevron !== undefined && opts.chevron !== null && (
        <span
          onClick={(e) => { e.stopPropagation(); opts.onChevron?.(); }}
          style={{ fontSize: 8, color: 'var(--c-9aa39d)', transition: 'transform 0.15s', transform: opts.chevron === 'open' ? 'rotate(180deg)' : 'none' }}
        >▼</span>
      )}
      <FolderIcon c={active ? 'var(--forest)' : 'var(--muted)'} />
      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
      {count !== null && <span style={{ fontSize: 10.5, color: 'var(--muted)', fontWeight: 600 }}>{count}</span>}
    </div>
  );

  const tree = (
    <div style={{ ...card, width: isNarrow ? '100%' : 250, flexShrink: 0, padding: 10, maxHeight: isNarrow ? 260 : 'calc(100vh - 210px)', overflowY: 'auto' }}>
      {treeRow('All Files', treeData?.totals.total || 0, atRoot, () => setPath(['all']))}
      <div style={{ height: 1, background: 'rgba(var(--rgb-shade), 0.06)', margin: '8px 2px' }} />
      {data.projects.map((p) => {
        const open = !!openProjects[p.id];
        const isActive = projectId === p.id && folder.length === 0;
        return (
          <div key={p.id}>
            {treeRow(p.name, countUnder(p.id, []), isActive, () => setPath([String(p.id)]), {
              chevron: open ? 'open' : 'closed',
              onChevron: () => setOpenProjects((s) => ({ ...s, [p.id]: !s[p.id] })),
            })}
            {open && (
              <>
                {buildSetOnly(p.id) && <div style={{ marginLeft: 26, padding: '2px 9px', fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--forest)' }}>Build set</div>}
                {subfoldersOf(data, p.id, []).filter((name) => !buildSetOnly(p.id) || inBuildSet(p.id, name)).map((name) =>
                  <div key={name} style={{ display: 'flex', alignItems: 'center' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      {treeRow(name, countUnder(p.id, [name]),
                        projectId === p.id && pathKey(folder) === name,
                        () => setPath([String(p.id), name]), { indent: 26 })}
                    </div>
                    {lockIcon(p.id, [name])}
                    {canManage && (
                      <button type="button" onClick={() => void toggleBuildSet(p.id, name)} aria-pressed={inBuildSet(p.id, name)} aria-label={`${inBuildSet(p.id, name) ? 'Take' : 'Put'} ${name} ${inBuildSet(p.id, name) ? 'out of' : 'in'} the build set`}
                        title={inBuildSet(p.id, name) ? 'In the build set — shown in this project’s Plan & File Room. Click to take it out.' : 'Put in the build set (drawings, selections, specs): the project’s Plan & File Room shows only these'}
                        style={{ border: 0, background: 'transparent', cursor: 'pointer', fontSize: 13, color: inBuildSet(p.id, name) ? '#C08A00' : 'var(--c-9aa39d)', padding: '4px 6px' }}>{inBuildSet(p.id, name) ? '★' : '☆'}</button>
                    )}
                  </div>)}
                {canManage && (newFolderTreeFor === p.id ? (
                  <div style={{ display: 'flex', gap: 5, marginLeft: 26, marginTop: 4 }}>
                    <input
                      autoFocus value={newFolderName}
                      onChange={(e) => setNewFolderName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') createFolder(p.id, [], newFolderName);
                        if (e.key === 'Escape') { setNewFolderTreeFor(null); setNewFolderName(''); }
                      }}
                      placeholder="Folder name" style={{ ...inputStyle, flex: 1, padding: '5px 8px', fontSize: 11.5 }}
                    />
                    <div onClick={() => createFolder(p.id, [], newFolderName)}
                         style={{ padding: '5px 10px', borderRadius: 999, background: 'var(--forest)', color: 'white', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>Add</div>
                  </div>
                ) : (
                  <div onClick={() => { setNewFolderTreeFor(p.id); setNewFolderName(''); }}
                       style={{ marginLeft: 26, padding: '5px 9px', fontSize: 11, fontWeight: 600, color: 'var(--muted)', cursor: 'pointer' }}>+ New folder</div>
                ))}
              </>
            )}
          </div>
        );
      })}
    </div>
  );

  // ---- breadcrumb ---------------------------------------------------------

  const segments = atRoot
    ? [{ label: 'All Files', depth: 0 }]
    : [{ label: 'All Files', depth: -1 }, { label: project?.name ?? `Project ${projectId}`, depth: 0 },
       ...folder.map((f, i) => ({ label: f, depth: i + 1 }))];
  const shown = segments.length > 3 ? [{ label: '···', depth: -2 }, ...segments.slice(-2)] : segments;

  const breadcrumb = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flexWrap: 'wrap' }}>
      {projectId && folder.length > 0 && lockIcon(projectId, folder)}
      {shown.map((s, i) => {
        const last = i === shown.length - 1;
        return (
          <span key={`${s.label}-${i}`} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {i > 0 && <span style={{ color: 'var(--c-c9d4cc)', fontSize: 12 }}>›</span>}
            <span
              onClick={() => { if (last || s.depth === -2) return; s.depth === -1 ? setPath(['all']) : jumpTo(s.depth); }}
              style={last
                ? { fontFamily: BG, fontSize: 14, fontWeight: 700, color: 'var(--ink)' }
                : { fontSize: 12.5, fontWeight: 600, color: 'var(--muted)', cursor: s.depth === -2 ? 'default' : 'pointer' }}
            >{s.label}</span>
          </span>
        );
      })}
      {canManage && projectId && folder.length > 0 && (
        <button type="button" onClick={() => setRestricting({ projectId, path: folder })} title="Who can open this folder" style={{ marginLeft: 6, padding: '4px 10px', borderRadius: 999, border: '1px solid rgba(var(--rgb-shade), 0.15)', background: 'var(--surface)', font: 'inherit', fontSize: 11.5, fontWeight: 600, color: 'var(--ink)', cursor: 'pointer' }}>
          {ruleFor(projectId, folder) ? '🔒 Who can open' : 'Restrict…'}
        </button>
      )}
      {restricting && <FolderAccessDialog projectId={restricting.projectId} path={restricting.path} current={ruleFor(restricting.projectId, restricting.path)} onClose={() => setRestricting(null)} onSaved={() => loadRestricted(restricting.projectId)} />}
    </div>
  );

  // ---- cards / rows -------------------------------------------------------

  const badge = (f: FileRoomFile) => {
    const latest = f.isLatest !== false;
    return (
      <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
        {/* Nov 17: who it's for, on every file. */}
        <FileAccessChip access={f.access} />
        {f.groupId && (
          <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 999, background: latest ? 'var(--c-d2ead3)' : 'var(--c-efede8)', color: latest ? 'var(--success-deep)' : 'var(--muted)' }}>
            {latest ? 'Latest' : 'Older version'}
          </span>
        )}
        {/* Nov 20 drawing sets: the revision, the approved set, and "not city-approved". */}
        {f.revMajor != null && <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 999, background: 'var(--c-efede8)', color: 'var(--ink)' }}>{revLabel(f.revMajor, f.revMinor)}</span>}
        {f.approvedAt && <span title="The approved working set" style={{ fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 999, background: '#DCEBDD', color: '#2F6B3A' }}>✓ Approved</span>}
        {f.drawingTab === 'review' && <span title="A newer revision, or not approved yet — not for construction" style={{ fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 999, background: '#FBEFD5', color: '#7A4B00' }}>Under review</span>}
        {f.notCityApproved && <span title={f.cityNote || 'For early work only'} style={{ fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 999, background: '#FBEFD5', color: '#7A4B00' }}>⚠ Not city-approved</span>}
      </span>
    );
  };
  const tagFiles = (ids: string[], access: ('internal' | 'client' | 'external')[]) => api.fileRoom.setAccess(ids, access)
    .then((r) => { toast(`${r.updated} file${r.updated === 1 ? '' : 's'}: seen by ${access.map((a) => ({ internal: 'our team', client: 'the client', external: 'third parties' } as const)[a]).join(' + ')}`); load(); })
    .catch((e: Error) => toast('⚠ ' + (e.message || 'Could not change the tag')));

  const gridView = (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 10 }}>
      {visibleFolders.map((f) => (
        <div key={f.key} onClick={() => (atRoot ? setPath([f.key]) : openFolder(f.name))}
             style={{ ...card, borderRadius: 13, padding: 14, cursor: 'pointer' }}>
          <div style={{ width: 38, height: 38, borderRadius: 9, background: 'var(--c-efede8)', display: 'grid', placeItems: 'center', marginBottom: 10 }}>
            <FolderIcon size={19} />
          </div>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</div>
          <div style={{ fontSize: 10.5, color: 'var(--muted)', marginTop: 3 }}>{f.count} {f.count === 1 ? 'file' : 'files'}</div>
        </div>
      ))}
      {visibleFiles.map((f) => {
        const st = extStyle(f.ext);
        return (
          <div key={f.id} onClick={() => { setSelectedFileId(f.id); setRenaming(f.name); setNotes(f.notes ?? ''); setShareUrl(''); setEmailOpen(false); }}
               style={{ ...card, borderRadius: 13, padding: 14, cursor: 'pointer', position: 'relative', outline: picked.has(f.id) ? '2px solid var(--ink)' : 'none', outlineOffset: -2 }}>
            {canPick && <span style={{ position: 'absolute', top: 12, right: 12, zIndex: 1 }}>{pickBox(f.id)}</span>}
            {/* The saved 300 px thumbnail (Nov 5), loaded only when scrolled to; the box keeps its size meanwhile. */}
            <div style={{ aspectRatio: '4 / 3', margin: '-6px -6px 10px', borderRadius: 9, overflow: 'hidden', background: f.thumbV ? 'var(--c-efede8)' : st.bg, display: 'grid', placeItems: 'center' }}>
              {f.thumbV
                ? <LazyThumb src={api.fileRoom.smallUrl(f.id, 'thumb', f.thumbV)} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                : <span style={{ color: st.c, fontSize: 11, fontWeight: 800, letterSpacing: '0.04em' }}>{(f.ext || '?').slice(0, 4).toUpperCase()}</span>}
            </div>
            <div title={f.name} style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</div>
            <div style={{ fontSize: 10.5, color: 'var(--muted)', marginTop: 3 }}>{prettySize(f.size)} · {shortDate(f.updatedAt)}</div>
            {atRoot && <div style={{ fontSize: 10, color: '#2F6F68', marginTop: 3 }}>{data.projects.find((p) => p.id === Number(f.projectId))?.name}</div>}
            <div style={{ marginTop: 7 }}>{badge(f)}</div>
          </div>
        );
      })}
      {!visibleFolders.length && !visibleFiles.length && (
        <div style={{ gridColumn: '1 / -1', padding: '28px 0', textAlign: 'center', fontSize: 12.5, color: 'var(--c-9aa39d)' }}>
          {search ? 'Nothing matches that search.' : 'This folder is empty.'}
        </div>
      )}
    </div>
  );

  const listView = (
    <div style={{ ...card, overflow: 'hidden' }}>
      <div onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
           style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 14px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)', cursor: 'pointer' }}>
        <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.09em', color: 'var(--muted)' }}>Name</span>
        <span style={{ fontSize: 9, color: 'var(--c-9aa39d)' }}>{sortDir === 'asc' ? '▲' : '▼'}</span>
      </div>
      {visibleFolders.map((f, i) => (
        <div key={f.key} onClick={() => (atRoot ? setPath([f.key]) : openFolder(f.name))}
             style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderTop: i ? '1px solid rgba(var(--rgb-shade), 0.04)' : 'none', cursor: 'pointer' }}>
          <FolderIcon />
          <span style={{ flex: 1, fontSize: 12.5, fontWeight: 600, color: 'var(--ink)' }}>{f.name}</span>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>{f.count}</span>
        </div>
      ))}
      {visibleFiles.map((f) => {
        const st = extStyle(f.ext);
        return (
          <div key={f.id} onClick={() => { setSelectedFileId(f.id); setRenaming(f.name); setNotes(f.notes ?? ''); setShareUrl(''); setEmailOpen(false); }}
               style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderTop: '1px solid rgba(var(--rgb-shade), 0.04)', cursor: 'pointer', background: picked.has(f.id) ? 'rgba(245, 196, 67, 0.12)' : 'transparent' }}>
            {pickBox(f.id)}
            {f.thumbV
              ? <span style={{ width: 28, height: 28, borderRadius: 6, flexShrink: 0, overflow: 'hidden', background: 'var(--c-efede8)' }}><LazyThumb src={api.fileRoom.smallUrl(f.id, 'thumb', f.thumbV)} style={{ width: 28, height: 28, objectFit: 'cover', display: 'block' }} /></span>
              : <span style={{ width: 28, height: 28, borderRadius: 6, background: st.bg, color: st.c, display: 'grid', placeItems: 'center', fontSize: 7.5, fontWeight: 800, flexShrink: 0 }}>{(f.ext || '?').slice(0, 4)}</span>}
            {/* Dec 10: on a phone the project name, size and date left the file name 0px wide.
                There the name gets the line and the rest goes on a small line under it. */}
            {isPhone ? (
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 13, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
                <span style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 11, color: 'var(--muted)', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                  {badge(f)}
                  {atRoot && <span style={{ color: '#2F6F68', overflow: 'hidden', textOverflow: 'ellipsis' }}>{data.projects.find((p) => p.id === Number(f.projectId))?.name}</span>}
                  <span>{prettySize(f.size)}</span><span>{shortDate(f.updatedAt)}</span>
                </span>
              </span>
            ) : (<>
            <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
            {badge(f)}
            {atRoot && <span style={{ fontSize: 10.5, color: '#2F6F68', maxWidth: '28%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{data.projects.find((p) => p.id === Number(f.projectId))?.name}</span>}
            <span style={{ width: 64, flexShrink: 0, textAlign: 'right', fontSize: 10.5, color: 'var(--muted)' }}>{prettySize(f.size)}</span>
            <span style={{ width: 56, flexShrink: 0, textAlign: 'right', fontSize: 10.5, color: 'var(--muted)' }}>{shortDate(f.updatedAt)}</span>
            </>)}
          </div>
        );
      })}
      {!visibleFolders.length && !visibleFiles.length && (
        <div style={{ padding: '24px 0', textAlign: 'center', fontSize: 12.5, color: 'var(--c-9aa39d)' }}>
          {search ? 'Nothing matches that search.' : 'This folder is empty.'}
        </div>
      )}
    </div>
  );

  const pill = (label: string, on: boolean, onClick: () => void) => (
    <div onClick={onClick} style={{ padding: '7px 13px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', background: on ? 'var(--forest)' : 'var(--surface)', color: on ? 'white' : 'var(--body)', border: '1px solid ' + (on ? 'var(--forest)' : 'rgba(var(--rgb-shade), 0.12)') }}>{label}</div>
  );

  return (
    <div style={{ padding: '4px 4px 40px', animation: 'fadeIn 0.3s ease' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
        <div style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--sidebar)', color: '#D2822E', display: 'grid', placeItems: 'center', fontSize: 14 }}>◈</div>
        <div>
          <div style={{ fontFamily: BG, fontWeight: 700, fontSize: 17, letterSpacing: '-0.01em', color: 'var(--ink)' }}>File Room</div>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Origami Design + Build</div>
        </div>
      </div>

      {authUser?.roleKey === 'admin' && !authUser?.viewedBy && <BuildSetTagBanner onApplied={load} />}
      {authUser?.roleKey === 'admin' && !authUser?.viewedBy && <DrawingSetsAdmin onApplied={load} />}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 14 }}>
        {[['Total Files', String(stats.total), 'across all projects'],
          ['Added This Week', String(stats.recent), 'last 7 days'],
          ['Storage Used', stats.storage, 'in Google Drive']].map(([label, value, sub]) => (
          <div key={label} style={{ ...card, padding: '15px 16px' }}>
            <div style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.09em', color: 'var(--muted)' }}>{label}</div>
            <div style={{ fontFamily: BG, fontSize: 23, fontWeight: 700, letterSpacing: '-0.03em', marginTop: 7, color: 'var(--ink)' }}>{value}</div>
            <div style={{ fontSize: 10.5, color: 'var(--muted)', fontWeight: 600, marginTop: 4 }}>{sub}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: isNarrow ? 'column' : 'row', gap: 12, alignItems: 'flex-start' }}>
        {tree}

        <div style={{ flex: 1, minWidth: 0, width: isNarrow ? '100%' : 'auto' }}>
          {(() => {
            const opts = tabChoices;
            if (!opts.length) return null;
            const value = drawTab;
            return (
              <div className="fr-drawtabs" style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, overflowX: 'auto', maxWidth: '100%' }}>
                <AkSeg<DrawingTab | 'all'> options={opts} value={value} onChange={setDrawTab} />
                <button type="button" className="ak-btn" style={{ height: 30, whiteSpace: 'nowrap', flexShrink: 0 }} onClick={() => setAuditOpen(true)}
                  title={`Who put in, approved, flagged, shared and opened the drawings${value !== 'all' ? ` in “${DRAWING_TAB_LABEL[value as DrawingTab]}”` : ''}`}>Audit trail</button>
              </div>
            );
          })()}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            {breadcrumb}
            <div style={{ flex: 1 }} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search files…"
                   style={{ ...inputStyle, background: 'var(--panel)', border: '1px solid rgba(var(--rgb-shade), 0.08)', borderRadius: 10, minWidth: 200 }} />
            <div style={{ display: 'flex', gap: 3, background: 'var(--c-efede8)', padding: 3, borderRadius: 999 }}>
              {(['grid', 'list'] as const).map((v) => (
                <div key={v} onClick={() => setView(v)}
                     style={{ padding: '5px 13px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', textTransform: 'capitalize', background: view === v ? 'var(--seg-on)' : 'transparent', color: view === v ? 'var(--ink)' : 'var(--muted)', boxShadow: view === v ? '0 1px 3px rgba(0,0,0,0.08)' : 'none' }}>{v}</div>
              ))}
            </div>
            <select aria-label="Sort files" value={`${sortBy}:${sortDir}`} onChange={(e) => { const [b, d] = e.target.value.split(':'); setSortBy(b as 'name' | 'date'); setSortDir(d as 'asc' | 'desc'); }}
              style={{ ...inputStyle, width: 'auto', padding: '6px 10px', borderRadius: 999, fontSize: 11.5, fontWeight: 700 }}>
              <option value="name:asc">Name A–Z</option>
              <option value="name:desc">Name Z–A</option>
              <option value="date:desc">Newest first</option>
              <option value="date:asc">Oldest first</option>
            </select>
            {pill('Latest files only', latestOnly, () => setLatestOnly((v) => !v))}
            {!atRoot && (
              <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                {syncedLabel(data.projects.find((p) => p.id === projectId)?.syncedAt)}
              </span>
            )}
            {/* Nov 23 ("organize buttons"): Upload shown, the rest under More ▾. */}
            <ButtonBar size="sm" items={[
              { label: '+ New folder', hidden: !canManage || atRoot, onClick: () => setNewFolderOpen((v) => !v) },
              { label: syncing ? 'Syncing Drive…' : '⟳ Sync Drive', hidden: atRoot, disabled: syncing, title: 'Pull in anything added to this project’s Drive folder', onClick: () => { if (projectId) void sync(projectId); } },
              { label: '✎ New sketch', hidden: !canManage || atRoot, title: 'A blank sheet to draw on with the markup tools, kept in this project’s Sketches folder', onClick: () => void newSketch() },
              { label: historyOpen ? 'Hide sent history' : 'Sent history', hidden: !canManage || atRoot, onClick: () => setHistoryOpen((v) => !v) },
              {
                label: 'Add standard folders', hidden: !canManage || atRoot, onClick: async () => {
                  if (!projectId) return;
                  try {
                    const r = await api.fileRoom.applyTemplate(projectId);
                    toast(!r.template ? 'No standard folders set yet — add them under Settings → Integrations → Google Workspace' : r.created ? `Added ${r.created} standard folder${r.created === 1 ? '' : 's'}` : 'All standard folders are already here');
                    load();
                  } catch (e) { toast('⚠ ' + ((e as Error).message || 'Could not add the folders')); }
                },
              },
            ]} primary={canManage ? (
              <button type="button" onClick={() => setUploadOpen((v) => !v)}
                style={{ font: 'inherit', padding: '7px 14px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', background: 'var(--forest)', color: 'white', border: 0 }}>+ Upload Files</button>
            ) : undefined} />
          </div>

          {newFolderOpen && !atRoot && (
            <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
              <input autoFocus value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)}
                     onKeyDown={(e) => {
                       if (e.key === 'Enter') createFolder(projectId as number, folder, newFolderName);
                       if (e.key === 'Escape') { setNewFolderOpen(false); setNewFolderName(''); }
                     }}
                     placeholder="Folder name" style={{ ...inputStyle, width: 220 }} />
              <div onClick={() => createFolder(projectId as number, folder, newFolderName)}
                   style={{ padding: '7px 14px', borderRadius: 999, background: 'var(--forest)', color: 'white', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}>Create</div>
            </div>
          )}

          {uploadOpen && (
            <div
              onClick={() => fileInput.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); sendFiles(Array.from(e.dataTransfer.files)); }}
              style={{ border: '2px dashed rgba(var(--rgb-shade), 0.12)', borderRadius: 13, background: 'var(--surface)', padding: '26px 16px', textAlign: 'center', cursor: 'pointer', marginBottom: 12 }}
            >
              <input ref={fileInput} type="file" multiple style={{ display: 'none' }}
                     onChange={(e) => { sendFiles(Array.from(e.target.files ?? [])); e.currentTarget.value = ''; }} />
              <div style={{ fontSize: 20, marginBottom: 6 }}>⬆</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>
                {uploading.length ? `Uploading ${uploading.length}…` : 'Drop files here or click to attach'}
              </div>
              {!uploading.length && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>Large drawings are fine — up to 2 GB each, sent in pieces.</div>}
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>
                {atRoot ? 'Open a project first — files belong to one' : ['All Files', project?.name, ...folder].filter(Boolean).join(' › ')}
              </div>
            </div>
          )}

          {!storageReady && canManage && (
            <div style={{ fontSize: 11.5, color: 'var(--c-8a6d12)', background: 'var(--amber-light)', borderRadius: 8, padding: '8px 11px', marginBottom: 12 }}>
              No Google account connected — uploads are unavailable until one is linked under Settings → Integrations.
            </div>
          )}
          {view === 'grid' ? gridView : listView}
          {pageData && pageData.total > 0 && <Pager page={pageData.page} pages={pageData.pages} total={pageData.total} size={pageData.size} onPage={setFilesPg} onSize={setFilesSize} />}
        </div>
      </div>

      {historyOpen && projectId && createPortal(
        <div onClick={() => setHistoryOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(var(--rgb-shade), 0.45)', zIndex: 140, display: 'flex', justifyContent: 'flex-end', animation: 'fadeIn 0.18s ease' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: 440, maxWidth: '100vw', height: '100%', boxSizing: 'border-box', background: 'var(--surface)', overflowY: 'auto', padding: '18px 22px', boxShadow: '-14px 0 46px rgba(var(--rgb-ink), 0.22)' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 14 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: BG, fontSize: 18, fontWeight: 700, color: 'var(--ink)' }}>Sent history</div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>Every file emailed from {project?.name || 'this project'}’s File Room — who sent what, to whom and when.</div>
              </div>
              <div onClick={() => setHistoryOpen(false)} style={{ width: 30, height: 30, borderRadius: 8, border: '1px solid rgba(var(--rgb-shade), 0.08)', display: 'grid', placeItems: 'center', cursor: 'pointer', color: 'var(--muted)', flexShrink: 0 }}>×</div>
            </div>
            <ShareHistory projectId={projectId} refreshKey={sharesTick}
              onOpenFile={(id) => { api.fileRoom.meta(id).then(({ file: f, versions: vs }) => { remember(vs); setHistoryOpen(false); setPath([String(f.projectId), ...(f.folderPath || [])]); setSelectedFileId(f.id); setRenaming(f.name); setNotes(f.notes ?? ''); setShareUrl(''); setEmailOpen(false); }).catch(() => toast('That file is no longer in the File Room')); }} />
          </div>
        </div>,
        document.body,
      )}

      {canPick && picked.size > 0 && createPortal(
        <div style={{ position: 'fixed', left: '50%', bottom: 18, transform: 'translateX(-50%)', zIndex: 135, width: 'min(720px, calc(100vw - 32px))', boxSizing: 'border-box',
          background: 'var(--surface)', color: 'var(--ink)', borderRadius: 18, boxShadow: '0 18px 50px rgba(var(--rgb-ink), 0.28)', border: '1px solid rgba(var(--rgb-shade), 0.1)', padding: 12, display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <b style={{ fontSize: 13, marginRight: 4 }}>{picked.size} selected</b>
            {picked.size < visibleFiles.length && <span onClick={() => setPicked(new Set(visibleFiles.map((f) => f.id)))} style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', cursor: 'pointer', textDecoration: 'underline' }}>Select all {visibleFiles.length}</span>}
            <span style={{ flex: 1 }} />
            {pill(bulkBusy ? 'Working…' : 'Copy share links', false, bulkBusy ? () => {} : bulkShare)}
            {pill('Email', bulk === 'email', () => setBulk((b) => (b === 'email' ? '' : 'email')))}
            {pill('Move to…', bulk === 'move', () => setBulk((b) => (b === 'move' ? '' : 'move')))}
            {canTag && pill('Who it’s for…', bulk === 'access', () => setBulk((b) => (b === 'access' ? '' : 'access')))}
            {pill('Clear', false, () => { setPicked(new Set()); setBulk(''); setBulkLinks([]); })}
          </div>
          {picked.size > 25 && <div style={{ fontSize: 12, color: '#9A4318' }}>Up to 25 files at a time — untick {picked.size - 25}.</div>}
          {bulk === 'email' && (
            <div style={{ display: 'grid', gap: 6 }}>
              <RecipientPicker value={bulkTo} onChange={setBulkTo} style={inputStyle} dropUp />
              <textarea value={bulkNote} onChange={(e) => setBulkNote(e.target.value)} rows={2} placeholder="Add a note (optional)" style={{ ...inputStyle, resize: 'vertical' }} />
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ flex: 1, fontSize: 11, color: 'var(--muted)' }}>One email with a view link for each file — anyone with a link can view that file.</span>
                {pill(bulkBusy ? 'Sending…' : `Send ${picked.size} file${picked.size === 1 ? '' : 's'}`, true, bulkBusy ? () => {} : bulkEmail)}
              </div>
            </div>
          )}
          {bulk === 'access' && (
            <div style={{ display: 'grid', gap: 6 }}>
              <FileAccessPicker onPick={(a) => bulkRun(async () => { await tagFiles(pickedIds, a); setPicked(new Set()); setBulk(''); })} busy={bulkBusy} />
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>Internal: our team only · Client: our team and the client · External: everyone on the project.</span>
            </div>
          )}
          {bulk === 'move' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, maxHeight: 160, overflowY: 'auto' }}>
              {[[], ...data.folders.filter((f) => Number(f.projectId) === projectId).map((f) => f.path || []).sort((a, b) => a.join('/').localeCompare(b.join('/')))].map((to) => (
                <span key={to.join('/') || '__root'} onClick={bulkBusy ? undefined : () => bulkMove(to)}
                  style={{ padding: '6px 12px', borderRadius: 999, border: '1px solid rgba(var(--rgb-shade), 0.14)', fontSize: 12, fontWeight: 600, cursor: 'pointer', background: to.join('>') === folder.join('>') ? 'var(--panel)' : 'var(--surface)' }}>
                  {to.length ? to.join(' › ') : 'Project root'}
                </span>
              ))}
            </div>
          )}
          {bulkLinks.length > 0 && (
            <div style={{ fontSize: 11.5, color: 'var(--body)', background: 'var(--panel)', borderRadius: 10, padding: '8px 10px', maxHeight: 120, overflowY: 'auto', display: 'grid', gap: 3 }}>
              {bulkLinks.map((l) => <div key={l.id} style={{ wordBreak: 'break-all' }}><b>{l.name}</b> — <a href={l.url} target="_blank" rel="noreferrer">{l.url}</a></div>)}
            </div>
          )}
        </div>,
        document.body,
      )}

      {selected && (
        <div className="side-overlay" onClick={() => setSelectedFileId(null)}
             style={{ position: 'fixed', inset: 0, background: 'rgba(var(--rgb-shade), 0.45)', zIndex: 140, display: 'flex', justifyContent: 'flex-end', animation: 'fadeIn 0.18s ease' }}>
          <div className="side-panel" onClick={(e) => e.stopPropagation()}
               style={{ width: 400, maxWidth: '92vw', height: '100%', background: 'var(--surface)', overflowY: 'auto', boxShadow: '-14px 0 46px rgba(var(--rgb-ink), 0.22)' }}>
            <div style={{ padding: '18px 22px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <div style={{ width: 44, height: 44, borderRadius: 10, background: extStyle(selected.ext).bg, color: extStyle(selected.ext).c, display: 'grid', placeItems: 'center', fontSize: 10, fontWeight: 800, flexShrink: 0 }}>{(selected.ext || '?').slice(0, 4)}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: BG, fontSize: 16, fontWeight: 700, color: 'var(--ink)', wordBreak: 'break-word' }}>{selected.name}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>{(selected.folderPath ?? []).join(' › ') || 'Project root'}</div>
                <div style={{ marginTop: 6 }}>{badge(selected)}</div>
                {canTag && (
                  <div style={{ marginTop: 10 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: 6 }}>Who it’s for</div>
                    <FileAccessPicker value={selected.access ?? null} onPick={(a) => void tagFiles([selected.id], a)} />
                    {canPick && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>Several files? Tick them in the list, then “Who it’s for…”.</div>}
                  </div>
                )}
                {authUser?.tier === 'internal' && !authUser?.viewedBy && <WhoCanSee fileId={selected.id} />}
              </div>
              <div onClick={() => setSelectedFileId(null)}
                   style={{ width: 30, height: 30, borderRadius: 8, border: '1px solid rgba(var(--rgb-shade), 0.08)', display: 'grid', placeItems: 'center', cursor: 'pointer', color: 'var(--muted)', flexShrink: 0 }}>×</div>
            </div>

            {isImage(selected) && (
              <div style={{ padding: '16px 22px 0' }}>
                {/* The 1200 px preview shows at once; the original paints over it when it arrives. */}
                <img src={api.fileRoom.contentUrl(selected.id)} alt={selected.name}
                     style={{ width: '100%', minHeight: selected.thumbV ? 160 : undefined, borderRadius: 10, border: '1px solid rgba(var(--rgb-shade), 0.08)', background: selected.thumbV ? `var(--c-efede8) url("${api.fileRoom.smallUrl(selected.id, 'preview', selected.thumbV)}") center / contain no-repeat` : undefined }} />
                {isPhotoFile(selected) && (
                  <button type="button" onClick={() => setMarkingUp({ id: selected.id })}
                    style={{ marginTop: 6, padding: '7px 14px', borderRadius: 999, border: 0, background: 'var(--ink)', color: 'var(--surface)', fontFamily: 'inherit', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>✎ Mark up</button>
                )}
              </div>
            )}
            {canPreview(selected) && (
              <div style={{ padding: '16px 22px 0' }}>
                <iframe key={selected.id} src={api.fileRoom.previewUrl(selected.id)} title={selected.name}
                        style={{ width: '100%', height: 360, border: '1px solid rgba(var(--rgb-shade), 0.08)', borderRadius: 10, background: selected.thumbV ? `var(--panel) url("${api.fileRoom.smallUrl(selected.id, 'preview', selected.thumbV)}") top center / contain no-repeat` : 'var(--panel)' }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 6 }}>
                  {isPdf(selected) && (
                    <button type="button" onClick={() => setMarkingUp({ id: selected.id })}
                      style={{ padding: '7px 14px', borderRadius: 999, border: 0, background: 'var(--ink)', color: 'var(--surface)', fontFamily: 'inherit', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>✎ Mark up</button>
                  )}
                  <a href={api.fileRoom.previewUrl(selected.id)} target="_blank" rel="noreferrer"
                     style={{ fontSize: 12, fontWeight: 700, color: 'var(--forest)' }}>Open full screen ↗</a>
                </div>
              </div>
            )}

            <div style={{ padding: '16px 22px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 9 }}>
              {([['Project', data.projects.find((p) => p.id === Number(selected.projectId))?.name ?? '—'],
                 ['Size', prettySize(selected.size)],
                 ['Modified', shortDate(selected.updatedAt)],
                 ['Modified by', selected.uploadedBy || '—'],
                 ['Type', selected.ext || '—'],
                 ['Version', selected.groupId ? `${versions.length} revision${versions.length === 1 ? '' : 's'}` : 'Single']] as [string, string][])
                .map(([k, v]) => (
                  <div key={k} style={{ background: 'var(--panel)', borderRadius: 10, padding: '11px 13px' }}>
                    <div style={{ fontSize: 9.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)' }}>{k}</div>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink)', marginTop: 3, wordBreak: 'break-word' }}>{v}</div>
                  </div>
                ))}
            </div>

            {versions.length > 1 && (
              <div style={{ padding: '0 22px 16px' }}>
                <div style={{ fontSize: 9.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)', marginBottom: 8 }}>Version history</div>
                {versions.map((v, i) => (
                  <div key={v.id} onClick={() => { setSelectedFileId(v.id); setRenaming(v.name); setNotes(v.notes ?? ''); setShareUrl(''); setEmailOpen(false); }}
                       style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 8, cursor: 'pointer', background: v.id === selected.id ? 'var(--mist)' : 'transparent' }}>
                    <span style={{ width: 6, height: 6, borderRadius: 999, background: v.isLatest !== false ? 'var(--success)' : 'var(--c-c9d4cc)', flexShrink: 0 }} />
                    <span style={{ flex: 1, fontSize: 11.5, color: 'var(--body)' }}>
                      v{versions.length - i} · {shortDate(v.updatedAt)} · {v.uploadedBy || '—'}
                    </span>
                    {v.isLatest !== false && <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 999, background: 'var(--c-d2ead3)', color: 'var(--success-deep)' }}>Current</span>}
                    {canManage && v.isLatest === false && (
                      <button type="button" onClick={(e) => { e.stopPropagation(); void act(api.fileRoom.markLatest(v.id), `v${versions.length - i} is the current version again`); }}
                        style={{ border: 0, background: 'none', padding: 0, fontFamily: 'inherit', fontSize: 10.5, fontWeight: 700, color: 'var(--forest)', cursor: 'pointer' }}>Make current</button>
                    )}
                  </div>
                ))}
                {canManage && (() => {
                  // Revert to original (Oct 26 review notes, A6): the first upload becomes current again; later revisions stay in the history.
                  const original = versions[versions.length - 1];
                  if (!original || original.isLatest !== false) return null;
                  return (
                    <button type="button"
                      onClick={() => { if (confirm(`Make v1 from ${shortDate(original.updatedAt)} the current drawing again? Later versions stay in the history — nothing is deleted.`)) void act(api.fileRoom.markLatest(original.id), 'Reverted to the original (v1)'); }}
                      style={{ marginTop: 8, width: '100%', padding: '8px 0', borderRadius: 10, border: '1px solid rgba(var(--rgb-shade), 0.12)', background: 'var(--surface)', fontFamily: 'inherit', color: 'var(--forest)', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                      Revert to original (v1)
                    </button>
                  );
                })()}
              </div>
            )}

            {canManage && (
              <div style={{ padding: '0 22px 16px' }}>
                <div style={{ fontSize: 9.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)', marginBottom: 7 }}>Email history</div>
                <ShareHistory fileId={selected.id} refreshKey={sharesTick} empty="This file hasn’t been emailed to anyone yet." />
              </div>
            )}

            <div style={{ padding: '0 22px 16px' }}>
              <div style={{ fontSize: 9.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)', marginBottom: 7 }}>Notes</div>
              <textarea
                value={notes}
                disabled={!canManage}
                onChange={(e) => setNotes(e.target.value)}
                onBlur={() => { if (notes !== (selected.notes ?? '')) act(api.fileRoom.setNotes(selected.id, notes), 'Notes saved'); }}
                rows={4}
                placeholder="What this document is, what changed, anything worth knowing…"
                style={{ ...inputStyle, width: '100%', resize: 'vertical', lineHeight: 1.6, background: 'var(--panel)' }}
              />
            </div>

            <div style={{ padding: '0 22px 24px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <a href={api.fileRoom.contentUrl(selected.id, { download: true })}
                 style={{ padding: '10px 0', borderRadius: 10, background: canPreview(selected) || isImage(selected) ? 'transparent' : 'var(--forest)', color: canPreview(selected) || isImage(selected) ? 'var(--forest)' : 'white', border: '1px solid ' + (canPreview(selected) || isImage(selected) ? 'rgba(var(--rgb-shade), 0.12)' : 'transparent'), fontSize: 12.5, fontWeight: 700, textAlign: 'center', textDecoration: 'none' }}>Download</a>

              {canManage && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, color: 'var(--body)' }}>
                  Move to
                  <select value={(selected.folderPath ?? []).join('/')} style={{ ...inputStyle, flex: 1 }}
                          onChange={(e) => { const to = e.target.value ? e.target.value.split('/') : []; act(api.fileRoom.move(selected.id, to), to.length ? `Moved to ${to.join(' › ')}` : 'Moved to the project root'); }}>
                    <option value="">Project root</option>
                    {data.folders.filter((f) => Number(f.projectId) === Number(selected.projectId))
                      .map((f) => (f.path || []).join('/')).sort()
                      .map((k) => <option key={k} value={k}>{k.split('/').join(' › ')}</option>)}
                  </select>
                </label>
              )}

              <div
                onClick={async () => {
                  try {
                    const r = await api.fileRoom.share(selected.id);
                    setShareUrl(r.url);
                    try { await navigator.clipboard.writeText(r.url); toast('Share link copied'); }
                    catch { toast('Share link ready'); }
                  } catch (e) { toast('⚠ ' + ((e as Error).message || 'Could not create a link')); }
                }}
                style={{ padding: '9px 0', borderRadius: 10, border: '1px solid rgba(var(--rgb-shade), 0.12)', color: 'var(--forest)', fontSize: 12, fontWeight: 700, textAlign: 'center', cursor: 'pointer' }}
              >Copy share link</div>

              {shareUrl && (
                <div style={{ background: 'var(--panel)', borderRadius: 8, padding: '8px 10px' }}>
                  <div style={{ fontSize: 10, color: 'var(--c-8a6d12)', fontWeight: 700, marginBottom: 4 }}>Anyone with this link can view the file</div>
                  <div style={{ fontSize: 10.5, color: '#2F6F68', wordBreak: 'break-all' }}>{shareUrl}</div>
                </div>
              )}

              <div onClick={() => setEmailOpen((v) => !v)}
                   style={{ padding: '9px 0', borderRadius: 10, border: '1px solid rgba(var(--rgb-shade), 0.12)', color: 'var(--forest)', fontSize: 12, fontWeight: 700, textAlign: 'center', cursor: 'pointer' }}>
                {emailOpen ? 'Cancel email' : 'Email this file'}
              </div>

              {emailOpen && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, background: 'var(--panel)', borderRadius: 10, padding: 10 }}>
                  <RecipientPicker value={emailTo} onChange={setEmailTo} style={inputStyle} />
                  <textarea value={emailNote} onChange={(e) => setEmailNote(e.target.value)} rows={3} placeholder="Add a note (optional)" style={{ ...inputStyle, resize: 'vertical' }} />
                  <div
                    onClick={async () => {
                      if (!emailTo.trim()) { toast('⚠ Add a recipient'); return; }
                      try {
                        const r = await api.fileRoom.email(selected.id, emailTo, emailNote);
                        toast(`Sent to ${r.to}`);
                        setEmailOpen(false); setEmailTo(''); setEmailNote(''); setSharesTick((n) => n + 1);
                      } catch (e) { toast('⚠ ' + ((e as Error).message || 'Could not send')); }
                    }}
                    style={{ padding: '8px 0', borderRadius: 999, background: 'var(--forest)', color: 'white', fontSize: 12, fontWeight: 700, textAlign: 'center', cursor: 'pointer' }}
                  >Send</div>
                  <div style={{ fontSize: 10, color: 'var(--muted)', lineHeight: 1.5 }}>
                    Sent from the connected Google account as a view link, not an attachment — so size is never a problem.
                  </div>
                </div>
              )}

              {canManage && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <input value={renaming} onChange={(e) => setRenaming(e.target.value)} style={{ ...inputStyle, flex: 1 }} />
                  <div onClick={() => renaming.trim() && renaming !== selected.name && act(api.fileRoom.rename(selected.id, renaming), 'Renamed')}
                       style={{ padding: '7px 14px', borderRadius: 999, border: '1px solid rgba(var(--rgb-shade), 0.12)', color: 'var(--forest)', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}>Rename</div>
                </div>
              )}

              {canManage && selected.groupId && selected.isLatest === false && (
                <div onClick={() => act(api.fileRoom.markLatest(selected.id), 'Marked as the latest version')}
                     style={{ padding: '9px 0', borderRadius: 10, border: '1px solid rgba(var(--rgb-shade), 0.12)', color: 'var(--forest)', fontSize: 12, fontWeight: 700, textAlign: 'center', cursor: 'pointer' }}>Mark as latest version</div>
              )}

              {canManage && (
                <div onClick={() => {
                       if (!confirm(`Delete ${selected.name}? It moves to the Drive trash.`)) return;
                       setSelectedFileId(null);
                       act(api.fileRoom.remove(selected.id), 'File deleted');
                     }}
                     style={{ padding: '9px 0', borderRadius: 10, border: '1px solid #F2DFD4', color: '#8E2E0A', fontSize: 12, fontWeight: 700, textAlign: 'center', cursor: 'pointer' }}>Delete</div>
              )}
            </div>
          </div>
        </div>
      )}
      {progress && <UploadProgressBar p={progress} />}
      {auditOpen && <DrawingAuditDialog files={visibleFiles} title={drawTab === 'all' ? 'Drawings' : DRAWING_TAB_LABEL[drawTab]} onClose={() => setAuditOpen(false)} />}
      {markingUp && (() => {
        const f = known[markingUp.id];
        if (!f) return null;
        const viewerVersions = viewer.versions;
        return (
          <PdfMarkupViewer
            key={f.id}
            file={{ id: f.id, name: f.name, isLatest: (f as any).isLatest !== false, folderPath: f.folderPath, size: f.size, updatedAt: f.updatedAt }}
            projectId={Number(f.projectId) || null}
            projectName={data.projects.find((p) => p.id === Number(f.projectId))?.name || null}
            focusMarkupId={markingUp.focus || null}
            initialPage={markingUp.page || null}
            rfiDraft={markingUp.rfiDraft || null}
            projectFiles={viewer.projectFiles}
            // A link to another drawing opens it here; Back returns to this one.
            onOpenFile={(id, page, fromPage) => setMarkingUp({ id, page, from: [...(markingUp.from || []), { id: f.id, name: f.name, page: fromPage }] })}
            back={markingUp.from?.length ? (() => { const prev = markingUp.from[markingUp.from.length - 1]; return { label: prev.name, go: () => setMarkingUp({ id: prev.id, page: prev.page, from: markingUp.from!.slice(0, -1) }) }; })() : null}
            onClose={() => setMarkingUp(null)}
            onSavedCopy={load}
            onUploaded={load}
            revisions={viewerVersions.filter((x) => /\.pdf$/i.test(x.name) || x.mimeType === 'application/pdf').map((x) => ({ id: x.id, name: x.name, updatedAt: x.updatedAt, isLatest: x.isLatest !== false }))}
          />
        );
      })()}
    </div>
  );
}
