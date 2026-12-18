import { removalCheck } from './removal-check';

describe('before deleting a user', () => {
  it('counts their open tasks (board and log) and the project roles they hold', () => {
    const r = removalCheck('U-J',
      [{ title: 'Order tile', assigneeId: 'U-J' }, { title: 'Done one', assigneeId: 'U-J', completed: true }, { title: 'Someone else', assigneeId: 'U-A' }],
      [{ subject: 'Call the city', assignedToId: 'U-J', status: 'Open' }, { subject: 'Old', assignedToId: 'U-J', status: 'Closed' }],
      [{ name: 'HŌM Cafe', roles: { projectManager: 'U-J', superintendent: 'U-G' } }, { name: 'Old job', roles: { foreman: 'U-J' }, archivedAt: '2026-01-01' }]);
    expect(r).toEqual({ openTasks: 2, openTaskTitles: ['Order tile', 'Call the city'], projectRoles: [{ project: 'HŌM Cafe', role: 'Project manager' }] });
    expect(removalCheck('U-X', [], [], [])).toEqual({ openTasks: 0, openTaskTitles: [], projectRoles: [] });
  });
});
