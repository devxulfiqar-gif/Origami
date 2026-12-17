import { RfiMarkupsService } from './rfi-markups.service';
import { queryRfis } from './rfi-query';
import {
  Body, Controller, Delete, ForbiddenException, Get, Headers, Param, Post, Put, Query, Res, UploadedFiles, UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { Readable } from 'stream';
import { Tiers } from '../auth/guards/roles.decorator';
import { AuthService } from '../auth/auth.service';
import { AttachmentsService, MAX_FILE_BYTES, MAX_FILES_PER_UPLOAD } from '../google/attachments.service';
import { ManpowerAccess } from '../manpower/manpower-access.service';
import { AddLinkDto } from '../tasks/dto/update-task.dto';
import { RfisService } from './rfis.service';
import { Claims } from '../auth/guards/claims.decorator';
import type { SessionClaims } from '../auth/crypto.util';
import { ProjectScope } from '../auth/project-scope.interceptor';

@Tiers('internal')
@UseInterceptors(ProjectScope)
@Controller('rfis')
export class RfisController {
  constructor(
    private readonly rfis: RfisService,
    private readonly access: ManpowerAccess,
    private readonly auth: AuthService,
    private readonly attachments: AttachmentsService,
    private readonly rfiMarkups: RfiMarkupsService,
  ) {}

  private actor(a?: string) { return this.access.actor(a); }

  /** What this person may do with RFIs -- the client hides what the server would refuse. */
  @Get('access')
  async rights(@Headers('authorization') a?: string) {
    return this.rfis.rights(await this.actor(a));
  }

  @Get()
  async list(@Query('projectId') projectId: string | undefined, @Headers('authorization') a?: string) {
    const id = Number(projectId);
    return this.rfis.list(await this.actor(a), Number.isFinite(id) && id > 0 ? id : undefined);
  }

  /** Nov 19: send the project's RFI Log -- who it can go to, then send it. */
  @Get('log/recipients') async logRecipients(@Query('projectId') pid: string, @Headers('authorization') a?: string) { return this.rfis.logRecipients(Number(pid), await this.actor(a)); }
  @Post('log/send') async sendLog(@Body() body: { projectId?: number; to?: string[]; note?: string }, @Headers('authorization') a?: string) { return this.rfis.sendLog(Number(body?.projectId), body || {}, await this.actor(a)); }

  /** One page of the RFI log -- filtered, searched and sorted here -- with the counts and stat cards. */
  @Get('page')
  async page(@Query() q: Record<string, string>, @Headers('authorization') a?: string) {
    const id = Number(q.projectId);
    const rows = await this.rfis.list(await this.actor(a), Number.isFinite(id) && id > 0 ? id : undefined);
    const today = /^\d{4}-\d{2}-\d{2}$/.test(q.today || '') ? q.today : new Date().toISOString().slice(0, 10);
    return queryRfis(rows, { status: q.status, q: q.q, csi: q.csi || undefined, sort: q.sort, dir: q.dir === 'desc' ? 'desc' : 'asc', page: q.page, size: q.size, today });
  }

  @Get(':id')
  async get(@Param('id') id: string, @Headers('authorization') a?: string) {
    return this.rfis.get(id, await this.actor(a));
  }

  /** The cropped drawing pages alone (the RFI Report draws them on screen). */
  @Get(':id/drawings.pdf')
  async drawingsPdf(@Param('id') id: string, @Res() res: Response, @Claims() claims: SessionClaims | null) {
    if (!claims) throw new ForbiddenException('Sign in first.');
    const buffer = await this.rfis.drawingsPdf(id, { id: claims.sub, name: claims.name, roleKey: claims.roleKey });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Cache-Control', 'private, max-age=60');
    res.send(buffer);
  }

  @Get(':id/pdf')
  async pdf(@Param('id') id: string, @Query('download') download: string, @Res() res: Response, @Claims() claims: SessionClaims | null) {
    // Opened as a plain link, so the session comes from the cookie, not a bearer header.
    if (!claims) throw new ForbiddenException('Sign in first.');
    const { buffer, filename } = await this.rfis.pdf(id, { id: claims.sub, name: claims.name, roleKey: claims.roleKey });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${download === '1' ? 'attachment' : 'inline'}; filename="${encodeURIComponent(filename)}"`);
    res.send(buffer);
  }

  @Post()
  async create(@Body() dto: any, @Headers('authorization') a?: string) {
    return this.rfis.create(dto, await this.actor(a));
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) {
    return this.rfis.update(id, dto, await this.actor(a));
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Headers('authorization') a?: string) {
    return this.rfis.remove(id, await this.actor(a));
  }

  /** Nov 27: a note or update, with photos already attached to the RFI. */
  @Post(':id/notes')
  async addNote(@Param('id') id: string, @Body() dto: { text?: string; attachmentIds?: string[] }, @Headers('authorization') a?: string) {
    return this.rfis.addNote(id, dto || {}, await this.actor(a));
  }

  @Post(':id/send')
  async send(@Param('id') id: string, @Body() dto: { note?: string; by?: 'email' | 'notify' | 'publish' }, @Headers('authorization') a?: string) {
    return this.rfis.send(id, dto || {}, await this.actor(a));
  }

  /** Dec 4: a new RFI is private; its maker asks to publish it, and an administrator or a principal publishes it. */
  @Post(':id/request-publish')
  async requestPublish(@Param('id') id: string, @Headers('authorization') a?: string) {
    return this.rfis.requestPublish(id, await this.actor(a));
  }

  @Post(':id/publish')
  async publish(@Param('id') id: string, @Headers('authorization') a?: string) {
    return this.rfis.publish(id, await this.actor(a));
  }

  @Post(':id/mark-sent')
  async markSent(@Param('id') id: string, @Headers('authorization') a?: string) {
    return this.rfis.markSent(id, await this.actor(a));
  }

  // ---- Nov 17: the RFI's own drawing layer (draft, our team only) and publishing it to the set
  @Get(':id/callouts')
  async callouts(@Param('id') id: string, @Headers('authorization') a?: string) {
    await this.rfis.get(id, await this.actor(a));
    return this.rfiMarkups.callouts(id);
  }

  @Post(':id/callouts/:markupId/label')
  async calloutLabel(@Param('id') id: string, @Param('markupId') markupId: string, @Body() dto: { label?: string }, @Headers('authorization') a?: string) {
    const actor = await this.actor(a);
    if (!(await this.rfis.rights(actor)).manage) throw new ForbiddenException("Your role doesn't allow changing RFIs.");
    return this.rfiMarkups.setLabel(id, markupId, String(dto?.label || ''));
  }

  @Post(':id/draft-layer')
  async draftLayer(@Param('id') id: string, @Body() dto: { fileId?: string }, @Headers('authorization') a?: string) {
    const actor = await this.actor(a);
    if (!(await this.rfis.rights(actor)).manage) throw new ForbiddenException("Your role doesn't allow changing RFIs.");
    return this.rfiMarkups.draftLayer(id, String(dto?.fileId || ''), actor);
  }

  @Post(':id/publish-markups')
  async publishMarkups(@Param('id') id: string, @Headers('authorization') a?: string) {
    const actor = await this.actor(a);
    if (!(await this.rfis.rights(actor)).manage) throw new ForbiddenException("Your role doesn't allow changing RFIs.");
    return this.rfiMarkups.publish(id, actor);
  }

  @Post(':id/answer')
  async answer(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) {
    return this.rfis.answer(id, dto || {}, await this.actor(a));
  }

  @Post(':id/close')
  async close(@Param('id') id: string, @Body() dto: { note?: string }, @Headers('authorization') a?: string) {
    return this.rfis.close(id, dto || {}, await this.actor(a));
  }

  @Post(':id/reopen')
  async reopen(@Param('id') id: string, @Headers('authorization') a?: string) {
    return this.rfis.reopen(id, await this.actor(a));
  }

  @Post(':id/merge')
  async merge(@Param('id') id: string, @Body() dto: { fromIds?: string[] }, @Headers('authorization') a?: string) {
    return this.rfis.merge(id, dto || {}, await this.actor(a));
  }

  @Post(':id/void')
  async void(@Param('id') id: string, @Body() dto: { reason?: string }, @Headers('authorization') a?: string) {
    return this.rfis.void(id, dto || {}, await this.actor(a));
  }

  // ------------------------------------------------------------------ attachments (the shared Attachments component's routes)

  private async manage(a?: string) {
    if (!(await this.rfis.rights(await this.actor(a))).manage) throw new ForbiddenException("Your role doesn't allow changing RFIs.");
  }

  @Post(':id/attachments')
  @UseInterceptors(FilesInterceptor('files', MAX_FILES_PER_UPLOAD, { limits: { fileSize: MAX_FILE_BYTES } }))
  async upload(@Param('id') id: string, @UploadedFiles() files: any[], @Headers('authorization') a?: string) {
    await this.manage(a);
    return this.rfis.addAttachments(id, files, await this.auth.requireActor(a));
  }

  @Post(':id/attachments/link')
  async link(@Param('id') id: string, @Body() dto: AddLinkDto, @Headers('authorization') a?: string) {
    await this.manage(a);
    return this.rfis.addLink(id, dto.name ?? '', dto.url, await this.auth.actor(a));
  }

  @Delete(':id/attachments/:attId')
  async removeAttachment(@Param('id') id: string, @Param('attId') attId: string, @Headers('authorization') a?: string) {
    await this.manage(a);
    return this.rfis.removeAttachment(id, attId);
  }

  @Get(':id/attachments/:attId/content')
  async content(@Param('id') id: string, @Param('attId') attId: string, @Query('thumb') thumb: string, @Res() res: Response, @Claims() claims: SessionClaims | null) {
    // Dec 10: opened as an <img>, so the session comes from the cookie; checked like opening the RFI.
    if (!claims) throw new ForbiddenException('Sign in first.');
    const att = await this.rfis.attachment(id, attId, { id: claims.sub, name: claims.name, roleKey: claims.roleKey });
    const file = await this.attachments.download(att, thumb === '1');
    const inline = AttachmentsService.inlineSafe(file.mimeType);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${encodeURIComponent(att.name)}"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    Readable.fromWeb(file.body).pipe(res);
  }
}
