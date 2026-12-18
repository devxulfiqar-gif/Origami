/**
 * Dec 3 (Edward): an automatic text to the client an hour before their
 * virtual meeting and their site visit. The pure parts live here so they
 * can be tested without a clock or a phone.
 */
export const DEFAULT_TZ = 'America/Los_Angeles';
export const PRIVACY_LINE = 'We never sell your personal information.';

export interface MeetingTextsConfig { enabled: boolean; minutes: number }
export const DEFAULT_MEETING_TEXTS: MeetingTextsConfig = { enabled: true, minutes: 60 };

export function readMeetingTexts(raw: string | null | undefined): MeetingTextsConfig {
  try {
    const o = JSON.parse(raw || '{}');
    const minutes = Math.round(Number(o?.minutes));
    return {
      enabled: typeof o?.enabled === 'boolean' ? o.enabled : DEFAULT_MEETING_TEXTS.enabled,
      minutes: Number.isFinite(minutes) && minutes >= 15 && minutes <= 24 * 60 ? minutes : DEFAULT_MEETING_TEXTS.minutes,
    };
  } catch { return { ...DEFAULT_MEETING_TEXTS }; }
}

/**
 * A meeting time as saved -- "2026-12-10T10:00" from a date-time picker, in
 * the office's time zone, or a full ISO time -- as a real instant.
 */
export function meetingInstant(raw: string | null | undefined, tz: string = DEFAULT_TZ): Date | null {
  const v = String(raw || '').trim();
  if (!v) return null;
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(v)) { const d = new Date(v); return Number.isNaN(+d) ? null : d; }
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(v);
  if (!m) return null;
  const asUtc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  // The zone's offset at that moment (twice, so a time near a DST change lands right).
  const offsetAt = (ms: number) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - ms;
  };
  let ms = asUtc - offsetAt(asUtc);
  ms = asUtc - offsetAt(ms);
  return new Date(ms);
}

/** Is it time to send: the meeting is still ahead and starts within the window. */
export function dueNow(at: Date | null, now: Date, minutes: number): boolean {
  if (!at) return false;
  const ahead = at.getTime() - now.getTime();
  return ahead > 0 && ahead <= minutes * 60_000;
}

/** They said no to texts in their contact preferences. */
export function textsRefused(lead: { preferredContactMatrix?: Record<string, string> | null }): boolean {
  const m = lead.preferredContactMatrix || {};
  const textKeys = Object.keys(m).filter((k) => /text|sms/i.test(k));
  return textKeys.length > 0 && textKeys.every((k) => m[k] === 'No');
}

export function reminderText(o: { kind: 'virtual' | 'site'; firstName?: string; company: string; at: Date; tz?: string; where?: string; now?: Date }): string {
  const tz = o.tz || DEFAULT_TZ;
  const day = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: tz });
  const clock = o.at.toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' });
  const now = o.now || new Date();
  const time = day(o.at) === day(now) ? `today at ${clock}`
    : day(o.at) === day(new Date(now.getTime() + 86_400_000)) ? `tomorrow at ${clock}`
      : `on ${o.at.toLocaleDateString('en-US', { timeZone: tz, weekday: 'long', month: 'short', day: 'numeric' })} at ${clock}`;
  const what = o.kind === 'site' ? 'site visit' : 'meeting';
  const hi = o.firstName ? `Hi ${o.firstName}, ` : 'Hi, ';
  const where = o.kind === 'site' && o.where ? ` at ${o.where}` : '';
  return `${hi}a reminder from ${o.company}: your ${what}${where} is ${time}. Reply here if anything has changed. ${PRIVACY_LINE}`;
}
