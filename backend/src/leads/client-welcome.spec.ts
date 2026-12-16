import { ClientWelcomeService, intakeSummary, welcomeBody } from './client-welcome.service';
import { readWelcome } from '../pipeline/pipeline-config';

function setup(template = '') {
  const fileRows: any[] = [];
  const files = {
    findOneBy: async (w: any) => fileRows.find((r) => r.leadId === w.leadId) ?? null,
    create: (x: any) => ({ ...x }),
    save: async (r: any) => { const i = fileRows.findIndex((x) => x.leadId === r.leadId); if (i >= 0) fileRows[i] = r; else fileRows.push(r); return r; },
  };
  const lead = {
    id: 'PL-7', leadName: 'Aquino Kitchen', firstName: 'Maria', lastName: 'Aquino', goByName: '', email: 'maria@client.test',
    projectStreetAddress: '44', projectStreetName: 'Elm Ave', projectCity: 'Tracy', projectZipCode: '95376',
    propertyType: 'Single family', potentialProjectType: 'Kitchen remodel', contractType: 'N/A', projectVision: 'Open the wall <b>between</b> kitchen and dining.',
    homeworkCompleted: ['As-Builts', 'Survey'],
  };
  const leads = { findOneBy: async () => lead };
  const users = { findOneBy: async ({ id }: any) => (id === 'u1' ? { id: 'u1', email: 'astrid@origami.test' } : null) };
  const uploaded: any[] = [];
  const attachments = { assertAllowed: (n: string) => { if (n.endsWith('.exe')) throw new Error('blocked'); }, upload: async (fs: any[]) => fs.map((f, i) => { const a = { id: 'a' + (uploaded.length + i), name: f.originalname, kind: 'drive', uploadedAt: '2026-09-26T10:00:00Z' }; uploaded.push(a); return a; }) };
  const sent: any[] = [];
  const pieces: any[] = [];
  const google = {
    isConnected: async () => true, sendMail: async (m: any) => { sent.push(m); return {}; },
    folderForScope: async () => 'folder1', startResumable: async () => 'session-url',
    putResumableChunk: async (_s: string, chunk: Buffer, offset: number, total: number) => { pieces.push([offset, chunk.length]); return offset + chunk.length >= total ? { done: true, file: { id: 'd1', name: 'Plans.pdf', size: String(total), mimeType: 'application/pdf' } } : { done: false, received: offset + chunk.length }; },
  };
  const settings = { jwtSecret: async () => 'test-secret', baseUrl: async () => 'https://app.test', getMany: async () => ({}), get: async (k: string) => (k === 'pipeline.welcomeEmail' ? template : '') };
  const service = new ClientWelcomeService(files as any, leads as any, users as any, attachments as any, google as any, settings as any);
  return { service, sent, fileRows, pieces };
}
const actor = { id: 'u1', name: 'Astrid Rivas' };
const tokenOf = (url: string) => decodeURIComponent(url.split('token=')[1]);

describe('client welcome email + upload link (F11)', () => {
  it('thanks them, sums up what they said, lists the homework, and links to a private upload page', async () => {
    const { service, sent } = setup();
    const out = await service.send('PL-7', { note: '' }, actor);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: 'maria@client.test', replyTo: 'astrid@origami.test', subject: 'Thank you — next steps for Aquino Kitchen' });
    expect(sent[0].html).toContain('Hi Maria,');
    expect(sent[0].html).toContain('44 Elm Ave, Tracy, 95376');
    expect(sent[0].html).toContain('Kitchen remodel');
    expect(sent[0].html).not.toContain('N/A');
    expect(sent[0].html).toContain('&lt;b&gt;between&lt;/b&gt;');
    expect(sent[0].html).toContain('<b>As-Builts</b>');
    expect(sent[0].html).toContain('Drawings of the property as it stands today');
    expect(sent[0].html).toContain('works for 30 days');
    expect(out.url).toMatch(/^https:\/\/app\.test\/upload\?token=/);
    expect(out).toMatchObject({ linkLive: true, sentTo: 'maria@client.test', sentBy: 'Astrid Rivas', items: ['As-Builts', 'Survey'] });
  });

  it('uses the office’s own template: subject, intro, document explanations, closing (Dec 4)', async () => {
    const { service, sent } = setup(JSON.stringify({
      subject: 'Documents for {project}', intro: 'Here is what we need.', documentsHeading: 'Please send',
      definitions: { 'as-builts': 'Plans of the house as built — not the original design.', Survey: '' }, moreDocuments: '', closing: 'Thanks! The link lasts {days} days.',
    }));
    await service.send('PL-7', { note: '' }, actor);
    expect(sent[0].subject).toBe('Documents for Aquino Kitchen');
    expect(sent[0].html).toContain('Here is what we need.');
    expect(sent[0].html).toContain('Please send');
    expect(sent[0].html).toContain('Plans of the house as built — not the original design.');
    expect(sent[0].html).toContain('<b>Survey</b></li>');
    expect(sent[0].html).toContain('Thanks! The link lasts 30 days.');
    expect(sent[0].html).not.toContain('Anything else you have');
  });

  it('two groups: what they have, then the others "if you happen to have any"; none yet says so (Nov 28 deck)', () => {
    const tpl = readWelcome(null);
    const vars = { project: 'X', days: 30 };
    const have = welcomeBody({ tpl, vars, note: '', summary: [], items: ['As-Builts', 'Finish Selections'] });
    expect(have).toContain('Documents you have');
    expect(have).toContain('We understand you have the following');
    expect(have).toContain('Other documents that would help');
    expect(have).toContain('If you happen to have any of these');
    expect(have.indexOf('<b>As-Builts</b>')).toBeLessThan(have.indexOf('Other documents that would help'));
    expect(have.indexOf('<b>Survey</b>')).toBeGreaterThan(have.indexOf('Other documents that would help'));
    expect(have.match(/<b>As-Builts<\/b>/g)).toHaveLength(1);
    const none = welcomeBody({ tpl, vars, note: '', summary: [], items: [] });
    expect(none).not.toContain('Documents you have');
    expect(none).toContain('may not have any of these files at this time');
    expect(none).toContain('<b>As-Builts</b>');
  });

  it('the page shows the project and what was asked for; uploads are filed under the item', async () => {
    const { service, fileRows } = setup();
    const { url } = await service.send('PL-7', {}, actor);
    const view = await service.publicView(tokenOf(url));
    expect(view).toMatchObject({ project: 'Aquino Kitchen', firstName: 'Maria', items: ['As-Builts', 'Survey'], uploaded: [] });
    const after = await service.publicUpload(tokenOf(url), [{ originalname: 'survey.pdf' }], 'Survey');
    expect(after.uploaded).toEqual([{ name: 'survey.pdf', item: 'Survey', at: '2026-09-26T10:00:00Z' }]);
    expect(fileRows[0].attachments[0]).toMatchObject({ stage: 'client_upload', stageName: 'Client: Survey' });
  });

  it('the client can send a link with a note instead of a file (Nov 28 deck)', async () => {
    const { service, fileRows } = setup();
    const { url } = await service.send('PL-7', {}, actor);
    const after = await service.publicLink(tokenOf(url), { url: 'www.dropbox.com/s/abc/plans', note: 'Full plan set from 2019', item: 'As-Builts' });
    expect(after.uploaded).toEqual([expect.objectContaining({ name: 'dropbox.com — Full plan set from 2019', item: 'As-Builts', link: true })]);
    expect(fileRows[0].attachments[0]).toMatchObject({ kind: 'link', url: 'https://www.dropbox.com/s/abc/plans', note: 'Full plan set from 2019', stage: 'client_upload', stageName: 'Client: As-Builts' });
    await expect(service.publicLink(tokenOf(url), { url: 'javascript:alert(1)' })).rejects.toThrow('web link');
    await expect(service.publicLink(tokenOf(url), { url: 'not a link' })).rejects.toThrow('web link');
  });

  it('a new email or turning the link off retires older links; a tampered token is refused', async () => {
    const { service } = setup();
    const first = await service.send('PL-7', {}, actor);
    const second = await service.send('PL-7', {}, actor);
    await expect(service.publicView(tokenOf(first.url))).rejects.toThrow('replaced or turned off');
    await expect(service.publicView(tokenOf(second.url))).resolves.toBeTruthy();
    await service.disable('PL-7');
    await expect(service.publicView(tokenOf(second.url))).rejects.toThrow('replaced or turned off');
    await expect(service.publicView('abc.def')).rejects.toThrow('isn’t valid');
  });

  it('won’t send without an email address', async () => {
    const { service } = setup();
    await expect(service.send('PL-7', { to: 'nope' }, actor)).rejects.toThrow('email');
  });

  it('the summary leaves out blanks and N/A', () => {
    expect(intakeSummary({ leadName: 'X', contractType: 'n/a', propertyType: '' } as any)).toEqual([['Project', 'X']]);
    // Dec 3: contact details and how they want to be reached.
    const rows = intakeSummary({ leadName: 'X', firstName: 'Jo', lastName: 'Lee', phone: '555', email: 'jo@x.com', preferredContactMatrix: { Email: 'Primary', 'Text Message': 'Primary', 'Cell Phone Call': 'Secondary', 'Video Call': 'No' } } as any);
    expect(rows).toContainEqual(['Your contact details', 'Jo Lee · 555 · jo@x.com']);
    expect(rows).toContainEqual(['How we’ll reach you', 'Primary: Email, Text Message · Secondary: Cell Phone Call']);
  });

  it('takes a big plan set in pieces and files it on the lead (Dec 3)', async () => {
    const { service, fileRows, pieces, sent } = setup();
    const out = await service.send('PL-7', { note: '' }, actor);
    const token = tokenOf(out.url);
    const size = 20 * 1024 * 1024;
    const start = await service.startChunked(token, { name: 'Plans.pdf', size, mimeType: 'application/pdf', item: 'As-Builts' });
    expect(start.chunkSize).toBe(8 * 1024 * 1024);
    let r: any = await service.putChunk(token, start.id, 0, Buffer.alloc(start.chunkSize));
    expect(r).toEqual({ done: false, received: start.chunkSize });
    r = await service.putChunk(token, start.id, start.chunkSize, Buffer.alloc(start.chunkSize));
    r = await service.putChunk(token, start.id, 2 * start.chunkSize, Buffer.alloc(size - 2 * start.chunkSize));
    expect(r.done).toBe(true);
    expect(pieces).toHaveLength(3);
    const att = fileRows[0].attachments.find((a: any) => a.driveId === 'd1');
    expect(att).toMatchObject({ name: 'Plans.pdf', stage: 'client_upload', stageName: 'Client: As-Builts' });
    expect(r.view.uploaded.some((u: any) => u.name === 'Plans.pdf')).toBe(true);
    await new Promise((ok) => setImmediate(ok));
    expect(sent.some((m) => /uploaded 1 file/.test(m.subject))).toBe(true);
  });

  it('refuses over 2 GB, blocked types, and a bad link', async () => {
    const { service } = setup();
    const token = tokenOf((await service.send('PL-7', { note: '' }, actor)).url);
    await expect(service.startChunked(token, { name: 'Huge.pdf', size: 3 * 1024 ** 3 })).rejects.toThrow(/2 GB/);
    await expect(service.startChunked(token, { name: 'x.exe', size: 30e6 })).rejects.toThrow();
    await expect(service.startChunked('nope', { name: 'a.pdf', size: 30e6 })).rejects.toThrow(/isn’t valid/);
  });
});
