import { Body, Controller, Get, Param, Post, Put, Query, Req, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { Public } from '../auth/guards/public.decorator';
import { MAX_FILE_BYTES, MAX_FILES_PER_UPLOAD } from '../google/attachments.service';
import { ClientWelcomeService } from './client-welcome.service';

/**
 * The client's upload page (no account): opened from the welcome email's
 * private link. Everything is keyed by that link's token.
 */
@Controller('client-upload')
export class ClientUploadController {
  constructor(private readonly welcome: ClientWelcomeService) {}

  @Public()
  @Get()
  view(@Query('token') token: string) {
    return this.welcome.publicView(token);
  }

  @Public()
  @Post('files')
  @UseInterceptors(FilesInterceptor('files', MAX_FILES_PER_UPLOAD, { limits: { fileSize: MAX_FILE_BYTES } }))
  upload(@Query('token') token: string, @UploadedFiles() files: any[], @Body() body: { item?: string }) {
    return this.welcome.publicUpload(token, files, body?.item);
  }

  /** Nov 28 deck: a link (cloud folder, website) with a note, instead of a file. */
  @Public()
  @Post('link')
  link(@Query('token') token: string, @Body() body: { url?: string; note?: string; item?: string }) {
    return this.welcome.publicLink(token, body || {});
  }

  /** A file too big for one request (plan sets): start it, then send it in pieces. */
  @Public()
  @Post('chunked')
  startChunked(@Query('token') token: string, @Body() body: { name?: string; size?: number; mimeType?: string; item?: string }) {
    return this.welcome.startChunked(token, body || {});
  }

  @Public()
  @Put('chunked/:id')
  putChunk(@Query('token') token: string, @Param('id') id: string, @Query('offset') offset: string, @Req() req: any) {
    return this.welcome.putChunk(token, id, Number(offset) || 0, Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0));
  }
}
