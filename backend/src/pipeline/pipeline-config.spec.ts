import { cleanConfig, readConfig, DEFAULT_AGENDA, stageOfSection } from './pipeline-config';
import { stageRoleKey } from '../tasks/stage-role';

describe('CRM stage settings (Dec 4)', () => {
  it('keeps only real stages, trims names, owners PC/PM, days 0–90', () => {
    const c = cleanConfig({ stageNames: { contact_attempted: '  First   contact ', nope: 'x', new_lead: 'New Lead' }, stageOwners: { contact_attempted: 'PM', new_lead: 'XX' }, slaDays: { new_lead: 1.3, zoning: 200, bogus: 3 }, defaultAgenda: ' Intro ' });
    expect(c.stageNames).toEqual({ contact_attempted: 'First contact' });
    expect(c.stageOwners).toEqual({ contact_attempted: 'PM' });
    expect(c.slaDays).toEqual({ new_lead: 1.5 });
    expect(c.defaultAgenda).toBe('Intro');
    expect(() => cleanConfig({ stageNames: { contact_attempted: 'New Lead' } })).toThrow(/can’t both be called/);
  });
  it('reads with defaults, and a renamed stage still finds its tasks and its new owner', () => {
    expect(readConfig({}).defaultAgenda).toBe(DEFAULT_AGENDA);
    const cfg = readConfig({ 'pipeline.stageNames': JSON.stringify({ contact_attempted: 'First contact' }), 'pipeline.stageOwners': JSON.stringify({ contact_attempted: 'PM' }) });
    expect(stageOfSection('First contact', cfg)?.key).toBe('contact_attempted');
    expect(stageOfSection('Contact Attempted', cfg)?.key).toBe('contact_attempted');
    expect(stageRoleKey(['section:First contact'], cfg)).toBe('projectManager');
    expect(stageRoleKey(['section:Contact Attempted'])).toBe('projectCoordinator');
  });
});
