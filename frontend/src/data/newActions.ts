/**
 * What "+ New" offers (Dec 10 UI review, Phase 2): one place to start any
 * common record, instead of finding its page first. Each entry opens that
 * page's own create form (`?new=1`), so the forms and their rules are the
 * ones people already use. Filtered by what the person may manage.
 */
export interface NewAction { key: string; label: string; hint: string; to: string; words: string }

type Can = (moduleKey: string, action?: 'view' | 'manage') => boolean;

export function newActions(can: Can, who: { internal: boolean; superintendent: boolean }): NewAction[] {
  if (!who.internal) return [];
  const all: (NewAction & { ok: boolean })[] = [
    { key: 'task', label: 'Task', hint: 'Something to do, with a due date', to: '#task', words: 'task todo action', ok: can('tasks', 'manage') },
    { key: 'rfi', label: 'RFI', hint: 'A question for the design team', to: '/rfis?new=1', words: 'rfi request for information question', ok: can('rfis', 'manage') },
    { key: 'meeting', label: 'Meeting', hint: 'Schedule one, then turn notes into actions', to: '/meetings?open=new', words: 'meeting schedule', ok: can('meetings', 'manage') },
    { key: 'call', label: 'Log a call', hint: 'A call that already happened', to: '/meetings?log=call', words: 'call phone log', ok: can('meetings', 'manage') },
    { key: 'co', label: 'Change order', hint: 'Starts as a change event, then priced and approved', to: '/changeorders?new=1', words: 'change order co', ok: can('changeorders', 'manage') },
    { key: 'lead', label: 'Lead', hint: 'A new enquiry or referral', to: '/pipeline?new=1', words: 'lead enquiry inquiry referral crm deal', ok: can('pipeline', 'manage') },
    { key: 'daily', label: 'Daily report', hint: 'Today’s report for your site', to: '/daily-log', words: 'daily report log field site', ok: who.superintendent },
  ];
  return all.filter((a) => a.ok).map((a) => ({ key: a.key, label: a.label, hint: a.hint, to: a.to, words: a.words }));
}

/** Actions whose words or label start with what was typed ("new rfi", "rfi", "log a call"). */
export function matchNewActions(actions: NewAction[], typed: string): NewAction[] {
  const q = typed.trim().toLowerCase().replace(/^(new|add|create)\s*/, '');
  if (!q) return /^(new|add|create)\b/i.test(typed.trim()) ? actions : [];
  return actions.filter((a) => (a.label.toLowerCase() + ' ' + a.words).split(/\s+/).some((w) => w.startsWith(q)) || a.label.toLowerCase().startsWith(q));
}
