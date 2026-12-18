import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deliveryCode, previousStage, slaState, stageBlockedFor, STAGE_KEYS, stageDays, dayCount, proposalDates } from './pipeline';

describe('deliveryCode', () => {
  it('reads the code in brackets at the end', () => {
    expect(deliveryCode('Build Only (BO)')).toBe('BO');
    expect(deliveryCode('Design + Build (DB) ')).toBe('DB');
    expect(deliveryCode('Design + Build')).toBe('');
    expect(deliveryCode(undefined)).toBe('');
  });
  it('a contract with no code is never blocked', () => {
    expect(stageBlockedFor(undefined, 'site_visit')).toBe(false);
  });
});

describe('slaState', () => {
  const NOW = Date.parse('2026-10-05T12:00:00Z');
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); });
  afterEach(() => { vi.useRealTimers(); });
  const sla = { new_lead: 1, proposal: 7 };

  it('counts down hours on the last day', () => {
    const s = slaState({ stage: 'new_lead', stageEnteredAt: new Date(NOW - 20 * 3600000).toISOString() }, sla)!;
    expect(s.overdue).toBe(false);
    expect(s.label).toBe('4h left');
    expect(s.dueSoon).toBe(true);
  });
  it('shows days over once the target has passed', () => {
    const s = slaState({ stage: 'proposal', stageEnteredAt: new Date(NOW - 10 * 86400000).toISOString() }, sla)!;
    expect(s.overdue).toBe(true);
    expect(s.label).toBe('3d over');
  });
  it('falls back to daysInStage when the stage clock is missing', () => {
    expect(slaState({ stage: 'proposal', daysInStage: 2 }, sla)!.label).toBe('5d left');
  });
  it('has no target for held/closed stages, unknown stages or bad dates', () => {
    expect(slaState({ stage: 'proposal', daysInStage: 1 }, sla, { isHold: true } as never)).toBeNull();
    expect(slaState({ stage: 'zoning', daysInStage: 1 }, sla)).toBeNull();
    expect(slaState({ stage: 'proposal', stageEnteredAt: 'not a date' }, sla)).toBeNull();
  });
});

describe('previousStage', () => {
  it('steps back to the nearest earlier stage the lead may be in', () => {
    const at = STAGE_KEYS.indexOf('site_visit');
    expect(previousStage(at)?.key).toBe('project_fit');
    expect(previousStage(at, (k) => k === 'project_fit')?.key).toBe('virtual_ff');
  });
  it('has nowhere to go from the first stage, or from hold and closed', () => {
    expect(previousStage(0)).toBeNull();
    expect(previousStage(STAGE_KEYS.length)).toBeNull();
    expect(previousStage(14)).toBeNull();
  });
});

describe('Dec 4: stage days and the proposal date', () => {
  const day = 86400000;
  const t0 = Date.parse('2026-12-01T09:00:00Z');
  const at = (d: number) => new Date(t0 + d * day).toISOString();
  const deal = { stage: 'initial_questions', stageEnteredAt: at(3), timeline: [
    { date: '', at: at(0), action: 'New lead created — Addition', role: 'System', type: 'auto' as const },
    { date: '', at: at(1), action: 'Moved to Contact Attempted', role: 'Astrid', type: 'auto' as const },
    { date: '', at: at(3), action: 'Moved to Initial Questions', role: 'Astrid', type: 'auto' as const },
  ] };
  it('adds up the days in each stage from the timeline', () => {
    const d = stageDays(deal, t0 + 5 * day);
    expect(Math.round(d.new_lead)).toBe(1);
    expect(Math.round(d.contact_attempted)).toBe(2);
    expect(Math.round(d.initial_questions)).toBe(2);
    expect(dayCount(0.05)).toBe(0); expect(dayCount(0.4)).toBe(1); expect(dayCount(7.6)).toBe(8);
  });
  it('plans the proposal from the targets, and trends it later when a stage runs over', () => {
    const sla = { new_lead: 1, contact_attempted: 2, initial_questions: 3, virtual_ff: 5, project_fit: 3, site_visit: 5, zoning: 7, proposal: 7, client_approval: 10 };
    const onTime = proposalDates(deal, sla, t0 + 4 * day)!;
    expect(new Date(onTime.planned).toISOString().slice(0, 10)).toBe('2026-12-27'); // 1+2+3+5+3+5+7 = 26 days
    expect(onTime.behind).toBe(false);
    const late = proposalDates(deal, sla, t0 + 9 * day)!; // 6 days in a 3-day stage
    expect(late.behind).toBe(true);
    expect(Math.round((late.trending! - late.planned) / day)).toBe(3);
  });
});

import { isOpenDeal } from './pipeline';
describe('isOpenDeal', () => {
  it('counts only deals that are not archived, closed or on hold', () => {
    expect(isOpenDeal({ stage: STAGE_KEYS[0] })).toBe(true);
    expect(isOpenDeal({ stage: 'hold_3m' })).toBe(false);
    expect(isOpenDeal({ stage: 'cold' })).toBe(false);
    expect(isOpenDeal({ stage: STAGE_KEYS[0], archived: true })).toBe(false);
  });
});
