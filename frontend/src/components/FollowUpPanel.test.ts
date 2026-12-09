import { describe, expect, it } from 'vitest';
import { outcomesFor } from './FollowUpPanel';

describe('contact attempt outcomes (Dec 3)', () => {
  it('a call can leave a voicemail and is never "no reply"', () => {
    expect(outcomesFor('out', 'Called')).toContain('Left voicemail');
    expect(outcomesFor('out', 'Called')).not.toContain('No reply');
  });
  it('a text or email gets no reply rather than no answer', () => {
    expect(outcomesFor('out', 'SMS')[0]).toBe('No reply');
    expect(outcomesFor('out', 'Email')).not.toContain('No answer');
    expect(outcomesFor('out', 'Email')).not.toContain('Left voicemail');
  });
  it('them getting in touch keeps its own list', () => {
    expect(outcomesFor('in', 'Called')).toContain('Wants to talk');
  });
});
