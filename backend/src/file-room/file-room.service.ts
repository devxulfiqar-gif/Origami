import { DEFAULT_FOLDER_TEMPLATE, FILE_ROOM_ROOT } from './layout';
import { encodeAudience } from './folder-access';
import { DRAWING_TABS, FIELD_TABS, drawingTab, tabCounts, type DrawingTab } from './drawing-sets';
import { pageArgs, pageOf } from '../common/paging';
import { TrackingService, type OpenSummary } from '../tracking/tracking.service';
import { BadRequestException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { FileRoomFileEntity, FileRoomFolderEntity, FileRoomShareEntity, ProjectEntity } from '../database/entities';
import { GoogleService } from '../google/google.service';
import { subId } from '../database/task.types';
import type { UploadActor } from '../google/attachments.service';
import { SettingsService } from '../settings/settings.service';
import { FilePreviewsService } from './file-previews.service';

/** "a@x.com; b@y.com" -> "a@x.com, b@y.com"; every address checked. */
export function recipients(to: string): string {
  const list = String(to || '').split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean);
  if (!list.length) throw new BadRequestException('A recipient is required.');
  const bad = list.filter((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
  if (bad.length) throw new BadRequestException(`Not an email address: ${bad.join(', ')}`);
  if (list.length > 20) throw new BadRequestException('At most 20 recipients at a time.');
  return Array.from(new Set(list.map((e) => e.toLowerCase()))).join(', ');
}

const uniqueIds = (ids: unknown) => Array.from(new Set((Array.isArray(ids) ? ids : []).map(String).filter(Boolean)));

export const FOLDER_TEMPLATE_KEY = 'fileRoom.folderTemplate';

export { MARKUPS_PATH, TASK_PHOTOS_PATH, RECORD_PHOTOS_PATH, DEFAULT_FOLDER_TEMPLATE } from './layout';

/** The template folders a project hasn't got yet (each path and its parents), from its folder list. */
export function missingFolders(template: string[][], have: string[][]): string[][] {
  const has = new Set(have.map((p) => p.join('>').toLowerCase()));
  const out: string[][] = [];
  for (const path of template) {
    for (let i = 1; i <= path.length; i++) {
      const k = path.slice(0, i).join('>').toLowerCase();
      if (!has.has(k)) { has.add(k); out.push(path.slice(0, i)); }
    }
  }
  return out;
}

/** "Drawings/Architectural" per line -> [['Drawings', 'Architectural'], ...]; blanks and duplicates dropped. */
export function parseFolderTemplate(text: string): string[][] {
  const seen = new Set<string>();
  const out: string[][] = [];
  for (const line of String(text).split(/\r?\n/)) {
    const path = line.split('/').map((s) => s.trim()).filter(Boolean);
    const key = path.join('/').toLowerCase();
    if (!path.length || seen.has(key)) continue;
    seen.add(key);
    out.push(path);
  }
  return out;
}

/** Where the File Room keeps everything inside the connected account's Drive. */
export const DRIVE_ROOT = FILE_ROOM_ROOT;

/** The standard folders every project starts with; empty ones stay hidden. */
export const DEFAULT_CATEGORIES = [
  'Drawings & Plans',
  'Contracts & Permits',
  'Financial',
  'Photos',
  'Correspondence',
];

/** Executables and inline-script types are refused, as with task attachments. */
const BLOCKED_EXTENSIONS = [
  '.exe', '.bat', '.cmd', '.com', '.ps1', '.sh', '.msi', '.scr', '.dll',
  '.js', '.jse', '.vbs', '.vbe', '.wsf', '.jar', '.html', '.htm', '.svg',
];

export const MAX_FILE_BYTES = 100 * 1024 * 1024;
export const MAX_FILES_PER_UPLOAD = 20;
/** Dec 4: big files go up in pieces (startChunked / putChunk) -- up to 2 GB, 8 MB a piece (Drive wants multiples of 256 KB). */
export const MAX_CHUNKED_BYTES = 2 * 1024 * 1024 * 1024;
export const CHUNK_BYTES = 8 * 1024 * 1024;

const pathOf = (f: FileRoomFileEntity) => (f.folderPath ?? []).join('>');

const NEWLINE = new RegExp('\n', 'g');

/** Escape a note typed by a person before it goes into an HTML email. */
const escapeText = (t: string) =>
  String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)
    .replace(NEWLINE, '<br/>');

const extOf = (name: string) => {
  const dot = name.lastIndexOf('.');
  return dot > -1 ? name.slice(dot + 1).toUpperCase() : '';
};

/** A photo upload (by type or extension). */
export const isImageUpload = (f: { originalname?: string; mimetype?: string }) => /^image\//i.test(f.mimetype || '') || /\.(jpe?g|png|heic|heif|webp|gif)$/i.test(f.originalname || '');
/** "image.jpg" if free in the folder, else "image (2).jpg", "image (3).jpg"… */
export function freeName(name: string, taken: string[]): string {
  const have = new Set(taken.map((t) => t.toLowerCase()));
  if (!have.has(name.toLowerCase())) return name;
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
  for (let n = 2; ; n++) { const next = `${stem} (${n})${ext}`; if (!have.has(next.toLowerCase())) return next; }
}

/** Where finished documents are kept, REV-numbered, in each project's Drive folder. */
export const BACKUP_FOLDER = 'Backups of record';
/** The next REV number for a document, from the names already in the folder ("Program REV2.pdf" -> 3). */
export function nextRev(names: string[], base: string): number {
  const re = new RegExp('^' + base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' REV(\\d+)\\.pdf$', 'i');
  return names.reduce((max, n) => { const m = re.exec(n); return m ? Math.max(max, Number(m[1])) : max; }, 0) + 1;
}

@Injectable()
export class FileRoomService {
  private readonly log = new Logger('FileRoomService');

  constructor(
    @InjectRepository(FileRoomFileEntity) private readonly files: Repository<FileRoomFileEntity>,
    @InjectRepository(FileRoomFolderEntity) private readonly folders: Repository<FileRoomFolderEntity>,
    @InjectRepository(ProjectEntity) private readonly projects: Repository<ProjectEntity>,
    private readonly google: GoogleService,
    private readonly settings: SettingsService,
    @InjectRepository(FileRoomShareEntity) private readonly shares: Repository<FileRoomShareEntity>,
    @Optional() private readonly tracking?: TrackingService,
    @Optional() private readonly previews?: FilePreviewsService,
  ) {}

  /** The link to put in the email: tracked when tracking is on (Oct 27 backlog item 12), so the share shows when it was opened. */
  private async emailLink(url: string, o: { shareId: string; to: string; projectId: number | null; name: string }) {
    if (!this.tracking) return url;
    return this.tracking.link({ kind: 'share', refId: o.shareId, target: url, recipient: o.to, projectId: o.projectId, label: o.name }).catch(() => url);
  }

  /** The standard folders every project gets: one path per line, '/' for subfolders. */
  async folderTemplate(): Promise<string[][]> {
    const saved = await this.settings.get(FOLDER_TEMPLATE_KEY);
    return parseFolderTemplate(saved && saved.trim() ? saved : DEFAULT_FOLDER_TEMPLATE);
  }

  /**
   * Lay out the standard folders for a project, in Drive and in the File Room.
   * Safe to run again: folders already there are left alone.
   */
  async applyTemplate(projectId: number) {
    const template = await this.folderTemplate();
    if (!template.length) return { created: 0, template: 0 };
    if (!(await this.google.isConnected())) throw new BadRequestException('No Google account is connected.');
    const name = await this.projectName(projectId);
    const before = (await this.folders.find()).filter((f) => Number(f.projectId) === projectId).length;
    for (const path of template) {
      await this.google.folderForPath(DRIVE_ROOT, [name, ...path]);
      for (let i = 1; i <= path.length; i++) await this.createFolder(projectId, path.slice(0, i - 1), path[i - 1]);
    }
    const after = (await this.folders.find()).filter((f) => Number(f.projectId) === projectId).length;
    return { created: after - before, template: template.length };
  }

  /** Make sure a folder path exists for a project (File Room rows; Drive folders are made on upload). */
  async ensurePath(projectId: number, path: string[]) {
    for (let i = 1; i <= path.length; i++) await this.createFolder(projectId, path.slice(0, i - 1), path[i - 1]);
  }

  /**
   * Existing projects and the template folders each is missing (Batch 6),
   * shown before anything is made. Closed projects are left out.
   */
  async templatePreview() {
    const template = await this.folderTemplate();
    const [projects, folders] = await Promise.all([this.projects.find(), this.folders.find()]);
    const rows = projects
      .filter((p) => !/closed|cancel|lost|archiv/i.test(String(p.stage || '')))
      .map((p) => ({ projectId: p.id, name: p.name, missing: missingFolders(template, folders.filter((f) => Number(f.projectId) === p.id).map((f) => (Array.isArray(f.path) ? f.path : []))).map((x) => x.join(' / ')) }))
      .filter((r) => r.missing.length);
    return { template: template.map((t) => t.join(' / ')), projects: rows, folders: rows.reduce((a, r) => a + r.missing.length, 0) };
  }

  /** Apply the template to the projects the preview listed (or the ones named). */
  async templateApplyAll(projectIds?: number[]) {
    const preview = await this.templatePreview();
    const ids = preview.projects.map((p) => p.projectId).filter((id) => !projectIds?.length || projectIds.includes(id));
    const done: { projectId: number; created: number; error?: string }[] = [];
    for (const id of ids) {
      try { const r = await this.applyTemplate(id); done.push({ projectId: id, created: r.created }); }
      catch (e) { done.push({ projectId: id, created: 0, error: (e as Error).message.slice(0, 200) }); }
    }
    return { projects: done.length, created: done.reduce((a, d) => a + d.created, 0), failed: done.filter((d) => d.error) };
  }

  private hydrate(f: FileRoomFileEntity): FileRoomFileEntity {
    return {
      ...f,
      folderPath: Array.isArray(f.folderPath) ? f.folderPath : [],
      size: Number(f.size) || 0,
      isLatest: f.isLatest !== false,
      /** Changes when the small copies are remade, so the browser can cache them for good. */
      thumbV: f.previewState === 'ready' && f.thumbDriveId ? f.thumbDriveId.slice(-10) : null,
    } as FileRoomFileEntity;
  }

  /** Everything the browser needs to draw the tree in one call. */
  async list(projectId?: number) {
    const [rawFiles, rawFolders, projects] = await Promise.all([
      this.files.find(),
      this.folders.find(),
      this.projects.find(),
    ]);
    const scoped = projectId
      ? rawFiles.filter((f) => Number(f.projectId) === projectId)
      : rawFiles;
    return {
      projects: projects.map((p) => ({ id: p.id, name: p.name, syncedAt: p.fileRoomSyncedAt || null })),
      categories: DEFAULT_CATEGORIES,
      files: scoped.map((f) => this.hydrate(f)),
      folders: (projectId ? rawFolders.filter((f) => Number(f.projectId) === projectId) : rawFolders)
        .map((f) => ({ ...f, path: Array.isArray(f.path) ? f.path : [] })),
    };
  }

  /**
   * The tree without the files: projects, categories, folders, how many files
   * each folder holds directly (counts[projectId][folder path joined by '>']),
   * and the totals. The files themselves come a page at a time (filesPage).
   */
  /** The build set: which top-level folders the project's Plan & File Room shows (Oct 30 sync). */
  async setBuildSet(projectId: number, folders: unknown) {
    const p = await this.projects.findOneBy({ id: projectId });
    if (!p) throw new NotFoundException('Project not found');
    const list = [...new Set((Array.isArray(folders) ? folders : []).map((f) => String(f).trim()).filter(Boolean))].slice(0, 50);
    await this.projects.update({ id: projectId }, { buildSetFolders: list.length ? list : null } as any);
    return { projectId, buildSet: list };
  }
  /** Nov 17: a new file's tag -- Client inside the build set (the drawings the client sees), Internal elsewhere. */
  async defaultAccess(projectId: number, folderPath: string[] | null | undefined): Promise<string> {
    const top = String((folderPath || [])[0] || '').trim().toLowerCase();
    if (!top) return 'internal';
    const set = (await Promise.resolve().then(() => this.buildSetOf(projectId)).catch(() => [] as string[])).map((f) => f.trim().toLowerCase());
    return set.includes(top) ? 'client' : 'internal';
  }

  /** Nov 17: tag files Internal / Client / External (staff). Nov 27: any combination of them. */
  async setAccess(ids: string[], given: string | string[]) {
    let access: string;
    try { access = encodeAudience(given); } catch (e) { throw new BadRequestException((e as Error).message); }
    const list = [...new Set((ids || []).map(String))].slice(0, 500);
    if (!list.length) throw new BadRequestException('Pick at least one file.');
    const rows = await this.files.findBy(list.map((id) => ({ id })));
    for (const f of rows) f.access = access;
    await this.files.save(rows);
    return { updated: rows.length, access, projectIds: [...new Set(rows.map((f) => f.projectId))] };
  }

  /**
   * Nov 17, before the tags hide anything: files not tagged yet count as
   * Internal, so clients would lose the drawings they see today. This lists the
   * untagged files in each project's build set; apply tags them Client.
   */
  async buildSetTagPlan(apply = false) {
    const [files, projects] = await Promise.all([
      this.files.find({ select: { id: true, projectId: true, folderPath: true, access: true, name: true } as any }),
      this.projects.find({ select: { id: true, name: true, buildSetFolders: true } as any }),
    ]);
    const plan: { projectId: number; project: string; files: number; ids: string[] }[] = [];
    for (const p of projects) {
      const set = (Array.isArray(p.buildSetFolders) ? p.buildSetFolders : []).map((f: string) => f.trim().toLowerCase());
      if (!set.length) continue;
      const ids = files.filter((f) => f.projectId === p.id && !f.access && set.includes(String((f.folderPath || [])[0] || '').trim().toLowerCase())).map((f) => f.id);
      if (ids.length) plan.push({ projectId: p.id, project: p.name, files: ids.length, ids });
    }
    const untagged = files.filter((f) => !f.access).length;
    if (apply) for (const row of plan) for (let i = 0; i < row.ids.length; i += 200) await this.files.update(row.ids.slice(i, i + 200), { access: 'client' } as any);
    return { applied: apply, untagged, toClient: plan.reduce((n, r) => n + r.files, 0), projects: plan.map(({ ids: _ids, ...r }) => r) };
  }

  async buildSetOf(projectId: number): Promise<string[]> {
    const p = await this.projects.findOne({ where: { id: projectId }, select: { id: true, buildSetFolders: true } as any });
    return Array.isArray(p?.buildSetFolders) ? p!.buildSetFolders : [];
  }

  async tree(ok: (projectId: unknown, path?: string[] | null, fileAccess?: string | null) => boolean = () => true) {
    const [rows, rawFolders, projects] = await Promise.all([
      this.files.find({ select: { id: true, projectId: true, folderPath: true, size: true, updatedAt: true, access: true } }),
      this.folders.find(),
      this.projects.find({ select: { id: true, name: true, fileRoomSyncedAt: true, buildSetFolders: true } }),
    ]);
    const counts: Record<string, Record<string, number>> = {};
    const week = Date.now() - 7 * 864e5;
    let total = 0, recent = 0, bytes = 0;
    for (const f of rows) {
      if (!ok(f.projectId, f.folderPath, f.access ?? null)) continue;
      const key = (Array.isArray(f.folderPath) ? f.folderPath : []).join('>');
      const byFolder = (counts[String(f.projectId)] ||= {});
      byFolder[key] = (byFolder[key] || 0) + 1;
      total++;
      bytes += Number(f.size) || 0;
      if (Date.parse(f.updatedAt || '') > week) recent++;
    }
    return {
      projects: projects.filter((p) => ok(p.id)).map((p) => ({ id: p.id, name: p.name, syncedAt: p.fileRoomSyncedAt || null, buildSet: Array.isArray(p.buildSetFolders) ? p.buildSetFolders : [] })),
      categories: DEFAULT_CATEGORIES,
      folders: rawFolders.filter((f) => ok(f.projectId, f.path)).map((f) => ({ ...f, path: Array.isArray(f.path) ? f.path : [] })),
      counts,
      totals: { total, recent, bytes },
    };
  }

  /**
   * One page of files: a folder's (projectId + path), or every project's
   * (no projectId -- "All Files"), with the name search, latest-only and sort.
   */
  async filesPage(q: Record<string, string>, ok: (projectId: unknown, path?: string[] | null, fileAccess?: string | null) => boolean = () => true, opts: { manage?: boolean } = { manage: true }) {
    const pid = Number(q.projectId);
    const rows = await this.files.find({ where: Number.isFinite(pid) && pid > 0 ? { projectId: pid } : {} });
    const folder = q.path === undefined ? null : String(q.path);
    const text = String(q.q || '').trim().toLowerCase();
    // Nov 27: each file's drawing-set tab, worked out here (the build set per project, and the files linked as pending sets).
    const sets = new Map<number, string[]>();
    for (const p of await this.projects.find({ select: { id: true, buildSetFolders: true } as any })) sets.set(p.id, Array.isArray(p.buildSetFolders) ? p.buildSetFolders : []);
    const pendingIds = new Set(rows.flatMap((f) => (Array.isArray(f.pendingSetIds) ? f.pendingSetIds : []).map(String)));
    const tabbed = rows
      .filter((f) => ok(f.projectId, f.folderPath, f.access ?? null))
      .map((f) => this.hydrate(f))
      .map((f) => ({ ...f, drawingTab: drawingTab(f, { buildSet: sets.get(Number(f.projectId)) || [], pendingIds }) }))
      .filter((f) => folder === null || (f.folderPath || []).join('>') === folder)
      .filter((f) => q.latest !== '1' || f.isLatest !== false)
      .filter((f) => !text || f.name.toLowerCase().includes(text));
    // People who don't manage the File Room work from the approved set: a newer revision of a
    // document that already has an approved one is hidden from them. Drawings never approved
    // (and other files) stay visible as before, so nothing they see today disappears.
    const approvedGroups = new Set(rows.filter((f) => f.approvedAt).map((f) => f.groupId || f.id));
    const visible = opts.manage ? tabbed : tabbed.filter((f) => !(f.drawingTab === 'review' && approvedGroups.has(f.groupId || f.id)));
    const counts = tabCounts(visible.map((f) => f.drawingTab));
    const allowedTabs: DrawingTab[] = opts.manage ? [...DRAWING_TABS] : DRAWING_TABS.filter((t) => FIELD_TABS.includes(t) || counts[t] > 0);
    const tab = allowedTabs.includes(q.tab as DrawingTab) ? (q.tab as DrawingTab) : null;
    const list = visible
      .filter((f) => !tab || f.drawingTab === tab)
      // By name (A-Z / Z-A) or, with sort=date, by when it last changed (newest first with dir=desc) (Nov 3 sync).
      .sort((a, b) => {
        const by = q.sort === 'date' ? String(a.updatedAt || '').localeCompare(String(b.updatedAt || '')) || a.name.localeCompare(b.name) : a.name.localeCompare(b.name, undefined, { numeric: true });
        return q.dir === 'desc' ? -by : by;
      });
    const tabCountsOut: Partial<Record<DrawingTab, number>> = {};
    for (const t of allowedTabs) tabCountsOut[t] = counts[t];
    return { ...pageOf(list, pageArgs(q.page, q.size)), tab, tabs: allowedTabs, tabCounts: tabCountsOut };
  }

  /** One file, with every revision of it -- for its details panel or a link to it. */
  async fileWithVersions(id: string) {
    const f = await this.files.findOneBy({ id });
    if (!f) throw new NotFoundException('File not found');
    const versions = f.groupId ? await this.files.find({ where: { groupId: f.groupId } }) : [f];
    return { file: this.hydrate(f), versions: versions.map((v) => this.hydrate(v)) };
  }

  private async projectName(projectId: number): Promise<string> {
    const project = await this.projects.findOneBy({ id: projectId });
    return project?.name || `Project ${projectId}`;
  }

  private assertAllowed(name: string) {
    const lower = (name || '').toLowerCase();
    const ext = lower.slice(lower.lastIndexOf('.'));
    if (BLOCKED_EXTENSIONS.includes(ext)) {
      throw new BadRequestException(`Files of type ${ext} can't be stored here.`);
    }
  }

  // ---------------------------------------------------------------- uploads

  /**
   * Store files in Drive under `Origami File Room / <project> / <path…>` and
   * record them.
   *
   * Uploading a name that already exists in the same folder is treated as a new
   * revision rather than a duplicate: the two share a version group and the new
   * one becomes latest.
   */
  /**
   * Drive as the backup of record (Oct 30 sync): a finished document -- a
   * signed contract, the Project Program as sent -- filed as a PDF in the
   * project's "Backups of record" folder, numbered REV1, REV2... by name.
   */
  async saveBackupOfRecord(projectId: number, docName: string, pdf: Buffer, actor: UploadActor) {
    const base = String(docName || 'Document').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 150);
    const inFolder = (await this.files.find({ where: { projectId } as any, select: { id: true, name: true, folderPath: true } as any }))
      .filter((f) => Array.isArray(f.folderPath) && f.folderPath.length === 1 && f.folderPath[0] === BACKUP_FOLDER);
    const rev = nextRev(inFolder.map((f) => f.name), base);
    const name = `${base} REV${rev}.pdf`;
    const [saved] = await this.upload(projectId, [BACKUP_FOLDER], [{ originalname: name, mimetype: 'application/pdf', size: pdf.length, buffer: pdf }], actor);
    return { id: (saved as any)?.id as string | undefined, name, rev };
  }

  async upload(
    projectId: number,
    folderPath: string[],
    incoming: Array<{ originalname: string; mimetype: string; size: number; buffer: Buffer }>,
    actor: UploadActor,
  ) {
    if (!incoming?.length) throw new BadRequestException('No files were uploaded.');
    if (!(await this.google.isConnected())) {
      throw new BadRequestException(
        'No Google account is connected, so files cannot be stored. Connect one under Settings -> Integrations -> Google Workspace.',
      );
    }
    if (incoming.length > MAX_FILES_PER_UPLOAD) {
      throw new BadRequestException(`At most ${MAX_FILES_PER_UPLOAD} files at a time.`);
    }

    const name = await this.projectName(projectId);
    const parentId = await this.google.folderForPath(DRIVE_ROOT, [name, ...folderPath]);
    const existing = (await this.files.find()).filter((f) => Number(f.projectId) === projectId);

    const saved: FileRoomFileEntity[] = [];
    for (const file of incoming) {
      this.assertAllowed(file.originalname);
      if (file.size > MAX_FILE_BYTES) {
        throw new BadRequestException(`${file.originalname} is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB.`);
      }

      // Photos are never revisions of each other (Nov 3 sync: phones name every photo "image.jpg", so the
      // older ones were hidden as old versions). A same-name photo gets "image (2).jpg" instead.
      const inFolder = existing.filter((f) => (f.folderPath ?? []).join('>') === folderPath.join('>'));
      const photo = isImageUpload(file);
      const fileName = photo ? freeName(file.originalname, inFolder.map((f) => f.name)) : file.originalname;

      const drive = await this.google.uploadDriveFile({
        name: fileName,
        mimeType: file.mimetype,
        buffer: file.buffer,
        parentId,
      });
      const row = await this.record(projectId, folderPath, { originalname: file.originalname, mimetype: file.mimetype, size: file.size }, fileName, photo, drive, actor, inFolder);
      saved.push(row);
      existing.push(row);
      this.log.log(`Stored ${fileName} in ${[name, ...folderPath].join('/')}`);
    }
    // Make the thumbnails now rather than at the next background round.
    void this.previews?.tick().catch(() => undefined);
    return saved.map((f) => this.hydrate(f));
  }

  /** The File Room row for a file now in Drive: a new revision of a same-named document, or a new file. */
  private async record(projectId: number, folderPath: string[], file: { originalname: string; mimetype: string; size: number }, fileName: string, photo: boolean,
    drive: { id: string; size?: string | number; mimeType?: string }, actor: UploadActor, inFolder: FileRoomFileEntity[]) {
    // Same name, same folder → a new revision of that document.
    const sibling = photo ? undefined : inFolder.find((f) => f.name === file.originalname);
    const groupId = sibling ? sibling.groupId || subId('grp') : null;
    if (sibling && groupId) {
      await this.files.update({ groupId }, { isLatest: false });
      if (!sibling.groupId) await this.files.update({ id: sibling.id }, { groupId, isLatest: false });
    }
    const row = this.files.create({
      id: subId('fr'),
      projectId,
      folderPath,
      // Nov 17: a new revision keeps its document's tag; otherwise the build set is for the client, the rest internal.
      access: sibling?.access ?? (await this.defaultAccess(projectId, folderPath)),
      name: fileName,
      ext: extOf(fileName),
      size: drive.size ? Number(drive.size) : file.size,
      mimeType: drive.mimeType || file.mimetype,
      driveId: drive.id,
      uploadedBy: actor.name,
      uploadedById: actor.id,
      updatedAt: new Date().toISOString(),
      groupId: groupId ?? undefined,
      isLatest: true,
      previewState: 'pending',
    } as Partial<FileRoomFileEntity>);
    return this.files.save(row);
  }

  // ---------------------------------------------------------------- Dec 4: large files, a piece at a time
  /**
   * Edward (Dec 4 sync): construction drawings of 230 MB+ failed. They now go
   * up in 8 MB pieces through a resumable Drive upload: no request holds the
   * whole file or runs long, and the browser shows progress as each piece lands.
   */
  private chunked = new Map<string, { id: string; session: string; projectId: number; folderPath: string[]; originalname: string; fileName: string; mimetype: string; size: number; photo: boolean; received: number; actorId?: string; at: number }>();

  async startChunked(projectId: number, folderPath: string[], f: { name: string; size: number; mimeType?: string }, actor: UploadActor) {
    if (!(await this.google.isConnected())) throw new BadRequestException('No Google account is connected, so files cannot be stored. Connect one under Settings -> Integrations -> Google Workspace.');
    const size = Number(f.size);
    if (!f.name || !Number.isFinite(size) || size <= 0) throw new BadRequestException('Pick a file to upload.');
    if (size > MAX_CHUNKED_BYTES) throw new BadRequestException(`${f.name} is larger than ${MAX_CHUNKED_BYTES / 1024 / 1024 / 1024} GB.`);
    this.assertAllowed(f.name);
    // Old sessions (a closed tab) are dropped after a day.
    for (const [k, v] of this.chunked) if (Date.now() - v.at > 864e5) this.chunked.delete(k);
    const name = await this.projectName(projectId);
    const parentId = await this.google.folderForPath(DRIVE_ROOT, [name, ...folderPath]);
    const inFolder = (await this.files.find()).filter((x) => Number(x.projectId) === projectId && (x.folderPath ?? []).join('>') === folderPath.join('>'));
    const mimetype = f.mimeType || 'application/octet-stream';
    const photo = isImageUpload({ originalname: f.name, mimetype });
    const fileName = photo ? freeName(f.name, inFolder.map((x) => x.name)) : f.name;
    const session = await this.google.startResumable({ name: fileName, mimeType: mimetype, size, parentId });
    const id = subId('up');
    this.chunked.set(id, { id, session, projectId, folderPath, originalname: f.name, fileName, mimetype, size, photo, received: 0, actorId: actor.id, at: Date.now() });
    return { id, chunkSize: CHUNK_BYTES, fileName };
  }

  /** One piece, in order. The last one stores the file and returns it. */
  async putChunk(id: string, offset: number, chunk: Buffer, actor: UploadActor) {
    const up = this.chunked.get(id);
    if (!up) throw new NotFoundException('That upload has expired — start it again.');
    if (up.actorId && actor.id && up.actorId !== actor.id) throw new BadRequestException('That upload belongs to someone else.');
    if (!chunk?.length) throw new BadRequestException('Nothing was sent.');
    if (offset !== up.received) return { done: false, received: up.received }; // the browser resends from here
    if (offset + chunk.length > up.size) throw new BadRequestException('More was sent than the file holds.');
    const r = await this.google.putResumableChunk(up.session, chunk, offset, up.size);
    up.at = Date.now();
    if (!r.done) { up.received = r.received || offset + chunk.length; return { done: false, received: up.received }; }
    this.chunked.delete(id);
    const inFolder = (await this.files.find()).filter((x) => Number(x.projectId) === up.projectId && (x.folderPath ?? []).join('>') === up.folderPath.join('>'));
    const row = await this.record(up.projectId, up.folderPath, { originalname: up.originalname, mimetype: up.mimetype, size: up.size }, up.fileName, up.photo, r.file, actor, inFolder);
    this.log.log(`Stored ${up.fileName} (${Math.round(up.size / 1048576)} MB, in pieces)`);
    void this.previews?.tick().catch(() => undefined);
    return { done: true, received: up.size, file: this.hydrate(row) };
  }

  chunkedProject(id: string) { const up = this.chunked.get(id); return up ? { projectId: up.projectId, folderPath: up.folderPath } : null; }

  // ------------------------------------------------------------------ files

  private async load(id: string) {
    const file = await this.files.findOneBy({ id });
    if (!file) throw new NotFoundException('File not found');
    return file;
  }

  /** A file's thumbnail or preview bytes (WebP), once made. */
  async small(id: string, which: 'thumb' | 'preview') {
    const file = await this.load(id);
    if (!this.previews) throw new NotFoundException('No small copy yet.');
    return { file: this.hydrate(file), body: await this.previews.variant(file, which) };
  }

  /** Stream a file's bytes; the record is resolved first, never a bare Drive id. */
  async content(id: string, thumb = false, size?: number) {
    const file = await this.load(id);
    if (!file.driveId) throw new NotFoundException('File has no stored content');
    const stream = await this.google.downloadDriveFile(file.driveId, thumb, size);
    return { file: this.hydrate(file), ...stream };
  }

  /**
   * Something the browser can show: images, PDFs and text as they are; Office
   * and Google documents as a PDF made by Drive. Null when there's no preview.
   */
  async preview(id: string) {
    const file = await this.load(id);
    if (!file.driveId) throw new NotFoundException('File has no stored content');
    const mime = file.mimeType || '';
    if (/^image\//.test(mime) || mime === 'application/pdf' || mime === 'text/plain') {
      return { file: this.hydrate(file), ...(await this.google.downloadDriveFile(file.driveId)), pdf: null as Buffer | null };
    }
    const pdf = await this.google.previewPdf(file.driveId, mime, file.name);
    return { file: this.hydrate(file), body: null, mimeType: 'application/pdf', pdf };
  }

  /**
   * Move a file (and its other revisions) to another folder of the same
   * project -- in Drive too, so the next sync doesn't put it back.
   */
  async move(id: string, folderPath: string[]) {
    const file = await this.load(id);
    const path = (Array.isArray(folderPath) ? folderPath : []).map((s) => String(s).trim()).filter(Boolean);
    const projectId = Number(file.projectId);
    const group = file.groupId
      ? (await this.files.find()).filter((f) => f.groupId === file.groupId && Number(f.projectId) === projectId)
      : [file];
    const folderId = await this.google.folderForPath(DRIVE_ROOT, [await this.projectName(projectId), ...path]);
    for (const f of group) {
      if (f.driveId) await this.google.updateDriveFile(f.driveId, { folderId });
      f.folderPath = path;
      f.updatedAt = new Date().toISOString();
      await this.files.save(f);
    }
    // Make sure the destination shows as a folder even if it was only just made.
    for (let i = 1; i <= path.length; i++) await this.createFolder(projectId, path.slice(0, i - 1), path[i - 1]);
    return this.hydrate(await this.load(id));
  }

  /** Rename and/or set the notes; whichever field is supplied is applied. */
  async update(id: string, patch: { name?: string; notes?: string }) {
    const file = await this.load(id);
    if (patch.name !== undefined) {
      const clean = patch.name.trim();
      if (!clean) throw new BadRequestException('A name is required.');
      this.assertAllowed(clean);
      // Rename in Drive as well, or the next sync would bring the old name back.
      if (file.driveId && clean !== file.name) await this.google.updateDriveFile(file.driveId, { name: clean });
      file.name = clean;
      file.ext = extOf(clean);
    }
    if (patch.notes !== undefined) file.notes = patch.notes;
    file.updatedAt = new Date().toISOString();
    return this.hydrate(await this.files.save(file));
  }

  /** Promote an older revision — only one file in a group is latest at a time. */
  async markLatest(id: string) {
    const file = await this.load(id);
    if (!file.groupId) {
      file.isLatest = true;
      return this.hydrate(await this.files.save(file));
    }
    await this.files.update({ groupId: file.groupId }, { isLatest: false });
    await this.files.update({ id }, { isLatest: true });
    return this.hydrate(await this.load(id));
  }

  async remove(id: string) {
    const file = await this.files.findOneBy({ id });
    if (!file) return { id, deleted: true };
    if (file.driveId) {
      try { await this.google.trashDriveFile(file.driveId); }
      catch (err) { this.log.warn(`Could not trash ${file.driveId}: ${(err as Error).message}`); }
    }
    await this.files.remove(file);
    await this.previews?.forget(file).catch(() => undefined);
    // Losing the latest revision promotes the next most recent in its group.
    if (file.groupId && file.isLatest !== false) {
      const rest = (await this.files.find()).filter((f) => f.groupId === file.groupId);
      const next = rest.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
      if (next) await this.files.update({ id: next.id }, { isLatest: true });
    }
    return { id, deleted: true };
  }

  // ------------------------------------------------------------- share/email

  /** A link anyone can open — the caller warns the user before offering it. */
  async shareLink(id: string) {
    const file = await this.load(id);
    if (!file.driveId) throw new BadRequestException('That file has no stored content to share.');
    const url = await this.google.shareLink(file.driveId);
    return { url, name: file.name };
  }

  /** Email the file as a link rather than an attachment, so size never bites. */
  async email(id: string, to: string, note: string, actor: UploadActor) {
    const file = await this.load(id);
    to = recipients(to);
    const { url: driveUrl } = await this.shareLink(id);
    const shareId = subId('frs');
    const url = await this.emailLink(driveUrl, { shareId, to, projectId: Number(file.projectId) || null, name: file.name });
    const project = await this.projectName(Number(file.projectId));
    const html = `
      <p>${actor.name} shared a file with you from the Origami File Room.</p>
      <p><strong>${file.name}</strong><br/>${project}${(file.folderPath ?? []).length ? ' &middot; ' + (file.folderPath ?? []).join(' / ') : ''}</p>
      ${note?.trim() ? `<p>${escapeText(note)}</p>` : ''}
      <p><a href="${url}">Open ${file.name}</a></p>
      <p style="color:#7E9B93;font-size:12px;">Anyone with this link can view the file.</p>`;
    await this.google.sendMail({ to, subject: `${file.name} — shared from Origami`, html });
    await this.logShare([file], to, note, actor, shareId);
    return { sent: true, to, url: driveUrl };
  }

  /** View links for several files at once. */
  async shareMany(ids: string[]) {
    const out: { id: string; name: string; url: string }[] = [];
    for (const id of uniqueIds(ids)) out.push({ id, ...(await this.shareLink(id)) });
    return out;
  }

  /** Several files in one email, each as a view link. */
  async emailMany(ids: string[], to: string, note: string, actor: UploadActor) {
    to = recipients(to);
    const links = await this.shareMany(ids);
    if (!links.length) throw new BadRequestException('Pick at least one file.');
    if (links.length === 1) return this.email(links[0].id, to, note, actor);
    const files = await Promise.all(links.map((l) => this.load(l.id)));
    const shareId = subId('frs');
    for (const [i, l] of links.entries()) l.url = await this.emailLink(l.url, { shareId, to, projectId: Number(files[i].projectId) || null, name: l.name });
    const projects = Array.from(new Set(await Promise.all(files.map((f) => this.projectName(Number(f.projectId))))));
    const html = `
      <p>${actor.name} shared ${links.length} files with you from the Origami File Room${projects.length === 1 ? ` (${escapeText(projects[0])})` : ''}.</p>
      ${note?.trim() ? `<p>${escapeText(note)}</p>` : ''}
      <ul>${links.map((l) => `<li style="margin-bottom:6px;"><a href="${l.url}">${escapeText(l.name)}</a></li>`).join('')}</ul>
      <p style="color:#7E9B93;font-size:12px;">Anyone with these links can view the files.</p>`;
    await this.google.sendMail({ to, subject: `${links.length} files — shared from Origami`, html });
    await this.logShare(files, to, note, actor, shareId);
    return { sent: true, to, count: links.length };
  }

  private async logShare(files: FileRoomFileEntity[], to: string, note: string, actor: UploadActor, id = subId('frs')) {
    const projectIds = Array.from(new Set(files.map((f) => Number(f.projectId))));
    await this.shares.save(this.shares.create({
      id,
      projectId: projectIds.length === 1 ? projectIds[0] : null,
      files: files.map((f) => ({ id: f.id, name: f.name, folderPath: f.folderPath ?? [] })),
      to, note: note?.trim() || null, sentById: actor.id, sentByName: actor.name || 'Someone', sentAt: new Date().toISOString(),
    } as Partial<FileRoomShareEntity>)).catch((e) => this.log.warn(`Could not record the share: ${e?.message}`));
  }

  /** Files emailed from the File Room, newest first -- for a project, or for one file. */
  async shareHistory(opts: { projectId?: number; fileId?: string }) {
    const rows = (await this.shares.find())
      .filter((s) => (opts.projectId ? Number(s.projectId) === opts.projectId : true))
      .filter((s) => (opts.fileId ? (s.files || []).some((f) => f.id === opts.fileId) : true));
    const list = rows.sort((a, b) => String(b.sentAt).localeCompare(String(a.sentAt))).slice(0, 500);
    // When each share was opened (Oct 27 backlog item 12) -- shares sent before tracking have none.
    const opened = this.tracking ? await this.tracking.summary('share', list.map((s) => s.id)).catch(() => ({} as Record<string, OpenSummary>)) : {};
    return list.map((s) => ({ ...s, opened: opened[s.id] || null }));
  }

  /** Move several files (each with its versions) into one folder. */
  async moveMany(ids: string[], folderPath: string[]) {
    const target = (Array.isArray(folderPath) ? folderPath : []).map((s) => String(s).trim()).filter(Boolean).join('>');
    let moved = 0;
    const done = new Set<string>();
    for (const id of uniqueIds(ids)) {
      if (done.has(id)) continue;
      const file = await this.load(id);
      if ((file.folderPath ?? []).join('>') === target) continue;
      await this.move(id, folderPath);
      moved++;
      if (file.groupId) (await this.files.find()).filter((f) => f.groupId === file.groupId).forEach((f) => done.add(f.id));
    }
    return { moved };
  }

  // ----------------------------------------------------------------- sync

  /**
   * Reconcile with Drive so anything dropped straight into the project's folder
   * turns up here too.
   *
   * Drive is treated as the source of truth for what exists: files are matched
   * by Drive id, new ones are recorded with the folder path they were found in,
   * renames and size changes are picked up, and records whose file has gone are
   * dropped. Empty folders found in Drive are recorded so they don't vanish.
   */
  async sync(projectId: number) {
    if (!(await this.google.isConnected())) {
      throw new BadRequestException('No Google account is connected.');
    }
    const projectFolder = await this.google.folderForPath(DRIVE_ROOT, [await this.projectName(projectId)]);

    const seenDriveIds = new Set<string>();
    const known = (await this.files.find()).filter((f) => Number(f.projectId) === projectId);
    const byDriveId = new Map(known.filter((f) => f.driveId).map((f) => [f.driveId, f]));
    let added = 0, updated = 0, removed = 0, folders = 0;

    const walk = async (folderId: string, path: string[]) => {
      const children = await this.google.listChildren(folderId);
      for (const child of children) {
        if (GoogleService.isFolder(child)) {
          folders++;
          await this.createFolder(projectId, path, child.name);
          await walk(child.id, [...path, child.name]);
          continue;
        }
        seenDriveIds.add(child.id);
        const existing = byDriveId.get(child.id);
        const size = Number(child.size) || 0;
        if (existing) {
          const moved = pathOf(existing) !== path.join('>');
          if (existing.name !== child.name || Number(existing.size) !== size || moved) {
            existing.name = child.name;
            existing.ext = extOf(child.name);
            existing.size = size;
            existing.mimeType = child.mimeType;
            existing.folderPath = path;
            existing.updatedAt = child.modifiedTime || existing.updatedAt;
            // Changed in Drive: its small copies are redone.
            if (Number(existing.size) !== size || existing.mimeType !== child.mimeType) { existing.previewState = 'pending'; existing.previewTries = 0; existing.previewAt = null; }
            await this.files.save(existing);
            updated++;
          }
        } else {
          await this.files.save(this.files.create({
            id: subId('fr'),
            projectId,
            folderPath: path,
            access: await this.defaultAccess(projectId, path),
            name: child.name,
            ext: extOf(child.name),
            size,
            mimeType: child.mimeType,
            driveId: child.id,
            uploadedBy: 'Google Drive',
            updatedAt: child.modifiedTime || new Date().toISOString(),
            isLatest: true,
            previewState: 'pending',
          } as Partial<FileRoomFileEntity>));
          added++;
        }
      }
    };

    await walk(projectFolder, []);

    // Anything we knew about that Drive no longer has was deleted there.
    for (const file of known) {
      if (!file.driveId || seenDriveIds.has(file.driveId)) continue;
      await this.files.remove(file);
      removed++;
    }

    // New projects get the standard folders the first time they're synced.
    const project = await this.projects.findOneBy({ id: projectId });
    if (project && !project.fileRoomSyncedAt) await this.applyTemplate(projectId).catch((e) => this.log.warn(`Folder template: ${e?.message}`));
    const syncedAt = new Date().toISOString();
    await this.projects.update({ id: projectId }, { fileRoomSyncedAt: syncedAt });
    this.log.log(`Drive sync for project ${projectId}: +${added} ~${updated} -${removed}, ${folders} folders`);
    return { added, updated, removed, folders, syncedAt };
  }

  // ---------------------------------------------------------------- folders

  async createFolder(projectId: number, path: string[], name: string) {
    const clean = (name || '').trim();
    if (!clean) throw new BadRequestException('A folder name is required.');
    const full = [...path, clean];
    const existing = (await this.folders.find()).find(
      (f) => Number(f.projectId) === projectId && (f.path ?? []).join('>') === full.join('>'),
    );
    if (existing) return existing;
    return this.folders.save(
      this.folders.create({
        id: subId('frf'),
        projectId,
        path: full,
        name: clean,
        createdAt: new Date().toISOString(),
      } as Partial<FileRoomFolderEntity>),
    );
  }

  /** Removing a folder is refused while anything still lives inside it. */
  async removeFolder(id: string) {
    const folder = await this.folders.findOneBy({ id });
    if (!folder) return { id, deleted: true };
    const prefix = (folder.path ?? []).join('>');
    const held = (await this.files.find()).filter(
      (f) => Number(f.projectId) === Number(folder.projectId) && (f.folderPath ?? []).join('>').startsWith(prefix),
    );
    if (held.length) {
      throw new BadRequestException(`"${folder.name}" still holds ${held.length} file(s). Move or delete them first.`);
    }
    await this.folders.remove(folder);
    return { id, deleted: true };
  }
}
