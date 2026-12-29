import { Body, Controller, Get, Headers, Param, Post, Query, Res, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { Readable } from 'stream';
import { Claims } from '../auth/guards/claims.decorator';
import { PortalRoute, Tiers } from '../auth/guards/roles.decorator';
import type { SessionClaims } from '../auth/crypto.util';
import { AuthService } from '../auth/auth.service';
import { AttachmentsService, MAX_FILE_BYTES, MAX_FILES_PER_UPLOAD } from '../google/attachments.service';
import type { TaskAttachment } from '../database/task.types';
import { ManpowerAccess } from '../manpower/manpower-access.service';
import { FinancialsService, type FinRights } from './financials.service';
import { FinanceFilesBase } from './finance.controller';
import { PortalService } from './portal.service';
import { SubInvoiceBookService } from './sub-invoice-book.service';

/** Send a file inline (PDF or image) with a safe name. */
export const sendBytes = (res: Response, data: Buffer, mime: string, name: string) => {
  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(name)}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.end(data);
};

const stream = async (attachments: AttachmentsService, att: TaskAttachment, thumb: boolean, res: Response) => {
  const file = await attachments.download(att, thumb);
  const inline = AttachmentsService.inlineSafe(file.mimeType);
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${encodeURIComponent(att.name)}"`);
  res.setHeader('Cache-Control', 'private, max-age=300');
  Readable.fromWeb(file.body).pipe(res);
};

/**
 * The subcontractor portal. Only portal accounts get through (the service
 * checks the signed-in account is linked to a contractor), and every answer
 * is limited to that contractor's own subcontracts.
 */
@PortalRoute()
@Controller('portal')
export class PortalController {
  constructor(private readonly portal: PortalService, private readonly attachments: AttachmentsService, private readonly book: SubInvoiceBookService) {}

  // Dec 29: one invoice per bill -- the sub writes, sends, answers changes and confirms payment.
  @Get('bills') async bills(@Claims() c: SessionClaims | null) { return this.book.forContractor((await this.portal.contractorFor(c)).contractor); }
  @Get('bills/new/:subcontractId') async newBill(@Param('subcontractId') id: string, @Claims() c: SessionClaims | null) { return this.book.newInvoiceFor((await this.portal.contractorFor(c)).contractor, id); }
  @Post('bills') async createBill(@Body() dto: any, @Claims() c: SessionClaims | null) { return this.book.createDraft(await this.portal.contractorFor(c), dto || {}); }
  @Get('bills/:id') async bill(@Param('id') id: string, @Claims() c: SessionClaims | null) { return this.book.one(id, await this.portal.contractorFor(c)); }
  @Post('bills/:id') async updateBill(@Param('id') id: string, @Body() dto: any, @Claims() c: SessionClaims | null) { return this.book.updateDraft(await this.portal.contractorFor(c), id, dto || {}); }
  @Post('bills/:id/delete') async deleteBill(@Param('id') id: string, @Claims() c: SessionClaims | null) { return this.book.remove(await this.portal.contractorFor(c), id); }
  @Post('bills/:id/send') async sendBill(@Param('id') id: string, @Body() dto: any, @Claims() c: SessionClaims | null) { return this.book.send(await this.portal.contractorFor(c), id, dto?.comment); }
  @Post('bills/:id/accept') async acceptBill(@Param('id') id: string, @Body() dto: any, @Claims() c: SessionClaims | null) { return this.book.acceptSuggestion(await this.portal.contractorFor(c), id, String(dto?.lineId || 'all')); }
  @Post('bills/:id/lines/:lineId/comment') async commentBill(@Param('id') id: string, @Param('lineId') lineId: string, @Body() dto: any, @Claims() c: SessionClaims | null) { return this.book.lineComment(await this.portal.contractorFor(c), id, lineId, dto?.text); }
  @Post('bills/:id/confirm-paid') async confirmBill(@Param('id') id: string, @Claims() c: SessionClaims | null) { return this.book.confirmPaid(await this.portal.contractorFor(c), id); }
  @Get('bills/:id/pdf') async billPdf(@Param('id') id: string, @Claims() c: SessionClaims | null, @Res() res: Response) {
    const { pdf, filename } = await this.book.pdf(id, await this.portal.contractorFor(c));
    sendBytes(res, pdf, 'application/pdf', filename);
  }
  @Get('bills/:id/proof') async billProof(@Param('id') id: string, @Claims() c: SessionClaims | null, @Res() res: Response) {
    const f = await this.book.proof(id, await this.portal.contractorFor(c));
    sendBytes(res, f.data, f.mimeType, f.name);
  }

  @Get('overview') overview(@Claims() c: SessionClaims | null) { return this.portal.overview(c); }
  @Get('subcontracts/:id') subcontract(@Param('id') id: string, @Claims() c: SessionClaims | null) { return this.portal.subcontract(c, id); }
  @Get('invoices') invoices(@Claims() c: SessionClaims | null) { return this.portal.invoices(c); }
  @Post('invoices') submit(@Body() dto: any, @Claims() c: SessionClaims | null) { return this.portal.submit(c, dto || {}); }

  @Post('invoices/:batchId/attachments')
  @UseInterceptors(FilesInterceptor('files', MAX_FILES_PER_UPLOAD, { limits: { fileSize: MAX_FILE_BYTES } }))
  attach(@Param('batchId') batchId: string, @UploadedFiles() files: any[], @Claims() c: SessionClaims | null) {
    return this.portal.attachToInvoice(c, batchId, files, { name: c?.name || 'Subcontractor', id: c?.sub });
  }

  /** Lien releases (Batch 6): on an invoice, or a final one on a subcontract; the retention held. */
  @Post('invoices/:batchId/releases')
  @UseInterceptors(FilesInterceptor('files', 1, { limits: { fileSize: MAX_FILE_BYTES } }))
  invoiceRelease(@Param('batchId') batchId: string, @UploadedFiles() files: any[], @Body() body: any, @Claims() c: SessionClaims | null) {
    return this.portal.uploadRelease(c, { invoiceId: batchId }, files, body?.kind);
  }

  @Post('subcontracts/:id/releases')
  @UseInterceptors(FilesInterceptor('files', 1, { limits: { fileSize: MAX_FILE_BYTES } }))
  finalRelease(@Param('id') id: string, @UploadedFiles() files: any[], @Body() body: any, @Claims() c: SessionClaims | null) {
    return this.portal.uploadRelease(c, { commitmentId: id }, files, body?.kind);
  }

  @Get('retention') retention(@Claims() c: SessionClaims | null) { return this.portal.retention(c); }

  @Get('bills/:entryId/files/:attId')
  async billFile(@Param('entryId') entryId: string, @Param('attId') attId: string, @Query('thumb') thumb: string, @Claims() c: SessionClaims | null, @Res() res: Response) {
    await stream(this.attachments, await this.portal.file(c, { entryId }, attId), thumb === '1', res);
  }

  @Get('subcontracts/:id/files/:attId')
  async sharedFile(@Param('id') id: string, @Param('attId') attId: string, @Query('thumb') thumb: string, @Claims() c: SessionClaims | null, @Res() res: Response) {
    await stream(this.attachments, await this.portal.file(c, { subcontractId: id }, attId), thumb === '1', res);
  }
}

/** Staff: give a contractor a portal login, resend it, or take it away. */
@Tiers('internal')
@Controller('finance-portal')
export class PortalAccessController {
  constructor(private readonly portal: PortalService, private readonly access: ManpowerAccess) {}

  @Get(':contractorId') async status(@Param('contractorId') id: string, @Headers('authorization') a?: string) { return this.portal.access(id, await this.access.actor(a)); }
  @Post(':contractorId/invite') async invite(@Param('contractorId') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.portal.invite(id, dto || {}, await this.access.actor(a)); }
  @Post(':contractorId/revoke') async revoke(@Param('contractorId') id: string, @Headers('authorization') a?: string) { return this.portal.revoke(id, await this.access.actor(a)); }
}

/** Documents on a subcontract that its subcontractor can see in the portal. */
@Tiers('internal')
@Controller('finance-commitment-shared')
export class SharedWithVendorFilesController extends FinanceFilesBase {
  protected right: keyof FinRights = 'manageCosts';
  constructor(private readonly portal: PortalService, fin: FinancialsService, auth: AuthService, attachments: AttachmentsService, access: ManpowerAccess) {
    super(fin, auth, attachments, access);
  }
  protected owner() { return this.portal; }
}
