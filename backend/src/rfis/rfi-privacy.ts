/**
 * Dec 4 sync (Edward): "when somebody's working it's automatically private,
 * then they send it to us and we approve it." A new RFI is private -- only
 * whoever made it and its owner see it -- until they ask to publish it.
 * Then an administrator or a principal sees it too, and publishing it makes
 * it a normal RFI everyone on the project sees (and that can be sent).
 * RFIs from before this have no flag and stay public.
 */
export const RFI_APPROVERS = ['admin', 'principal'];
export const isRfiApprover = (roleKey?: string | null) => RFI_APPROVERS.includes(String(roleKey || ''));

type Me = { id?: string; roleKey?: string };
type Row = { isPrivate?: boolean | null; ownerId?: string | null; createdById?: string | null; publishRequestedAt?: string | null };

export const isMine = (r: Row, me: Me) => !!me.id && (r.ownerId === me.id || r.createdById === me.id);

export function canSeeRfi(r: Row, me: Me): boolean {
  if (!r.isPrivate) return true;
  if (isMine(r, me)) return true;
  return !!r.publishRequestedAt && isRfiApprover(me.roleKey);
}

/** Where a private RFI stands, in words, for its badge. */
export function privacyState(r: Row): 'public' | 'private' | 'requested' {
  return !r.isPrivate ? 'public' : r.publishRequestedAt ? 'requested' : 'private';
}

/** For lists that go to other people (weekly log, daily report, All Files): only published RFIs. */
export const publicRfis = <T extends Row>(rows: T[]) => rows.filter((r) => !r.isPrivate);
