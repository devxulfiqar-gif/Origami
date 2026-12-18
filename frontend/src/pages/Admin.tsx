import { useMemo, useState } from 'react';
import { api } from '../api';
import { removeUserSafely } from '../data/userRemoval';
import { useApp } from '../AppContext';
import { useWindowWidth } from '../useWindowWidth';
import { useTheme } from '../theme';
import { UnlinkedLogins } from '../components/UnlinkedLogins';
import { DuplicateRoles } from '../components/DuplicateRoles';
import { AccessBoard } from '../components/AccessBoard';
import {
  MODULES, TIERS, TIER_STYLE, STATUS_STYLE, FIN_ACTIONS,
  type Role, type User, type Tier, type UserStatus,
} from '../data/users';

const BG = 'var(--font-display)';
const inputStyle: React.CSSProperties = {
  boxSizing: 'border-box', padding: '8px 10px', borderRadius: 8,
  border: '1px solid rgba(var(--rgb-shade), 0.14)', background: 'var(--surface)', fontFamily: 'inherit',
  fontSize: 13, color: 'var(--ink)', outline: 'none',
};

const SECTIONS = [
  { group: 'Access', items: [{ key: 'users', label: 'Users' }, { key: 'roles', label: 'Roles & Permissions' }] },
];

export function Admin() {
  const isMobile = useWindowWidth() < 768;
  const { can } = useApp();
  const [active, setActive] = useState('users');
  const readOnly = !can('users', 'manage');
  const [theme] = useTheme();

  const nav = (
    <div style={{ flexShrink: 0, width: isMobile ? '100%' : 240 }}>
      {SECTIONS.map((sec) => (
        <div key={sec.group} style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--muted)', padding: '0 12px 8px' }}>{sec.group}</div>
          {sec.items.map((it) => {
            const on = active === it.key;
            return (
              <div key={it.key} onClick={() => setActive(it.key)} style={{ padding: '9px 12px', borderRadius: 9, fontSize: 13, fontWeight: on ? 700 : 500, cursor: 'pointer', color: on ? 'var(--ink)' : 'var(--body)', background: on ? 'var(--c-e7f0e8)' : 'transparent', borderLeft: '3px solid ' + (on ? 'var(--success)' : 'transparent'), marginBottom: 2 }}>{it.label}</div>
            );
          })}
        </div>
      ))}
    </div>
  );

  if (theme === 'coterie') return <AccessBoard readOnly={readOnly} />;

  return (
    <div style={{ padding: '4px 4px 40px', animation: 'fadeIn 0.3s ease' }}>
      <div style={{ fontFamily: BG, fontWeight: 700, fontSize: 22, color: 'var(--ink)', marginBottom: 4 }}>User Access &amp; Roles</div>
      <div style={{ fontSize: 13, color: 'var(--c-5c6b65)', marginBottom: 20 }}>Manage accounts (Internal, Client, Third Party) and the roles that control what each can see. New users are emailed a link to set their own password — until they use it, or sign in with Google, the account stays <strong>Pending</strong>.</div>
      {readOnly && <div style={{ fontSize: 12, color: 'var(--c-8a6d12)', background: 'var(--amber-light)', borderRadius: 8, padding: '8px 12px', marginBottom: 16, display: 'inline-block' }}>Your role has view-only access to this page.</div>}
      <UnlinkedLogins canFix={!readOnly} />
      <DuplicateRoles canFix={!readOnly} />
      <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 16 : 28, alignItems: 'flex-start' }}>
        {nav}
        <div style={{ flex: 1, minWidth: 0, width: isMobile ? '100%' : 'auto' }}>
          {active === 'users' ? <UsersEditor readOnly={readOnly} /> : <RolesEditor readOnly={readOnly} />}
        </div>
      </div>
    </div>
  );
}

function pill(bg: string, color: string, label: string) {
  return <span style={{ fontSize: 10.5, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: bg, color }}>{label}</span>;
}

function UsersEditor({ readOnly }: { readOnly: boolean }) {
  const { users, roles, refreshAccess, toast } = useApp();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<Partial<User>>({ name: '', email: '', tier: 'internal', roleKey: '', status: 'pending' });
  // When the invitation email can't go out (Google not connected yet), we show
  // the link so an admin can pass it to the new user by other means.
  const [inviteNote, setInviteNote] = useState<{ email: string; sent: boolean; url?: string; error?: string } | null>(null);
  // Guards against a double-click creating two accounts for one person.
  const [saving, setSaving] = useState(false);

  const rolesForTier = (tier: Tier) => roles.filter((r) => r.tier === tier);

  const saveNew = () => {
    if (saving) return;
    if (!draft.name?.trim() || !draft.email?.trim() || !draft.roleKey) { toast('⚠ Name, email and role are required'); return; }
    if (users.some((u) => u.email.trim().toLowerCase() === draft.email!.trim().toLowerCase())) {
      toast('⚠ That email already has an account'); return;
    }
    setSaving(true);
    api.users.create(draft)
      .then((res: any) => {
        const invite = res?.invite ?? { sent: false };
        setInviteNote({ email: draft.email!.trim(), ...invite });
        toast(invite.sent ? `Invitation emailed to ${draft.email!.trim()}` : 'User added — invitation not sent');
        setAdding(false);
        setDraft({ name: '', email: '', tier: 'internal', roleKey: '', status: 'pending' });
        refreshAccess();
      })
      .catch((e: Error) => toast('⚠ ' + (e.message || 'Failed to add user')))
      .finally(() => setSaving(false));
  };

  const resend = (u: User) => {
    api.users.resendInvite(u.id)
      .then((res: any) => {
        const invite = res?.invite ?? { sent: false };
        setInviteNote({ email: u.email, ...invite });
        toast(invite.sent ? `Invitation re-sent to ${u.email}` : 'Invitation not sent');
        refreshAccess();
      })
      .catch((e: Error) => toast('⚠ ' + (e.message || 'Failed to send invitation')));
  };
  const patch = (u: User, p: Partial<User>) => {
    api.users.update(u.id, { ...u, ...p })
      .then(() => { refreshAccess(); toast('User updated'); })
      .catch((e: Error) => { toast('⚠ ' + (e.message || 'Failed to update')); refreshAccess(); });
  };
  // Nov 30: Suspend is offered first; deleting says what is still theirs (open tasks, project roles).
  const del = (u: User) => void removeUserSafely(u, {
    suspend: () => api.users.update(u.id, { ...u, status: 'suspended' }),
    done: (msg) => { toast(msg); refreshAccess(); },
    fail: (msg) => { toast('⚠ ' + msg); refreshAccess(); },
  });

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ fontFamily: BG, fontWeight: 700, fontSize: 18, color: 'var(--ink)' }}>Users <span style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 600 }}>({users.length})</span></div>
        {!readOnly && <div onClick={() => setAdding((a) => !a)} style={{ padding: '9px 16px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: 'pointer', background: adding ? 'var(--mist)' : 'var(--forest)', color: adding ? 'var(--forest)' : 'white' }}>{adding ? 'Cancel' : '+ Add user'}</div>}
      </div>

      {adding && !readOnly && (
        <div style={{ background: 'var(--surface)', border: '1px solid rgba(var(--rgb-shade), 0.08)', borderRadius: 'var(--r-12)', padding: 14, marginBottom: 16, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <Field label="Name"><input style={{ ...inputStyle, width: 160 }} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
          <Field label="Email"><input style={{ ...inputStyle, width: 200 }} value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} /></Field>
          <Field label="Tier"><select style={{ ...inputStyle, width: 130 }} value={draft.tier} onChange={(e) => setDraft({ ...draft, tier: e.target.value as Tier, roleKey: '' })}>{TIERS.map((t) => <option key={t} value={t}>{TIER_STYLE[t].label}</option>)}</select></Field>
          <Field label="Role"><select style={{ ...inputStyle, width: 170 }} value={draft.roleKey} onChange={(e) => setDraft({ ...draft, roleKey: e.target.value })}><option value="">Select…</option>{rolesForTier(draft.tier as Tier).map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</select></Field>
          <Field label="Status"><select style={{ ...inputStyle, width: 130 }} value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as UserStatus })}>{(['active', 'pending', 'suspended'] as UserStatus[]).map((s) => <option key={s} value={s}>{STATUS_STYLE[s].label}</option>)}</select></Field>
          <div onClick={saveNew} style={{ padding: '9px 18px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: saving ? 'default' : 'pointer', background: saving ? 'var(--c-9ab0a4)' : 'var(--success)', color: 'white' }}>{saving ? 'Saving…' : 'Save'}</div>
        </div>
      )}

      {inviteNote && (
        <div style={{ background: inviteNote.sent ? '#D8ECD9' : 'var(--amber-light)', border: '1px solid rgba(var(--rgb-shade), 0.08)', borderRadius: 'var(--r-12)', padding: '12px 14px', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: inviteNote.sent ? 'var(--c-1e6b36)' : 'var(--c-8a6d12)', flex: 1 }}>
              {inviteNote.sent
                ? `Invitation emailed to ${inviteNote.email} — they can set their password from the link.`
                : `Could not email ${inviteNote.email}${inviteNote.error ? ': ' + inviteNote.error : '.'}`}
            </div>
            <div onClick={() => setInviteNote(null)} style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--body)', cursor: 'pointer' }}>Dismiss</div>
          </div>
          {!inviteNote.sent && inviteNote.url && (
            <div style={{ marginTop: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--c-8a6d12)', marginBottom: 4 }}>Send them this link instead</div>
              <div style={{ fontSize: 11.5, color: 'var(--ink)', wordBreak: 'break-all', background: 'var(--surface)', borderRadius: 8, padding: '8px 10px' }}>{inviteNote.url}</div>
            </div>
          )}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {users.map((u) => {
          const ts = TIER_STYLE[u.tier]; const ss = STATUS_STYLE[u.status];
          return (
            <div key={u.id} style={{ background: 'var(--surface)', border: '1px solid rgba(var(--rgb-shade), 0.07)', borderRadius: 'var(--r-12)', padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ minWidth: 170, flex: '1 1 170px' }}>
                {readOnly ? (
                  <>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--ink)' }}>{u.name}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{u.email}</div>
                  </>
                ) : (
                  <>
                    {/* Saved on blur, and only when the value actually changed —
                        re-sending the same email would trip the duplicate check. */}
                    <input
                      key={'n' + u.id}
                      defaultValue={u.name}
                      onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== u.name) patch(u, { name: v }); else e.target.value = u.name; }}
                      style={{ ...inputStyle, width: '100%', padding: '3px 6px', border: '1px solid transparent', background: 'transparent', fontSize: 13.5, fontWeight: 700, color: 'var(--ink)' }}
                      onFocus={(e) => { e.target.style.border = '1px solid rgba(var(--rgb-shade), 0.14)'; e.target.style.background = 'white'; }}
                      onBlurCapture={(e) => { e.target.style.border = '1px solid transparent'; e.target.style.background = 'transparent'; }}
                    />
                    <input
                      key={'e' + u.id}
                      defaultValue={u.email}
                      onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== u.email) patch(u, { email: v }); else e.target.value = u.email; }}
                      style={{ ...inputStyle, width: '100%', padding: '3px 6px', border: '1px solid transparent', background: 'transparent', fontSize: 11.5, color: 'var(--muted)' }}
                      onFocus={(e) => { e.target.style.border = '1px solid rgba(var(--rgb-shade), 0.14)'; e.target.style.background = 'white'; }}
                      onBlurCapture={(e) => { e.target.style.border = '1px solid transparent'; e.target.style.background = 'transparent'; }}
                    />
                    {/* Other addresses that are also this person (Nov 13), e.g. apogeec.com: sign-in and records match any. */}
                    <input
                      key={'a' + u.id + (u.altEmails || []).join()}
                      defaultValue={(u.altEmails || []).join(', ')}
                      placeholder="+ other emails"
                      aria-label={`Other emails for ${u.name}`}
                      onBlur={(e) => { const list = e.target.value.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean); if (list.join() !== (u.altEmails || []).join()) patch(u, { altEmails: list }); }}
                      style={{ ...inputStyle, width: '100%', padding: '3px 6px', border: '1px solid transparent', background: 'transparent', fontSize: 11, color: 'var(--muted)' }}
                      onFocus={(e) => { e.target.style.border = '1px solid rgba(var(--rgb-shade), 0.14)'; e.target.style.background = 'white'; }}
                      onBlurCapture={(e) => { e.target.style.border = '1px solid transparent'; e.target.style.background = 'transparent'; }}
                    />
                  </>
                )}
              </div>
              {readOnly ? (
                <>{pill(ts.bg, ts.color, ts.label)}{pill('var(--sand)', 'var(--ink)', roles.find((r) => r.key === u.roleKey)?.name || u.roleKey)}{pill(ss.bg, ss.color, ss.label)}</>
              ) : (
                <>
                  <select style={{ ...inputStyle, width: 130 }} value={u.tier} onChange={(e) => patch(u, { tier: e.target.value as Tier })}>{TIERS.map((t) => <option key={t} value={t}>{TIER_STYLE[t].label}</option>)}</select>
                  <select style={{ ...inputStyle, width: 170 }} value={u.roleKey} onChange={(e) => patch(u, { roleKey: e.target.value })}>{rolesForTier(u.tier).map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}{!rolesForTier(u.tier).some((r) => r.key === u.roleKey) && <option value={u.roleKey}>{u.roleKey}</option>}</select>
                  <select style={{ ...inputStyle, width: 130 }} value={u.status} onChange={(e) => patch(u, { status: e.target.value as UserStatus })}>{(['active', 'pending', 'suspended'] as UserStatus[]).map((s) => <option key={s} value={s}>{STATUS_STYLE[s].label}</option>)}</select>
                  <div onClick={() => resend(u)} title={u.hasPassword ? 'Email a password reset link' : 'Re-send the invitation email'} style={{ fontSize: 12, fontWeight: 600, color: 'var(--forest)', cursor: 'pointer', padding: '6px 10px' }}>{u.hasPassword ? 'Reset password' : 'Resend invite'}</div>
                  {u.tier === 'internal' && <span title={(u as any).twoFactor ? 'Two-step sign-in is on' : 'Sets up two-step sign-in at the next sign-in'} style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 999, background: (u as any).twoFactor ? 'var(--mint, #DDEFE2)' : 'var(--sand)', color: 'var(--ink)' }}>{(u as any).twoFactor ? '2-step on' : '2-step not set up'}</span>}
                  {(u as any).twoFactor && <div onClick={() => { if (window.confirm(`Reset two-step sign-in for ${u.name}? They set it up again at their next sign-in (e.g. after losing their phone).`)) api.auth.resetTwoFactor(u.id).then(() => { toast('Two-step sign-in reset'); refreshAccess(); }).catch((e: Error) => toast('⚠ ' + (e.message || 'Not reset'))); }} style={{ fontSize: 12, fontWeight: 600, color: 'var(--forest)', cursor: 'pointer', padding: '6px 10px' }}>Reset 2-step</div>}
                  <div onClick={() => del(u)} style={{ fontSize: 12, fontWeight: 600, color: '#8E2E0A', cursor: 'pointer', padding: '6px 10px' }}>Delete</div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function RolesEditor({ readOnly }: { readOnly: boolean }) {
  const { roles, refreshAccess, toast } = useApp();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [draft, setDraft] = useState<Role | null>(null);
  const [saving, setSaving] = useState(false);

  const selected = draft && draft.key === selectedKey ? draft : roles.find((r) => r.key === selectedKey) || null;

  const grouped = useMemo(() => {
    const byGroup: Record<string, typeof MODULES> = {};
    for (const m of MODULES) (byGroup[m.group] ||= []).push(m);
    return byGroup;
  }, []);

  const select = (r: Role) => { setSelectedKey(r.key); setDraft(JSON.parse(JSON.stringify(r))); };
  const setPerm = (moduleKey: string, action: 'view' | 'manage', val: boolean) => {
    if (!draft) return;
    const perms = { ...(draft.permissions || {}) };
    const prev = perms[moduleKey] || { view: false, manage: false };
    const cur = { view: prev.view, manage: prev.manage };
    cur[action] = val;
    if (action === 'manage' && val) cur.view = true;      // manage implies view
    if (action === 'view' && !val) cur.manage = false;    // no view ⇒ no manage
    perms[moduleKey] = cur;
    setDraft({ ...draft, permissions: perms });
  };
  const save = () => {
    if (!draft) return;
    setSaving(true);
    api.roles.update(draft.key, draft).then(() => { toast('Role saved'); refreshAccess(); }).catch((e: Error) => toast('⚠ ' + (e.message || 'Failed to save role'))).finally(() => setSaving(false));
  };
  // New role: a name and its type (Internal / Client / Third Party).
  const [adding, setAdding] = useState<{ name: string; tier: Tier } | null>(null);
  const addRole = () => {
    if (!adding) return;
    const name = adding.name.trim(); if (!name) { toast('⚠ Give the role a name'); return; }
    api.roles.create({ name, tier: adding.tier, permissions: {} }).then(() => { toast('Role created'); setAdding(null); refreshAccess(); }).catch((e: Error) => toast('⚠ ' + (e.message || 'Failed')));
  };
  const delRole = (r: Role) => { if (r.isSystem) { toast('System roles cannot be deleted'); return; } if (confirm(`Delete role "${r.name}"?`)) api.roles.remove(r.key).then(() => { toast('Role deleted'); setSelectedKey(null); setDraft(null); refreshAccess(); }).catch(() => toast('⚠ Failed')); };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ fontFamily: BG, fontWeight: 700, fontSize: 18, color: 'var(--ink)' }}>Roles &amp; Permissions</div>
        {!readOnly && !adding && <div onClick={() => setAdding({ name: '', tier: 'internal' })} style={{ padding: '9px 16px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: 'pointer', background: 'var(--c-d2ead3)', color: 'var(--forest)' }}>+ Add role</div>}
      </div>
      {adding && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14, padding: 12, borderRadius: 10, background: 'var(--surface)', border: '1px solid rgba(var(--rgb-shade), 0.07)' }}>
          <input autoFocus value={adding.name} placeholder="Role name" aria-label="Role name" onChange={(e) => setAdding({ ...adding, name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && addRole()} style={{ ...inputStyle, flex: '1 1 200px' }} />
          <select value={adding.tier} aria-label="Role type" onChange={(e) => setAdding({ ...adding, tier: e.target.value as Tier })} style={{ ...inputStyle, width: 160 }}>
            {TIERS.map((t) => <option key={t} value={t}>{TIER_STYLE[t].label}</option>)}
          </select>
          <div onClick={addRole} style={{ padding: '9px 16px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: 'pointer', background: 'var(--forest)', color: 'white' }}>Create role</div>
          <div onClick={() => setAdding(null)} style={{ padding: '9px 10px', fontSize: 13, cursor: 'pointer', color: 'var(--muted)' }}>Cancel</div>
        </div>
      )}

      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        {/* role list grouped by tier */}
        <div style={{ flex: '0 0 240px', minWidth: 220 }}>
          {TIERS.map((t) => (
            <div key={t} style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: TIER_STYLE[t].color, marginBottom: 6 }}>{TIER_STYLE[t].label}</div>
              {roles.filter((r) => r.tier === t).map((r) => {
                const on = r.key === selectedKey;
                return (
                  <div key={r.key} onClick={() => select(r)} style={{ padding: '9px 12px', borderRadius: 9, fontSize: 13, fontWeight: on ? 700 : 500, cursor: 'pointer', color: on ? 'var(--ink)' : 'var(--body)', background: on ? 'var(--c-e7f0e8)' : 'var(--surface)', border: '1px solid rgba(var(--rgb-shade), 0.06)', marginBottom: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>{r.name}</span>
                    {r.isSystem && <span style={{ fontSize: 8.5, color: 'var(--muted)' }}>system</span>}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* permission matrix for selected role */}
        <div style={{ flex: 1, minWidth: 280 }}>
          {!selected ? (
            <div style={{ fontSize: 13, color: 'var(--muted)', padding: '20px 0' }}>Select a role to edit its permissions.</div>
          ) : (
            <div style={{ background: 'var(--surface)', border: '1px solid rgba(var(--rgb-shade), 0.07)', borderRadius: 'var(--r-14)', padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 180 }}>
                  <input disabled={readOnly || selected.isSystem} value={selected.name} onChange={(e) => draft && setDraft({ ...draft, name: e.target.value })} style={{ ...inputStyle, width: '100%', fontWeight: 700, fontSize: 15 }} />
                  <input disabled={readOnly} value={selected.description || ''} placeholder="Description" onChange={(e) => draft && setDraft({ ...draft, description: e.target.value })} style={{ ...inputStyle, width: '100%', marginTop: 6, color: 'var(--c-5c6b65)' }} />
                </div>
                {readOnly || selected.isSystem
                  ? pill(TIER_STYLE[selected.tier].bg, TIER_STYLE[selected.tier].color, TIER_STYLE[selected.tier].label)
                  : <select value={selected.tier} aria-label="Role type" title="Its type can change while nobody has the role" onChange={(e) => draft && setDraft({ ...draft, tier: e.target.value as Tier })} style={{ ...inputStyle, width: 150 }}>
                      {TIERS.map((t) => <option key={t} value={t}>{TIER_STYLE[t].label}</option>)}
                    </select>}
              </div>

              {selected.key === 'admin' ? (
                <div style={{ fontSize: 12.5, color: 'var(--c-5c6b65)', background: 'var(--mist)', borderRadius: 8, padding: '10px 12px' }}>The Administrator role always has full access to every module.</div>
              ) : (
                <div style={{ border: '1px solid rgba(var(--rgb-shade), 0.06)', borderRadius: 10, overflow: 'hidden' }}>
                  <div style={{ display: 'flex', alignItems: 'center', padding: '8px 12px', background: '#F6F1E6', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)' }}>
                    <span style={{ flex: 1 }}>Module</span><span style={{ width: 56, textAlign: 'center' }}>View</span><span style={{ width: 66, textAlign: 'center' }}>Manage</span>
                  </div>
                  {Object.entries(grouped).map(([group, mods]) => (
                    <div key={group}>
                      <div style={{ padding: '6px 12px', fontSize: 10.5, fontWeight: 700, color: 'var(--forest)', background: 'var(--panel)' }}>{group}</div>
                      {mods.map((m) => {
                        const p = selected.permissions?.[m.key] || { view: false, manage: false };
                        return (
                          <div key={m.key} style={{ display: 'flex', alignItems: 'center', padding: '7px 12px', borderTop: '1px solid rgba(var(--rgb-shade), 0.04)' }}>
                            <span style={{ flex: 1, fontSize: 12.5, color: 'var(--ink)' }}>{m.label}</span>
                            <span style={{ width: 56, textAlign: 'center' }}><input type="checkbox" disabled={readOnly} checked={!!p.view} onChange={(e) => setPerm(m.key, 'view', e.target.checked)} /></span>
                            <span style={{ width: 66, textAlign: 'center' }}><input type="checkbox" disabled={readOnly} checked={!!p.manage} onChange={(e) => setPerm(m.key, 'manage', e.target.checked)} /></span>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}

              {selected.key !== 'admin' && (
                <div style={{ border: '1px solid rgba(var(--rgb-shade), 0.06)', borderRadius: 10, overflow: 'hidden', marginTop: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', padding: '8px 12px', background: '#F6F1E6', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)' }}>
                    <span style={{ flex: 1 }}>Financial actions</span><span style={{ width: 66, textAlign: 'center' }}>Allowed</span>
                  </div>
                  <div style={{ padding: '6px 12px', fontSize: 11.5, color: 'var(--muted)', background: 'var(--panel)' }}>
                    Finer control inside Project Finance. Until one is set, it follows Financial → Project “Manage”.
                  </div>
                  {FIN_ACTIONS.map(([key, name, hint]) => {
                    const own = selected.permissions?.[key];
                    const on = own ? !!own.manage : !!selected.permissions?.fin_project?.manage;
                    return (
                      <div key={key} style={{ display: 'flex', alignItems: 'center', padding: '7px 12px', borderTop: '1px solid rgba(var(--rgb-shade), 0.04)' }}>
                        <span style={{ flex: 1, fontSize: 12.5, color: 'var(--ink)' }}>{name}<span style={{ color: 'var(--muted)', fontSize: 11.5 }}> — {hint}{own ? '' : ' (inherited)'}</span></span>
                        <span style={{ width: 66, textAlign: 'center' }}><input type="checkbox" disabled={readOnly} checked={on} onChange={(e) => setPerm(key, 'manage', e.target.checked)} /></span>
                      </div>
                    );
                  })}
                </div>
              )}

              {!readOnly && (
                <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                  <div onClick={saving ? undefined : save} style={{ padding: '10px 20px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: saving ? 'default' : 'pointer', background: saving ? 'var(--c-9ab0a4)' : 'var(--forest)', color: 'white' }}>{saving ? 'Saving…' : 'Save Role'}</div>
                  {!selected.isSystem && <div onClick={() => delRole(selected)} style={{ padding: '10px 16px', borderRadius: 999, fontSize: 13, fontWeight: 600, cursor: 'pointer', border: '1px solid rgba(142,46,10,0.25)', color: '#8E2E0A' }}>Delete role</div>}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--muted)', marginBottom: 3 }}>{label}</div>
      {children}
    </div>
  );
}
