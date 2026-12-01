import { api } from '../api';

export interface RemovalCheck { id: string; name: string; status?: string; openTasks: number; openTaskTitles: string[]; projectRoles: { project: string; role: string }[] }

/** The warning shown before deleting a user (Nov 30): their work stays, but what is still theirs needs a new owner. */
export function removalMessage(c: RemovalCheck): string {
  const lines = [`Delete ${c.name}?`, '', 'Their comments, history, files and reports stay — only the login is removed, and it can’t be brought back.'];
  if (c.openTasks) lines.push('', `${c.openTasks} open task${c.openTasks === 1 ? ' is' : 's are'} still assigned to them${c.openTaskTitles.length ? ` (${c.openTaskTitles.slice(0, 3).join('; ')}${c.openTasks > 3 ? '; …' : ''})` : ''} — nobody will see ${c.openTasks === 1 ? 'it' : 'them'} in “My tasks” until reassigned.`);
  if (c.projectRoles.length) lines.push('', `They are ${c.projectRoles.slice(0, 4).map((r) => `${r.role} on ${r.project}`).join(', ')}${c.projectRoles.length > 4 ? ', …' : ''} — pick someone else there.`);
  return lines.join('\n');
}

/**
 * Remove a user safely: first offer Suspend (blocks sign-in, keeps everything
 * linked, can be undone); only a second, explicit yes deletes the login.
 */
export async function removeUserSafely(u: { id: string; name: string }, h: { suspend: () => Promise<unknown>; done: (msg: string) => void; fail: (msg: string) => void; ask?: (msg: string) => boolean }) {
  const ask = h.ask || ((m: string) => window.confirm(m));
  let c: RemovalCheck;
  try { c = await api.users.removalCheck(u.id); } catch { c = { id: u.id, name: u.name, openTasks: 0, openTaskTitles: [], projectRoles: [] }; }
  if (c.status !== 'suspended' && ask(`Suspend ${c.name} instead? (recommended)\n\nThey can’t sign in, everything stays linked to them, and you can set them Active again any time.\n\nOK = Suspend · Cancel = more options`)) {
    try { await h.suspend(); h.done(`${c.name} suspended`); } catch (e) { h.fail((e as Error).message || 'Could not suspend'); }
    return 'suspended';
  }
  if (!ask(removalMessage(c) + '\n\nOK = Delete permanently · Cancel = keep')) return 'kept';
  try { await api.users.remove(u.id); h.done(`${c.name} deleted`); return 'deleted'; } catch (e) { h.fail((e as Error).message || 'Could not delete'); return 'failed'; }
}
