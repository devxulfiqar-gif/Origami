import { dueNow, meetingInstant, readMeetingTexts, reminderText, textsRefused } from './meeting-texts';
import { MeetingTextsService } from './meeting-texts.service';

describe('meeting reminder texts (Dec 3)', () => {
  it('reads a picked time in the office time zone (Pacific), summer and winter', () => {
    expect(meetingInstant('2026-12-10T10:00')!.toISOString()).toBe('2026-12-10T18:00:00.000Z');
    expect(meetingInstant('2026-07-10T10:00')!.toISOString()).toBe('2026-07-10T17:00:00.000Z');
    expect(meetingInstant('2026-12-10T18:00:00.000Z')!.toISOString()).toBe('2026-12-10T18:00:00.000Z');
    expect(meetingInstant('')).toBeNull();
    expect(meetingInstant('soon')).toBeNull();
  });

  it('is due within the hour before, not after it starts', () => {
    const at = new Date('2026-12-10T18:00:00Z');
    expect(dueNow(at, new Date('2026-12-10T17:05:00Z'), 60)).toBe(true);
    expect(dueNow(at, new Date('2026-12-10T16:55:00Z'), 60)).toBe(false);
    expect(dueNow(at, new Date('2026-12-10T18:01:00Z'), 60)).toBe(false);
  });

  it('settings default to on, an hour, and stay within sensible bounds', () => {
    expect(readMeetingTexts(null)).toEqual({ enabled: true, minutes: 60 });
    expect(readMeetingTexts('{"enabled":false,"minutes":5}')).toEqual({ enabled: false, minutes: 60 });
    expect(readMeetingTexts('{"minutes":120}')).toEqual({ enabled: true, minutes: 120 });
  });

  it('says what, when and where, with the privacy line', () => {
    const t = reminderText({ kind: 'site', firstName: 'Ed', company: 'Origami', at: new Date('2026-12-10T18:00:00Z'), where: '438 Main St, San Jose', now: new Date('2026-12-10T17:00:00Z') });
    expect(reminderText({ kind: 'virtual', company: 'Origami', at: new Date('2026-12-10T18:00:00Z'), now: new Date('2026-12-09T20:00:00Z') })).toContain('your meeting is tomorrow at 10:00 AM');
    expect(t).toBe('Hi Ed, a reminder from Origami: your site visit at 438 Main St, San Jose is today at 10:00 AM. Reply here if anything has changed. We never sell your personal information.');
  });

  it('respects a “No” to texts in their contact preferences', () => {
    expect(textsRefused({ preferredContactMatrix: { 'Cell Phone Text': 'No', Email: 'Primary' } })).toBe(true);
    expect(textsRefused({ preferredContactMatrix: { 'Cell Phone Text': 'Secondary' } })).toBe(false);
    expect(textsRefused({})).toBe(false);
  });

  it('sends once per meeting time, only when texting is on', async () => {
    const lead: any = { id: 'PL-1', firstName: 'Ed', phone: '6505550100', virtualMeetingAt: '2026-12-10T10:00', siteVisitAt: null };
    const leads = { find: jest.fn(async () => [lead]), update: jest.fn(async (_w: any, p: any) => Object.assign(lead, p)) };
    const settings = { get: jest.fn(async () => null), getMany: jest.fn(async () => ({})) };
    const sms = { status: jest.fn(async () => ({ configured: true, enabled: true })) };
    const smsLog = { send: jest.fn(async () => ({})) };
    const svc = new MeetingTextsService(leads as any, settings as any, sms as any, smsLog as any);
    const now = new Date('2026-12-10T17:10:00Z');
    expect(await svc.tick(now)).toEqual({ sent: 1 });
    expect((smsLog.send.mock.calls[0] as any)[0]).toMatchObject({ to: '6505550100', entityType: 'lead', entityId: 'PL-1', templateKey: 'auto:virtual-reminder' });
    expect(await svc.tick(now)).toEqual({ sent: 0 });
    lead.virtualMeetingAt = '2026-12-10T10:30';
    expect(await svc.tick(new Date('2026-12-10T17:40:00Z'))).toEqual({ sent: 1 });
    sms.status.mockResolvedValueOnce({ configured: true, enabled: false });
    lead.virtualMeetingAt = '2026-12-10T10:45';
    expect(await svc.tick(new Date('2026-12-10T17:50:00Z'))).toEqual({ sent: 0 });
  });
});
