import { BadRequestException, Body, Controller, Get, Param, Post, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { Public } from '../auth/guards/public.decorator';
import { sendBytes } from './portal.controller';
import { SubInvoiceBookService } from './sub-invoice-book.service';

/**
 * /api/sub-invoice-link/... -- the client's link (Dec 29). No account: the
 * signed token is the key, it opens that one invoice only, lasts 14 days and
 * stops working when the invoice is sent again.
 */
@Controller('sub-invoice-link')
export class SubInvoicePublicController {
  constructor(private readonly book: SubInvoiceBookService) {}

  private async open(token: string) { return this.book.fromLink(token); }

  @Public() @Get()
  async view(@Query('token') token: string) {
    const { inv, who } = await this.open(token);
    return { ...(await this.book.one(inv.id, who)), viewer: who.party === 'client' ? who.name : '' };
  }

  @Public() @Post('approve')
  async approve(@Query('token') token: string, @Body() dto: any) {
    const { inv, who } = await this.open(token);
    return this.book.approve(who, inv.id, dto?.comment);
  }

  @Public() @Post('return')
  async giveBack(@Query('token') token: string, @Body() dto: any) {
    const { inv, who } = await this.open(token);
    return this.book.returnForChanges(who, inv.id, dto || {});
  }

  @Public() @Post('lines/:lineId/comment')
  async comment(@Query('token') token: string, @Param('lineId') lineId: string, @Body() dto: any) {
    const { inv, who } = await this.open(token);
    return this.book.lineComment(who, inv.id, lineId, dto?.text);
  }

  @Public() @Post('payment')
  @UseInterceptors(FileInterceptor('proof', { limits: { fileSize: 10 * 1024 * 1024 } }))
  async pay(@Query('token') token: string, @Body() dto: any, @UploadedFile() file: any) {
    const { inv, who } = await this.open(token);
    if (!file) throw new BadRequestException('Attach the proof of payment (PDF or image).');
    return this.book.recordPayment(who, inv.id, dto || {}, file);
  }

  @Public() @Get('pdf')
  async pdf(@Query('token') token: string, @Res() res: Response) {
    try {
      const { inv, who } = await this.open(token);
      const { pdf, filename } = await this.book.pdf(inv.id, who);
      sendBytes(res, pdf, 'application/pdf', filename);
    } catch (e) { res.status(403).type('text/plain').send((e as Error).message || 'This link is no longer valid.'); }
  }

  @Public() @Get('proof')
  async proof(@Query('token') token: string, @Res() res: Response) {
    try {
      const { inv, who } = await this.open(token);
      const f = await this.book.proof(inv.id, who);
      sendBytes(res, f.data, f.mimeType, f.name);
    } catch (e) { res.status(403).type('text/plain').send((e as Error).message || 'This link is no longer valid.'); }
  }
}
