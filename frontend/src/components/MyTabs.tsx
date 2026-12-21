import { NavLink } from 'react-router-dom';

/** The pages that sit under My Work, in the order of their tabs (Dec 18 sync). */
export const MY_TABS = [
  { route: 'my-work', label: 'My Queue' },
  { route: 'my-calendar', label: 'My Calendar' },
  { route: 'my-timesheet', label: 'My Timesheets' },
  { route: 'mail', label: 'My Mail' },
];

/** Flip between what's waiting on me and my calendar, timesheets and mail. */
export function MyTabs({ routes }: { routes: Set<string> }) {
  return (
    <nav aria-label="My Work" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
      {MY_TABS.filter((t) => routes.has(t.route)).map((t) => (
        <NavLink key={t.route} to={`/${t.route}`}
          style={({ isActive }) => ({ padding: '8px 16px', borderRadius: 999, fontSize: 13, fontWeight: 700, textDecoration: 'none', border: '1px solid ' + (isActive ? 'var(--forest)' : 'rgba(var(--rgb-shade), 0.12)'), background: isActive ? 'var(--forest)' : 'var(--surface)', color: isActive ? '#fff' : 'var(--body)' })}>
          {t.label}
        </NavLink>
      ))}
    </nav>
  );
}
