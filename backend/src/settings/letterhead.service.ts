import { Injectable } from '@nestjs/common';
import { SettingsService } from './settings.service';
import { BRAND_KEYS, Branding, brandingFrom } from '../documents/letterhead';
import {
  DocKind, FieldValues, LetterheadSettings, LhTemplate, brandFields, cleanLetterheads, imageOf, readLetterheads, renderPart, templateFor,
} from '../documents/letterhead-templates';

export const LETTERHEADS_KEY = 'letterhead.templates';

export interface RenderedLetterhead { header: string; footer: string; template: LhTemplate; brand: Branding }

/**
 * Dec 10 (letterhead builder): the saved letterheads, and the header / footer
 * HTML for any document or email, so every place that draws one draws the
 * same thing.
 */
@Injectable()
export class LetterheadService {
  constructor(private readonly settings: SettingsService) {}

  async read(): Promise<LetterheadSettings> {
    return readLetterheads(await this.settings.get(LETTERHEADS_KEY));
  }

  async save(input: unknown): Promise<LetterheadSettings> {
    const clean = cleanLetterheads(input);
    if (!clean.templates.length) throw new Error('Keep at least one letterhead.');
    await this.settings.set(LETTERHEADS_KEY, JSON.stringify(clean));
    return clean;
  }

  async brand(): Promise<Branding> {
    return brandingFrom(await this.settings.getMany(BRAND_KEYS));
  }

  /** Header and footer for a kind of output, or for a given template (the builder's preview). */
  async render(kind: DocKind, own: FieldValues = {}, opts: { target?: 'doc' | 'email'; template?: LhTemplate } = {}): Promise<RenderedLetterhead> {
    const [s, brand] = await Promise.all([this.read(), this.brand()]);
    const template = opts.template || templateFor(s, kind);
    const target = opts.target || (kind === 'email' ? 'email' : 'doc');
    const base = target === 'email' ? await this.settings.baseUrl() : '';
    const ctx = {
      brand, values: brandFields(brand, own), target,
      // No known web address: pictures stay embedded (most mail apps but Gmail still show them).
      imageUrl: /^https?:\/\//.test(base) ? (tpl: string, block: string) => `${base}/api/brand/letterhead/${encodeURIComponent(tpl)}/${encodeURIComponent(block)}` : undefined,
    };
    return { header: renderPart(template, 'header', ctx), footer: renderPart(template, 'footer', ctx), template, brand };
  }

  /** The image behind a public letterhead image link (emails). */
  async image(templateId: string, blockId: string): Promise<{ type: string; data: Buffer } | null> {
    const [s, brand] = await Promise.all([this.read(), this.brand()]);
    const url = imageOf(s, brand, templateId, blockId);
    const m = /^data:(image\/[a-z+.-]+);base64,(.+)$/i.exec(url || '');
    return m ? { type: m[1], data: Buffer.from(m[2], 'base64') } : null;
  }
}
