import { RescheduleService, cleanTimes } from './reschedule.service';

function setup(assignee = 'Astrid Rivas') {
  const lead: any = { id: 'PL-7', leadName: 'Aquino Kitchen', firstName: 'Maria', goByName: '', virtualMeetingAt: '2027-01-05T18:00', siteVisitAt: '', rescheduleRequest: null };
  const deal: any = { id: 'PL-7', assignee, timeline: [] };
  const leads = { findOneBy: async ({ id }: any) => (id === 'PL-7' ? lead : null), save: async (x: any) => x };
  const deals = { findOneBy: async () => deal, save: async (x: any) => x };
  const users = { find: async () => [{ id: 'u1', name: 'Astrid Rivas', roleKey: 'pc', status: 'active' }, { id: 'u9', name: 'Ada', roleKey: 'admin', status: 'active' }] };
  const settings = { jwtSecret: async () => 'test-secret', baseUrl: async () => 'https://app.test', getMany: async () => ({}) };
  const told: any[] = [];
  const hub = { deliver: async (ids: string[], event: string, item: any) => { told.push({ ids, event, item }); } };
  const service = new RescheduleService(leads as any, deals as any, users as any, settings as any, hub as any);
  return { service, lead, deal, told };
}
const tokenOf = (url: string) => decodeURIComponent(url.split('token=')[1]);
const inDays = (d: number, h = 17) => { const x = new Date(Date.now() + d * 86_400_000); x.setUTCHours(h, 0, 0, 0); return x.toISOString(); };

describe('client reschedule link (Nov 28 deck, slide 4)', () => {
  it('the client sees the meeting and suggests times; the lead, its trail and its owner hear about it', async () => {
    const { service, lead, deal, told } = setup();
    const { url } = await service.link('PL-7', 'meeting');
    expect(url).toMatch(/^https:\/\/app\.test\/reschedule\?token=/);
    const view = await service.publicView(tokenOf(url));
    expect(view).toMatchObject({ kind: 'meeting', label: 'virtual meeting', project: 'Aquino Kitchen', firstName: 'Maria', currentAt: '2027-01-05T18:00', requested: null });
    const after = await service.publicRequest(tokenOf(url), { times: [inDays(5), inDays(3), inDays(3)], note: 'Traveling that week' });
    expect(after.requested?.times).toEqual([inDays(3), inDays(5)]);
    expect(lead.rescheduleRequest).toMatchObject({ kind: 'meeting', note: 'Traveling that week' });
    expect(deal.timeline[0].action).toMatch(/^Client asked to move the virtual meeting: /);
    await new Promise((ok) => setImmediate(ok));
    expect(told[0]).toMatchObject({ ids: ['u1'], event: 'lead_reschedule' });
    await service.clear('PL-7');
    expect(lead.rescheduleRequest).toBeNull();
  });

  it('no owner on the lead: administrators are told', async () => {
    const { service, told } = setup('');
    const { url } = await service.link('PL-7', 'site');
    await service.publicRequest(tokenOf(url), { times: [inDays(2)] });
    await new Promise((ok) => setImmediate(ok));
    expect(told[0].ids).toEqual(['u9']);
  });

  it('refuses past or far-off times, a bad kind and a tampered link', async () => {
    const { service } = setup();
    const { url } = await service.link('PL-7', 'meeting');
    await expect(service.publicRequest(tokenOf(url), { times: [new Date(Date.now() - 1000).toISOString(), 'nonsense'] })).rejects.toThrow('at least one time');
    await expect(service.link('PL-7', 'party' as any)).rejects.toThrow('Unknown');
    await expect(service.publicView(tokenOf(url) + 'x')).rejects.toThrow('isn’t valid');
    expect(cleanTimes([inDays(1), inDays(400)])).toEqual([inDays(1)]);
  });
});
