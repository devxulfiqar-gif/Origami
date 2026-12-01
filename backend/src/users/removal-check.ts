/**
 * Nov 30 (Edward: "what happens if we delete a user?"): deleting only removes
 * the login -- their work stays -- but tasks still given to them stop showing
 * for anyone, and project roles point at no one. Before deleting, say what is
 * still theirs, so the office reassigns it or suspends them instead.
 */
export interface RemovalCheck { openTasks: number; openTaskTitles: string[]; projectRoles: { project: string; role: string }[] }

const ROLE_NAME: Record<string, string> = { projectManager: 'Project manager', superintendent: 'Superintendent', foreman: 'Foreman', principal: 'Principal', architect: 'Architect', estimator: 'Estimator' };
const roleName = (k: string) => ROLE_NAME[k] || k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());

export function removalCheck(
  userId: string,
  board: { title?: string; assigneeId?: string | null; completed?: boolean; archivedAt?: string | null; closedAt?: string | null }[],
  log: { subject?: string; assignedToId?: string | null; status?: string; archivedAt?: string | null; closedAt?: string | null }[],
  projects: { name: string; roles?: Record<string, string> | null; archivedAt?: string | null }[],
  closedStatuses: string[] = ['Closed'],
): RemovalCheck {
  const b = board.filter((t) => t.assigneeId === userId && !t.completed && !t.archivedAt && !t.closedAt);
  const l = log.filter((t) => t.assignedToId === userId && !t.archivedAt && !t.closedAt && !closedStatuses.includes(String(t.status)));
  const titles = [...b.map((t) => t.title || ''), ...l.map((t) => t.subject || '')].filter(Boolean);
  const projectRoles = projects.filter((p) => !p.archivedAt)
    .flatMap((p) => Object.entries(p.roles || {}).filter(([, id]) => id === userId).map(([k]) => ({ project: p.name, role: roleName(k) })));
  return { openTasks: b.length + l.length, openTaskTitles: titles.slice(0, 5), projectRoles };
}
