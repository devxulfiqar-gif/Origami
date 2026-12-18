import { DailyLogsService, splitEquipment } from './daily-logs.service';

describe('daily report equipment list (Nov 28 deck, slide 25)', () => {
  it('splits a combined entry into one machine each', () => {
    expect(splitEquipment('Crane n Generator')).toEqual(['Crane', 'Generator']);
    expect(splitEquipment('Excavator & skid steer, compactor / light tower + pump and welder')).toEqual(['Excavator', 'skid steer', 'compactor', 'light tower', 'pump', 'welder']);
    expect(splitEquipment('CAT 308 excavator')).toEqual(['CAT 308 excavator']);
    expect(splitEquipment('  ')).toEqual([]);
  });

  it('lists company equipment in service and machines already logged on the project, once each', async () => {
    const logs = { find: async ({ where }: any) => (where.projectId === 16 ? [
      { sections: { equipment: { rows: [{ equipment: 'Crane n Generator' }, { equipment: 'crane' }] } } },
      { sections: null },
    ] : []) };
    const assets = { find: async () => [
      { name: 'Skid steer', assetTag: 'AST-0007', category: 'equipment', status: 'available' },
      { name: 'Old loader', assetTag: 'AST-0001', category: 'equipment', status: 'retired' },
      { name: 'Laptop', assetTag: 'AST-0100', category: 'laptop', status: 'issued' },
      { name: 'F-250', assetTag: '', category: 'vehicle', status: 'issued' },
    ] };
    const svc = new DailyLogsService(logs as any, {} as any, undefined, undefined, undefined, undefined, assets as any);
    expect(await svc.equipmentNames(16)).toEqual([
      { name: 'Crane', source: 'project' }, { name: 'F-250', source: 'company' },
      { name: 'Generator', source: 'project' }, { name: 'Skid steer (AST-0007)', source: 'company' },
    ]);
  });
});
