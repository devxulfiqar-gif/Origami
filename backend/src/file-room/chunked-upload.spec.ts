import { FileRoomService, MAX_CHUNKED_BYTES } from './file-room.service';

/** Dec 4 sync: a 233 MB drawing failed; big files now go up in pieces through a resumable Drive upload. */
describe('large files in pieces', () => {
  const setup = () => {
    const rows: any[] = [{ id: 'old', projectId: 3, folderPath: ['Drawings'], name: 'A-201.pdf', groupId: null, isLatest: true }];
    const sent: { offset: number; len: number; total: number }[] = [];
    const svc = Object.create(FileRoomService.prototype) as any;
    svc.log = { log: () => undefined };
    svc.chunked = new Map();
    svc.files = { find: async () => rows, update: jest.fn(async () => undefined), create: (x: any) => x, save: async (x: any) => { rows.push(x); return x; } };
    svc.google = {
      isConnected: async () => true, folderForPath: async () => 'FOLDER', startResumable: async () => 'https://drive/session/1',
      putResumableChunk: async (_s: string, chunk: Buffer, offset: number, total: number) => { sent.push({ offset, len: chunk.length, total }); return offset + chunk.length >= total ? { done: true, file: { id: 'D1', size: String(total), mimeType: 'application/pdf' } } : { done: false, received: offset + chunk.length }; },
    };
    svc.projectName = async () => 'Cole Valley';
    svc.assertAllowed = () => undefined;
    svc.defaultAccess = async () => 'client';
    svc.hydrate = (f: any) => f;
    return { svc, rows, sent };
  };

  it('stores a 233 MB drawing as the next revision of its document, piece by piece', async () => {
    const { svc, rows, sent } = setup();
    const size = 233_503 * 1024;
    const s = await svc.startChunked(3, ['Drawings'], { name: 'A-201.pdf', size, mimeType: 'application/pdf' }, { name: 'Edward', id: 'U-1' });
    expect(s.chunkSize).toBe(8 * 1024 * 1024);
    let offset = 0; let last: any;
    while (offset < size) {
      const len = Math.min(s.chunkSize, size - offset);
      last = await svc.putChunk(s.id, offset, Buffer.alloc(len), { name: 'Edward', id: 'U-1' });
      offset = last.received;
    }
    expect(last.done).toBe(true);
    expect(sent).toHaveLength(Math.ceil(size / s.chunkSize));
    expect(last.file).toMatchObject({ name: 'A-201.pdf', driveId: 'D1', size, isLatest: true, uploadedBy: 'Edward' });
    expect(last.file.groupId).toBeTruthy(); // a new revision of the same-named drawing
    expect(rows.at(-1).id).toBe(last.file.id);
    await expect(svc.putChunk(s.id, 0, Buffer.alloc(1), { name: 'Edward', id: 'U-1' })).rejects.toThrow(/expired/);
  });

  it('asks the browser to resend from where Drive is, refuses someone else, and caps the size', async () => {
    const { svc } = setup();
    const s = await svc.startChunked(3, ['Photos'], { name: 'big.mov', size: 20 * 1024 * 1024, mimeType: 'video/quicktime' }, { name: 'Ed', id: 'U-1' });
    expect(await svc.putChunk(s.id, 999, Buffer.alloc(10), { name: 'Ed', id: 'U-1' })).toEqual({ done: false, received: 0 });
    await expect(svc.putChunk(s.id, 0, Buffer.alloc(10), { name: 'Kai', id: 'U-2' })).rejects.toThrow(/someone else/);
    await expect(svc.startChunked(3, [], { name: 'huge.zip', size: MAX_CHUNKED_BYTES + 1 }, { name: 'Ed' })).rejects.toThrow(/larger than 2 GB/);
  });
});
