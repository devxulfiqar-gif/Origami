import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Put, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Roles } from '../auth/guards/roles.decorator';
import { Public } from '../auth/guards/public.decorator';
import { LetterheadService } from './letterhead.service';
import { DOC_KINDS, DocKind, FIELDS, cleanLetterheads } from '../documents/letterhead-templates';

/** Settings → Letterheads: the builder reads, saves and previews here. Admins only. */
@Roles('admin')
@Controller('settings/letterheads')
export class LetterheadController {
  constructor(private readonly letterheads: LetterheadService) {}

  @Get()
  async read() {
    return { ...(await this.letterheads.read()), kinds: DOC_KINDS, fields: FIELDS };
  }

  @Put()
  async save(@Body() body: unknown) {
    try { return { ...(await this.letterheads.save(body)), kinds: DOC_KINDS, fields: FIELDS }; }
    catch (e) { throw new BadRequestException((e as Error).message); }
  }

  /** The header and footer of an unsaved template, with sample values, for the live preview. */
  @Post('preview')
  async preview(@Body() body: { template?: unknown; kind?: string }) {
    const t = cleanLetterheads({ templates: [body?.template] }).templates[0];
    if (!t) throw new BadRequestException('Nothing to preview.');
    const kind = (DOC_KINDS.find((k) => k.key === body?.kind)?.key || 'letter') as DocKind;
    const r = await this.letterheads.render(kind, {
      title: 'Proposal', number: 'P-1024', project: 'Sample Residence', date: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
    }, { template: t, target: 'doc' });
    return { header: r.header, footer: r.footer };
  }
}

/** Letterhead images for emails, which can't carry embedded ones. Public: mail clients fetch them. */
@Controller('brand/letterhead')
export class LetterheadImageController {
  constructor(private readonly letterheads: LetterheadService) {}

  @Public()
  @Get(':tpl/:block')
  async image(@Param('tpl') tpl: string, @Param('block') block: string, @Res() res: Response) {
    const img = await this.letterheads.image(tpl, block);
    if (!img) throw new NotFoundException();
    res.setHeader('Content-Type', img.type);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (img.type.includes('svg')) res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
    res.end(img.data);
  }
}
