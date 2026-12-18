import { scopeTasks, sharedWithTier } from './viewer.util';

/** Dec 10 (HOM Café): items ticked for an outside account's side show on their projects, not only when assigned. */
describe('tasks shared by tick', () => {
  const ext = { sub: 'U-X', name: 'Ext Super', email: 'x@sub.com', roleKey: 'r_external_super', tier: 'consultant' } as any;
  const client = { sub: 'U-C', name: 'Client', email: 'c@x.com', roleKey: 'client', tier: 'client' } as any;
  const rows = [
    { id: 'a', title: 'All three', tags: ['internal', 'client', 'external'], projectId: 1, assigneeId: 'U-S' },
    { id: 'b', title: 'Internal', tags: ['internal'], projectId: 1, assigneeId: 'U-S' },
    { id: 'c', title: 'Client only', tags: ['client'], projectId: 1, assigneeId: 'U-S' },
    { id: 'd', title: 'Other project', tags: ['external'], projectId: 2, assigneeId: 'U-S' },
    { id: 'e', title: 'External + Financial', tags: ['external', 'financial'], projectId: 1, assigneeId: 'U-S' },
    { id: 'f', title: 'Untagged, theirs', tags: [], projectId: 1, assigneeId: 'U-X' },
    { id: 'g', title: 'Untagged, someone else', tags: [], projectId: 1, assigneeId: 'U-S' },
  ];
  const onP1 = (t: any) => t.projectId === 1;
  const ids = (r: any[]) => r.map((t) => t.id).sort();

  it('sharedWithTier picks the side and keeps Financial out', () => {
    expect(sharedWithTier(['external'], 'consultant')).toBe(true);
    expect(sharedWithTier(['client'], 'consultant')).toBe(false);
    expect(sharedWithTier(['client'], 'client')).toBe(true);
    expect(sharedWithTier(['external', 'financial'], 'consultant')).toBe(false);
    expect(sharedWithTier(null, 'consultant')).toBe(false);
  });

  it('an outside account sees External-ticked items on its projects, plus its own', () => {
    expect(ids(scopeTasks(rows, ext, onP1))).toEqual(['a', 'f']);
  });

  it('a client sees Client-ticked items on its projects, plus its own', () => {
    expect(ids(scopeTasks(rows, client, onP1))).toEqual(['a', 'c']);
  });

  it('without a project check (My Tasks) only their own items show', () => {
    expect(ids(scopeTasks(rows, ext))).toEqual(['f']);
  });

  it('staff are not narrowed', () => {
    expect(scopeTasks(rows, { ...ext, tier: 'internal' }, onP1)).toHaveLength(rows.length);
  });

  it('subtasks of a shared (not assigned) task show only when shared themselves', () => {
    const tree = [
      { id: 'p', tags: ['external'], projectId: 1, assigneeId: 'U-S' },
      { id: 'p1', parentId: 'p', tags: [], projectId: 1, assigneeId: 'U-S' },
      { id: 'p2', parentId: 'p', tags: ['external'], projectId: 1, assigneeId: 'U-S' },
    ];
    expect(ids(scopeTasks(tree, ext, onP1))).toEqual(['p', 'p2']);
  });
});
