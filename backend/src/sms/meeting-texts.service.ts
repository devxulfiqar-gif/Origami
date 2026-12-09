import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, IsNull, Repository } from 'typeorm';
import { LeadEntity } from '../database/entities';
import { SettingsService } from '../settings/settings.service';
import { SmsService } from './sms.service';
import { SmsLogService } from './sms-log.service';
import { loadEmailBrand } from '../email/shell';
import { leadStreetAddress } from '../leads/lead-address';
import { DEFAULT_TZ, dueNow, meetingInstant, readMeetingTexts, reminderText, textsRefused } from './meeting-texts';

const TICK_MS = 5 * 60_000;
export const MEETING_TEXTS_KEY = 'pipeline.meetingTexts';

/**
 * Dec 3 (Edward): text the client an hour before their virtual meeting and
 * their site visit. Checked every 5 minutes; each meeting time gets one text
 * (moving the meeting sends a new one). Only when texting is set up and on,
 * never to someone who opted out or said no to texts.
 */
@Injectable()
export class MeetingTextsService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger('MeetingTexts');
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    @InjectRepository(LeadEntity) private readonly leads: Repository<LeadEntity>,
    private readonly settings: SettingsService,
    private readonly sms: SmsService,
    private readonly smsLog: SmsLogService,
  ) {}

  onApplicationBootstrap() {
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => { void this.tick(); }, TICK_MS);
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  async tick(now = new Date()) {
    if (this.running) return { sent: 0 };
    this.running = true;
    let sent = 0;
    try {
      const cfg = readMeetingTexts(await this.settings.get(MEETING_TEXTS_KEY).catch(() => null));
      if (!cfg.enabled) return { sent };
      const smsCfg = await this.sms.status().catch(() => null);
      if (!smsCfg?.configured || !smsCfg.enabled) return { sent };
      const tz = (await this.settings.get('reminders.timezone').catch(() => null)) || DEFAULT_TZ;
      const rows = await this.leads.find({ where: [{ virtualMeetingAt: Not(IsNull()) }, { siteVisitAt: Not(IsNull()) }] });
      const company = (await loadEmailBrand(this.settings)).companyName || 'our team';
      for (const lead of rows) {
        for (const kind of ['virtual', 'site'] as const) {
          const raw = kind === 'site' ? lead.siteVisitAt : lead.virtualMeetingAt;
          const done = kind === 'site' ? lead.siteVisitTextFor : lead.virtualMeetingTextFor;
          const at = meetingInstant(raw, tz);
          if (!raw || done === raw || !dueNow(at, now, cfg.minutes)) continue;
          if (!lead.phone || textsRefused(lead as any)) continue;
          // Marked first, so a slow or failed send is never repeated every 5 minutes.
          await this.leads.update({ id: lead.id }, (kind === 'site' ? { siteVisitTextFor: raw } : { virtualMeetingTextFor: raw }) as any);
          const body = reminderText({ kind, firstName: (lead.goByName || lead.firstName || '').trim(), company, at: at!, tz, now, where: leadStreetAddress(lead as any) });
          try {
            await this.smsLog.send({ to: lead.phone, body, entityType: 'lead', entityId: lead.id, templateKey: `auto:${kind}-reminder` }, { name: 'Automatic reminder' });
            sent++;
          } catch (e) {
            this.log.warn(`Reminder text for ${lead.id} (${kind}) not sent: ${(e as Error).message}`);
          }
        }
      }
      return { sent };
    } finally { this.running = false; }
  }
}
