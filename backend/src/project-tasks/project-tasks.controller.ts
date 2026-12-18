import { ArrayMaxSize, IsArray, IsString } from 'class-validator';
import { hiddenFrom } from '../database/task.types';
import {
  Controller, Get, Post, Put, Delete, Param, Query, Body, Headers, Res, UploadedFiles, UseInterceptors, ForbiddenException,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { Readable } from 'stream';
import { ProjectTasksService } from './project-tasks.service';
import { CreateProjectTaskDto, ReorderDto, UpdateProjectTaskDto } from './dto/create-project-task.dto';
import { AddCommentDto, AddLinkDto } from '../tasks/dto/update-task.dto';
import { AuthService } from '../auth/auth.service';
import { AttachmentsService, MAX_FILE_BYTES, MAX_FILES_PER_UPLOAD } from '../google/attachments.service';
import { assignedTo, scopeTasks, sharedWithTier } from '../database/viewer.util';
import { Claims } from '../auth/guards/claims.decorator';
import { Tiers } from '../auth/guards/roles.decorator';
import { ProjectAccessService } from '../auth/project-access.service';
import type { SessionClaims } from '../auth/crypto.util';
import { Perm } from '../auth/guards/perm.guard';

@Perm('projects', 'tasks', 'design', 'pm')
export class MergeTasksDto {
  @IsString() keepId!: string;
  @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) mergeIds!: string[];
}

@Controller('project-tasks')
export class ProjectTasksController {
  constructor(
    private readonly service: ProjectTasksService,
    private readonly auth: AuthService,
    private readonly attachments: AttachmentsService,
    private readonly access: ProjectAccessService,
  ) {}

  /**
   * Outside accounts (clients, consultants, guests) may only touch tasks on
   * projects they're linked to that are assigned to them; staff, anything.
   */
  private async mayTouch(id: string, claims: SessionClaims | null, read = false) {
    const task = await this.service.get(id);
    // Staff: any task on a project they may see (all of them, unless their access is "Assigned projects").
    if (this.access.isStaff(claims)) {
      if (!task.projectId) return;
      try { await this.access.assert(claims, task.projectId); return; } catch (e) {
        // Nov 27: a task given to you (or its parent) opens even on a project you aren't on.
        const parent = task.parentId ? await this.service.get(task.parentId).catch(() => null) : null;
        if (this.access.mine(claims, task as any) || (parent && this.access.mine(claims, parent as any))) return;
        throw e;
      }
    }
    await this.access.assert(claims, task.projectId);
    // Dec 10: reading a task ticked for their side (Client / External) on their project is fine; changing it stays with whoever it's assigned to.
    if (read && claims && !hiddenFrom((task as any).tags, claims.tier) && sharedWithTier((task as any).tags, claims.tier)) return;
    if (!claims || !assignedTo(task as any, claims)) throw new ForbiddenException('That task isn’t assigned to you.');
    // Internal / Financial stay with our own team (Oct 30 sync: board tasks have tags too).
    if (hiddenFrom((task as any).tags, claims.tier)) throw new ForbiddenException('That task isn’t shared with you.');
  }

  /**
   * `projectId` query param: absent = everything (every project + General
   * Tasks); the literal string "null" = General Tasks only; anything else =
   * that project's id.
   */
  private parseProjectId(raw?: string): number | null | undefined {
    if (raw === undefined) return undefined;
    if (raw === 'null' || raw === '') return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }

  @Get()
  async findAll(@Query('projectId') projectId?: string, @Query('slim') slim?: string, @Headers('authorization') auth?: string) {
    const claims = await this.auth.verify(auth);
    const pid = this.parseProjectId(projectId);
    // Staff see their own tasks on a project they aren't on (Nov 27); outside accounts stay to their projects.
    if (pid && !this.access.isStaff(claims)) await this.access.assert(claims, pid);
    // ?slim=1: without each task's comments and history (the board loads those when a task is opened).
    const rows = await this.service.findAll(pid, { slim: slim === '1' });
    // Dec 10: tasks ticked for an outside account's side show on the projects they're linked to.
    const allowed = await this.access.allowedIds(claims);
    const onProject = (t: any) => allowed === 'all' || (t.projectId != null && allowed.has(Number(t.projectId)));
    return scopeTasks(await this.access.filterOrMine(claims, rows as any[], (t: any) => t.projectId), claims, onProject);
  }

  @Get('board')
  async board(@Query('projectId') projectId?: string, @Query('slim') slim?: string, @Headers('authorization') auth?: string) {
    const pid = this.parseProjectId(projectId) ?? null;
    const claims = await this.auth.verify(auth);
    let onlyMine = false;
    if (pid) {
      try { await this.access.assert(claims, pid); } catch (e) {
        // Nov 27: a project you aren't on shows just your tasks on it (staff only).
        if (!this.access.isStaff(claims)) throw e;
        onlyMine = true;
      }
    } else if (!this.access.isStaff(claims)) return { sections: [], tasks: [] }; // the General Tasks board is internal
    const { sections, tasks } = await this.service.board(pid, { slim: slim === '1' });
    // The project was checked above: tasks ticked for an outside account's side show (Dec 10).
    if (!onlyMine) return { sections, tasks: scopeTasks(tasks, claims, () => true) };
    const mineIds = new Set(tasks.filter((t: any) => this.access.mine(claims, t)).map((t: any) => t.id));
    return { sections, onlyMine: true, tasks: scopeTasks(tasks.filter((t: any) => mineIds.has(t.id) || (t.parentId && mineIds.has(t.parentId))), claims) };
  }

  /** One page of a task's comments and history, newest first (?page=&size=, 20 a page). */
  @Get(':id/activity')
  async activity(@Param('id') id: string, @Query() q: Record<string, string>, @Claims() claims: SessionClaims | null) {
    await this.mayTouch(id, claims, true);
    const { projectId, page } = await this.service.activityPage(id, q);
    if (!this.access.isStaff(claims) && !projectId) throw new ForbiddenException('That task isn’t on one of your projects.');
    return page;
  }

  /** One task in full -- its comments and history -- for the drawer. */
  @Get(':id')
  async findOne(@Param('id') id: string, @Claims() claims: SessionClaims | null) {
    await this.mayTouch(id, claims, true);
    const task = await this.service.findOne(id);
    if (!this.access.isStaff(claims) && !task.projectId) throw new ForbiddenException('That task isn’t on one of your projects.');
    return task;
  }

  /**
   * Persist a manual card order for one section in a single request.
   * Declared before `:id` so "reorder" isn't captured as a task id.
   */
  @Tiers('internal')
  @Put('reorder')
  reorder(@Body() dto: ReorderDto) {
    return this.service.reorder(dto.sectionId, dto.ids ?? []);
  }

  /** Nov 17: merge duplicates into one task (staff; same board; history and files kept). Before `:id`. */
  @Tiers('internal')
  @Post('merge')
  async merge(@Body() dto: MergeTasksDto, @Headers('authorization') auth?: string, @Claims() claims?: SessionClaims | null) {
    for (const id of [dto.keepId, ...(dto.mergeIds || [])]) await this.mayTouch(id, claims ?? null);
    return this.service.merge(dto.keepId, dto.mergeIds || [], await this.auth.actor(auth));
  }

  @Tiers('internal')
  @Post()
  async create(@Body() dto: CreateProjectTaskDto, @Headers('authorization') auth?: string) {
    return this.service.create(dto, await this.auth.actor(auth));
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateProjectTaskDto, @Headers('authorization') auth?: string, @Claims() claims?: SessionClaims | null) {
    await this.mayTouch(id, claims ?? null);
    // The role rides along so only i-1 / i-2 change who a task is for (Nov 20).
    return this.service.update(id, dto, { ...(await this.auth.actor(auth)), roleKey: claims?.roleKey } as any);
  }

  /** Nov 27: move a task (and its subtasks) to another project -- admins and principals. */
  @Post(':id/move')
  async move(@Param('id') id: string, @Body() dto: { projectId?: number | null }, @Headers('authorization') auth?: string, @Claims() claims?: SessionClaims | null) {
    await this.mayTouch(id, claims ?? null);
    return this.service.move(id, dto?.projectId ?? null, { ...(await this.auth.actor(auth)), roleKey: claims?.roleKey } as any);
  }

  /** Nov 28 deck: off the Gantt, with the tasks linked to it re-linked ({ relink: { taskId: links } }). */
  @Tiers('internal')
  @Post(':id/deactivate')
  async deactivate(@Param('id') id: string, @Body() body: { relink?: Record<string, unknown> }, @Claims() claims?: SessionClaims | null) {
    await this.mayTouch(id, claims ?? null);
    return this.service.deactivate(id, body?.relink || {});
  }

  /** Back on the Gantt; the re-linked tasks get their original links again. */
  @Tiers('internal')
  @Post(':id/reactivate')
  async reactivate(@Param('id') id: string, @Claims() claims?: SessionClaims | null) {
    await this.mayTouch(id, claims ?? null);
    return this.service.reactivate(id);
  }

  /** Save pressed in the task editor: send the emails held on the task and its subtasks. */
  @Post(':id/notify')
  async notify(@Param('id') id: string, @Claims() claims?: SessionClaims | null) {
    await this.mayTouch(id, claims ?? null);
    return this.service.flushNotices(id);
  }

  /** Nov 27 (Weekly Sync): only from an opened task, with the reason -- kept in the audit trail. */
  @Tiers('internal')
  @Delete(':id')
  remove(@Param('id') id: string, @Body() body?: { reason?: string }, @Query('reason') q?: string) {
    return this.service.remove(id, body?.reason ?? q);
  }

  // ------------------------------------------------------------- attachments

  @Post(':id/attachments')
  @UseInterceptors(FilesInterceptor('files', MAX_FILES_PER_UPLOAD, { limits: { fileSize: MAX_FILE_BYTES } }))
  async upload(@Param('id') id: string, @UploadedFiles() files: any[], @Headers('authorization') auth?: string, @Claims() claims?: SessionClaims | null) {
    await this.mayTouch(id, claims ?? null);
    return this.service.addAttachments(id, files, await this.auth.requireActor(auth));
  }

  @Post(':id/attachments/link')
  async link(@Param('id') id: string, @Body() dto: AddLinkDto, @Headers('authorization') auth?: string, @Claims() claims?: SessionClaims | null) {
    await this.mayTouch(id, claims ?? null);
    return this.service.addLink(id, dto.name ?? '', dto.url, await this.auth.actor(auth));
  }

  @Delete(':id/attachments/:attId')
  async removeAttachment(@Param('id') id: string, @Param('attId') attId: string, @Headers('authorization') auth?: string, @Claims() claims?: SessionClaims | null) {
    await this.mayTouch(id, claims ?? null);
    return this.service.removeAttachment(id, attId, await this.auth.actor(auth));
  }

  /**
   * Stream one attachment's bytes.
   *
   * Scoped to the task on purpose: the attachment is resolved from the task
   * record first, so a bare Drive file id can never pull an arbitrary file out
   * of the workspace Drive.
   */
  @Get(':id/attachments/:attId/content')
  async content(
    @Param('id') id: string,
    @Param('attId') attId: string,
    @Query('thumb') thumb: string,
    @Res() res: Response,
    @Claims() claims: SessionClaims | null,
  ) {
    await this.mayTouch(id, claims, true);
    const att = await this.service.attachment(id, attId);
    const file = await this.attachments.download(att, thumb === '1');
    const inline = AttachmentsService.inlineSafe(file.mimeType);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${encodeURIComponent(att.name)}"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    Readable.fromWeb(file.body).pipe(res);
  }

  // ---------------------------------------------------------------- comments

  @Post(':id/comments')
  async comment(@Param('id') id: string, @Body() dto: AddCommentDto, @Headers('authorization') auth?: string, @Claims() claims?: SessionClaims | null) {
    await this.mayTouch(id, claims ?? null);
    return this.service.addComment(id, dto.text, await this.auth.actor(auth));
  }
}
