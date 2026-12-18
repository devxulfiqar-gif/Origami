import { describe, expect, it } from 'vitest';
import { removalMessage } from './userRemoval';

describe('deleting a user', () => {
  it('says their work stays and names what is still theirs', () => {
    const m = removalMessage({ id: 'U-J', name: 'Jerrod', openTasks: 4, openTaskTitles: ['Order tile', 'Call the city', 'Hood', 'Fourth'], projectRoles: [{ project: 'HŌM Cafe', role: 'Project manager' }] });
    expect(m).toMatch(/comments, history, files and reports stay/);
    expect(m).toMatch(/4 open tasks are still assigned to them \(Order tile; Call the city; Hood; …\)/);
    expect(m).toMatch(/Project manager on HŌM Cafe/);
    expect(removalMessage({ id: 'U-X', name: 'Test', openTasks: 0, openTaskTitles: [], projectRoles: [] })).not.toMatch(/open task|pick someone/);
  });
});
