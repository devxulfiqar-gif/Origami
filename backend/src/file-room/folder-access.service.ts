import { fileAccessOk } from './folder-access';
import { BadRequestException, ForbiddenException, Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { SessionClaims } from '../auth/crypto.util';
import { ProjectAccessService } from '../auth/project-access.service';
import { FileRoomFolderAccessEntity, PersonEntity, UserEntity } from '../database/entities';
import { PORTAL_ROLE } from '../auth/guards/roles.decorator';
import { newId } from '../manpower/workforce.util';
import { fileBlock, folderOpen, type FolderRule, type Viewer } from './folder-access';

const AUDIENCES = ['everyone', 'internal', 'picked'];

/** Restricted folders (Nov 13): the rules, and the check every File Room read goes through. */
@Injectable()
export class FolderAccessService {
  constructor(
    @InjectRepository(FileRoomFolderAccessEntity) private readonly rules: Repository<FileRoomFolderAccessEntity>,
    @InjectRepository(PersonEntity) private readonly people: Repository<PersonEntity>,
    private readonly access: ProjectAccessService,
    @Optional() @InjectRepository(UserEntity) private readonly users?: Repository<UserEntity>,
  ) {}

  private cache: { at: number; rows: FolderRule[] } | null = null;
  private async all(): Promise<FolderRule[]> {
    if (this.cache && Date.now() - this.cache.at < 10_000) return this.cache.rows;
    const rows = (await this.rules.find()).map((r) => ({ projectId: r.projectId, path: r.path || [], audience: r.audience, people: r.people }));
    this.cache = { at: Date.now(), rows };
    return rows;
  }

  /** Administrators and File Room managers see every folder. */
  async isManager(claims: SessionClaims | null) {
    if (!claims) return false;
    if (claims.roleKey === 'admin') return true;
    const perms = await this.access.permissions(claims);
    return !!(perms?.planroom?.manage || perms?.allfiles?.manage);
  }

  async viewer(claims: SessionClaims | null): Promise<Viewer> {
    if (!claims) return { sub: '', roleKey: '', staff: false, companies: [], manager: false };
    const email = String(claims.email || '').trim().toLowerCase();
    const mine = (await this.people.find({ select: { id: true, userId: true, email: true, company: true } as any }))
      .filter((p) => (p.userId && p.userId === claims.sub) || (!!email && String(p.email || '').trim().toLowerCase() === email));
    return { sub: claims.sub, roleKey: claims.roleKey, tier: claims.tier, staff: this.access.isStaff(claims), companies: mine.map((p) => String(p.company || '').trim().toLowerCase()).filter(Boolean), manager: await this.isManager(claims) };
  }

  /** (projectId, folder path) -> may this caller open it? Built once per request. */
  /**
   * (projectId, folder path, file tag) -> may this caller open it? Built once per request.
   * Pass the third argument for a file (its tag, null when untagged = internal); leave it out for a folder.
   */
  async gate(claims: SessionClaims | null): Promise<(projectId: unknown, path?: string[] | null, fileAccess?: string | null) => boolean> {
    const rules = await this.all();
    const staff = this.access.isStaff(claims);
    // Staff with no restricted folders anywhere: nothing to check.
    if (!rules.length && staff) return () => true;
    const v = await this.viewer(claims);
    return (projectId, path, ...file: (string | null | undefined)[]) =>
      (file.length === 0 || fileAccessOk(v, file[0])) && (!rules.length || folderOpen(rules, v, Number(projectId), path));
  }

  /** One file: "not found" if its folder is kept from this caller. */
  async assertFile(claims: SessionClaims | null, file: { projectId: number; folderPath?: string[] | null; access?: string | null }) {
    const g = await this.gate(claims);
    // A whole file row carries its tag (null = internal); a bare folder check doesn't.
    if (!('access' in file ? g(file.projectId, file.folderPath, file.access ?? null) : g(file.projectId, file.folderPath))) throw new ForbiddenException('This file is in a folder you don’t have access to.');
  }

  /** Every restricted folder of a project (for the 🔒 in the tree). Names only for managers. */
  async list(projectId: number, claims: SessionClaims | null) {
    const rows = await this.rules.find({ where: { projectId } });
    const manager = await this.isManager(claims);
    return rows.map((r) => ({ path: r.path, pathKey: r.pathKey, audience: r.audience, people: manager ? r.people : null, updatedBy: manager ? r.updatedBy : null }));
  }

  /** Set who may open a folder: everyone (removes the rule), staff only, or picked people / roles / companies. */
  async set(projectId: number, dto: { path?: unknown; audience?: string; people?: unknown }, actor: { name: string }) {
    const path = Array.isArray(dto?.path) ? dto.path.map((x) => String(x).trim()).filter(Boolean) : [];
    if (!path.length) throw new BadRequestException('Pick a folder.');
    const audience = String(dto?.audience || '');
    if (!AUDIENCES.includes(audience)) throw new BadRequestException('Everyone, Internal only, or picked people.');
    const pathKey = path.join('>');
    const existing = await this.rules.findOne({ where: { projectId, pathKey } });
    this.cache = null;
    if (audience === 'everyone') { if (existing) await this.rules.remove(existing); return { projectId, path, audience }; }
    const people = audience === 'picked'
      ? (Array.isArray(dto.people) ? dto.people : []).map((p: any) => ({ type: ['user', 'role', 'company'].includes(p?.type) ? p.type : 'user', id: String(p?.id || '').trim().slice(0, 200), name: String(p?.name || p?.id || '').trim().slice(0, 200) })).filter((p: any) => p.id).slice(0, 200)
      : null;
    if (audience === 'picked' && !people!.length) throw new BadRequestException('Pick who may open it.');
    const row = existing || this.rules.create({ id: newId('FRA'), projectId, pathKey, path });
    Object.assign(row, { path, audience, people, updatedAt: new Date().toISOString(), updatedBy: actor.name });
    await this.rules.save(row);
    return { projectId, path, audience, people };
  }

  /**
   * Dec 10 (HOM Café, External Superintendent): every active account, and
   * whether it can see this file -- with what's in the way when it can't.
   */
  async whoCanSee(file: { projectId: number; folderPath?: string[] | null; access?: string | null }) {
    const [users, people, rules] = await Promise.all([this.users?.find() ?? [], this.people.find({ select: { id: true, userId: true, email: true, company: true } as any }), this.all()]);
    const out: { id: string; name: string; email: string; roleKey: string; tier: string; ok: boolean; reason: string | null }[] = [];
    for (const u of users) {
      if (u.status === 'suspended' || u.roleKey === PORTAL_ROLE) continue;
      const claims = { sub: u.id, email: u.email, name: u.name, roleKey: u.roleKey, tier: u.tier } as SessionClaims;
      const email = String(u.email || '').trim().toLowerCase();
      const mine = people.filter((p) => (p.userId && p.userId === u.id) || (!!email && String(p.email || '').trim().toLowerCase() === email));
      const v: Viewer = { sub: u.id, roleKey: u.roleKey, tier: u.tier, staff: this.access.isStaff(claims), companies: mine.map((p) => String(p.company || '').trim().toLowerCase()).filter(Boolean), manager: await this.isManager(claims) };
      let reason: string | null = null;
      if (v.staff && !(await this.access.canView(claims, 'planroom', 'allfiles', 'projects', 'pm', 'design'))) reason = 'Their role doesn’t include the File Room.';
      else reason = fileBlock(v, await this.access.canSee(claims, file.projectId), rules, file);
      out.push({ id: u.id, name: u.name, email: u.email, roleKey: u.roleKey, tier: u.tier, ok: !reason, reason });
    }
    return out.sort((a, b) => Number(a.tier === 'internal') - Number(b.tier === 'internal') || a.name.localeCompare(b.name));
  }
}
