import { LetterheadService } from '../settings/letterhead.service';
import { BadRequestException, Body, Controller, Get, Optional, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { GoogleService } from './google.service';
import { CalendarService } from './calendar.service';
import { SettingsService } from '../settings/settings.service';
import { AuthService } from '../auth/auth.service';
import { signState, readState } from '../auth/crypto.util';
import { BRAND_KEYS, brandingFrom, buildLetterHtml, safeFilename } from '../documents/letterhead';
import { Public } from '../auth/guards/public.decorator';
import { Roles } from '../auth/guards/roles.decorator';
import { DEVICE_COOKIE, readCookie, SESSION_COOKIE, sessionCookieOptions } from '../auth/guards/cookie.util';
import type { AuthedRequest } from '../auth/guards/session.guard';
import { assertFilled } from '../email-templates/placeholders';

@Controller('google')
export class GoogleController {
  constructor(
    private readonly google: GoogleService,
    private readonly settings: SettingsService,
    private readonly auth: AuthService,
    private readonly calendar: CalendarService,
    @Optional() private readonly letterheads?: LetterheadService,
  ) {}

  /** Whether Google is configured, and which account is currently connected. */
  @Get('status')
  status() {
    return this.google.status();
  }

  /** Start the admin flow that connects the workspace account (Gmail + Drive). */
  @Roles('admin')
  @Get('connect')
  async connect(@Res() res: Response) {
    const secret = await this.settings.jwtSecret();
    const url = await this.google.consentUrl('connect', signState({ mode: 'connect' }, secret));
    return res.redirect(url);
  }

  /**
   * Start a staff member connecting their OWN calendar -- separate from the
   * admin-only workspace connection above. Any signed-in user can start
   * this; the state carries who, since the callback that lands afterward
   * has no session of its own to read.
   */
  @Get('my-calendar/connect')
  async connectMyCalendar(@Req() req: AuthedRequest, @Res() res: Response) {
    const userId = req.claims?.sub;
    if (!userId) throw new BadRequestException('Sign in to continue.');
    const secret = await this.settings.jwtSecret();
    const url = await this.google.consentUrl('my-calendar', signState({ mode: 'my-calendar', userId }, secret));
    return res.redirect(url);
  }

  /** Connect your own Gmail (Nov 13): read, reply and link mail in the app. */
  @Get('my-mail/connect')
  async connectMyMail(@Req() req: AuthedRequest, @Res() res: Response) {
    const userId = req.claims?.sub;
    if (!userId) throw new BadRequestException('Sign in to continue.');
    const url = await this.google.consentUrl('my-mail', signState({ mode: 'my-mail', userId }, await this.settings.jwtSecret()));
    return res.redirect(url);
  }

  @Post('my-mail/disconnect')
  async disconnectMyMail(@Req() req: AuthedRequest) {
    const userId = req.claims?.sub;
    if (userId) await this.auth.disconnectMyMail(userId);
    return { connected: false };
  }

  @Get('my-mail/status')
  async myMailStatus(@Req() req: AuthedRequest) {
    const userId = req.claims?.sub;
    return userId ? this.auth.myMailStatus(userId) : { connected: false, email: '' };
  }

  @Post('my-calendar/disconnect')
  async disconnectMyCalendar(@Req() req: AuthedRequest) {
    const userId = req.claims?.sub;
    if (userId) await this.auth.disconnectMyCalendar(userId);
    return { connected: false };
  }

  @Get('my-calendar/status')
  async myCalendarStatus(@Req() req: AuthedRequest) {
    const userId = req.claims?.sub;
    if (!userId) return { connected: false, email: '' };
    return this.auth.myCalendarStatus(userId);
  }

  /** The signed-in user's own events for a window -- their real calendar. */
  @Get('my-calendar/events')
  async myCalendarEvents(@Req() req: AuthedRequest, @Query('from') from: string, @Query('to') to: string) {
    const userId = req.claims?.sub;
    if (!userId || !from || !to) return [];
    const creds = await this.auth.myCalendarCredentials(userId);
    if (!creds) return [];
    return this.calendar.myEvents(userId, creds.refreshToken, from, to);
  }

  /** Create an event -- optionally with a Google Meet link -- on the signed-in user's own calendar. */
  @Post('my-calendar/events')
  async createMyCalendarEvent(@Req() req: AuthedRequest, @Body() body: {
    summary: string; start: string; end: string; description?: string; video?: boolean; location?: string; attendees?: string[];
  }) {
    const userId = req.claims?.sub;
    if (!userId) throw new BadRequestException('Sign in to continue.');
    if (!body?.summary?.trim() || !body?.start || !body?.end) throw new BadRequestException('Title, start and end are required.');
    const creds = await this.auth.myCalendarCredentials(userId);
    if (!creds) throw new BadRequestException('Connect your calendar first, under your account settings.');
    return this.calendar.createMyEvent(userId, creds.refreshToken, {
      summary: body.summary, start: body.start, end: body.end, description: body.description,
      video: body.video, location: body.location, attendees: body.attendees,
    });
  }

  /** Start "Sign in with Google" for an end user. */
  @Public()
  @Get('login')
  async login(@Res() res: Response) {
    const secret = await this.settings.jwtSecret();
    const url = await this.google.consentUrl('login', signState({ mode: 'login' }, secret));
    return res.redirect(url);
  }

  /** The single OAuth redirect URI — handles both flows via the signed state. */
  @Public()
  @Get('callback')
  async callback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Query('error') error: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const base = (await this.settings.baseUrl()) || '';
    const secret = await this.settings.jwtSecret();
    const parsed = readState(state, secret);
    const mode = parsed?.mode === 'connect' ? 'connect' : parsed?.mode === 'my-calendar' ? 'my-calendar' : parsed?.mode === 'my-mail' ? 'my-mail' : 'login';
    const fail = (msg: string) =>
      res.redirect(
        mode === 'connect'
          ? `${base}/settings?tab=google&error=${encodeURIComponent(msg)}`
          : mode === 'my-calendar'
            ? `${base}/settings?tab=my-calendar&error=${encodeURIComponent(msg)}`
            : mode === 'my-mail'
              ? `${base}/mail?error=${encodeURIComponent(msg)}`
            : `${base}/login?error=${encodeURIComponent(msg)}`,
      );

    if (error) return fail(error === 'access_denied' ? 'Google sign-in was cancelled.' : error);
    if (!parsed) return fail('The sign-in link expired. Please try again.');
    if (!code) return fail('Google did not return an authorization code.');

    try {
      const tokens = await this.google.exchangeCode(code, mode as 'connect' | 'login' | 'my-calendar' | 'my-mail');
      const profile = await this.google.profile(tokens.access_token);

      if (mode === 'connect') {
        await this.google.saveConnection(tokens.refresh_token, profile);
        return res.redirect(`${base}/settings?tab=google&connected=${encodeURIComponent(profile.email)}`);
      }

      if (mode === 'my-mail') {
        if (!tokens.refresh_token) return fail('Google did not grant a refresh token. Remove Origami from your Google account’s connected apps and try again.');
        await this.auth.connectMyMail(String(parsed.userId), tokens.refresh_token, profile.email);
        return res.redirect(`${base}/mail?connected=${encodeURIComponent(profile.email)}`);
      }

      if (mode === 'my-calendar') {
        if (!tokens.refresh_token) {
          return fail('Google did not grant a refresh token. Remove Origami from your Google account’s connected apps and try again.');
        }
        await this.auth.connectMyCalendar(String(parsed.userId), tokens.refresh_token, profile.email);
        return res.redirect(`${base}/settings?tab=my-calendar&connected=${encodeURIComponent(profile.email)}`);
      }

      const session = await this.auth.loginWithGoogle(profile, readCookie(req.headers.cookie, DEVICE_COOKIE));
      // Staff go on to the second step (Nov 13): the ticket rides in the fragment, like the token.
      if (!('token' in session)) return res.redirect(`${base}/login#twofa=${encodeURIComponent(session.ticket)}&step=${session.twoFactor}`);
      // The token rides in the fragment so it never lands in server or proxy logs.
      // Mirror the password flow: the cookie is what lets <img src> URLs work.
      res.cookie(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresIn));
      return res.redirect(`${base}/login#token=${encodeURIComponent(session.token)}`);
    } catch (err: any) {
      return fail(err?.response?.message || err?.message || 'Google sign-in failed.');
    }
  }

  @Roles('admin')
  @Post('disconnect')
  async disconnect() {
    await this.google.disconnect();
    return this.google.status();
  }

  /** Send a test message to confirm the Gmail connection works end to end. */
  @Roles('admin')
  @Post('test-email')
  async test(@Body() body: { to?: string }) {
    const to = body?.to || (await this.settings.get('google.connectedEmail')) || '';
    if (!to) return { sent: false, error: 'No recipient. Connect a Google account first.' };
    await this.google.sendMail({
      to,
      subject: 'Origami test email',
      html: '<p>Your Origami workspace is connected to Gmail — outgoing mail is working.</p>',
    });
    return { sent: true, to };
  }

  /** Send an email as the connected workspace account (intro letters, etc.). */
  @Post('send')
  send(@Body() body: { to: string; subject: string; html: string; cc?: string; bcc?: string }) {
    assertFilled(body?.subject, body?.html);
    return this.google.sendMail(body);
  }

  /**
   * Render a letter on the company letterhead and return it as a PDF.
   *
   * Used for the preview in the composer, so what is downloaded here is byte
   * for byte what `send-letter` attaches.
   */
  @Post('letter/pdf')
  async letterPdf(
    @Body() body: { subject?: string; docTitle?: string; subtitle?: string; html?: string; recipient?: string; date?: string; filename?: string; includeCoverPage?: boolean; includeAboutUs?: boolean; contactName?: string; contactPhone?: string; contactEmail?: string },
    @Res() res: Response,
  ) {
    const pdf = await this.renderLetter(body);
    const filename = safeFilename(body.filename || body.subject || 'Letter') + '.pdf';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    return res.end(pdf);
  }

  /** Email a letter with the branded PDF attached. */
  @Post('send-letter')
  async sendLetter(@Body() body: {
    to: string; subject: string; docTitle?: string; subtitle?: string; html: string; cc?: string; bcc?: string;
    recipient?: string; date?: string; filename?: string;
    includeCoverPage?: boolean; includeAboutUs?: boolean; contactName?: string; contactPhone?: string; contactEmail?: string;
    /** A short email note, sent instead of pasting the whole letter into the email body. */
    noteHtml?: string;
  }) {
    assertFilled(body?.subject, body?.html, body?.noteHtml, body?.docTitle, body?.subtitle);
    const pdf = await this.renderLetter(body);
    const filename = safeFilename(body.filename || body.subject || 'Letter') + '.pdf';
    await this.google.sendMail({
      to: body.to,
      cc: body.cc,
      bcc: body.bcc,
      subject: body.subject,
      html: body.noteHtml || body.html,
      attachments: [{ filename, mimeType: 'application/pdf', content: pdf }],
    });
    return { ok: true, filename };
  }

  /** Shared by the preview and the send, so neither can drift from the other. */
  private async renderLetter(body: { subject?: string; docTitle?: string; subtitle?: string; html?: string; recipient?: string; date?: string; includeCoverPage?: boolean; includeAboutUs?: boolean; contactName?: string; contactPhone?: string; contactEmail?: string }) {
    const brand = brandingFrom(await this.settings.getMany(BRAND_KEYS));
    const html = buildLetterHtml({
      brand,
      title: body.subject,
      docTitle: body.docTitle,
      subtitle: body.subtitle,
      recipient: body.recipient,
      date: body.date,
      body: body.html || '',
      includeCoverPage: body.includeCoverPage,
      includeAboutUs: body.includeAboutUs,
      contactName: body.contactName,
      contactPhone: body.contactPhone,
      contactEmail: body.contactEmail,
      letterhead: await this.letterheads?.render('letter', { title: body.docTitle || body.subject, project: body.subtitle, date: body.date }),
    });
    // A footer written into the HTML only appears where it sits in the
    // content flow -- once per section, not once per printed page. Setting
    // it as a real running footer keeps it on every page a section
    // overflows onto, same as the Project Program.
    const footer = [brand.address, brand.phone, brand.email, brand.website].filter(Boolean).join('  ·  ');
    return this.google.htmlToPdf(html, safeFilename(body.subject || 'Letter'), footer ? { footer } : undefined);
  }

  /** Create a folder, upload, read back and trash — proves Drive access works. */
  @Roles('admin')
  @Post('drive/test')
  testDrive() {
    return this.google.testDrive();
  }

  /** Recent Drive files from the connected account. */
  @Get('drive/files')
  files(@Query('q') q?: string) {
    return this.google.listDriveFiles(q);
  }
}
