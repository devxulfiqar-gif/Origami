import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, session } from '../api';
import { PublicFrame, LinkProblem } from '../components/PublicFrame';

/**
 * Where a guest access link lands: no login form, just the token from the
 * URL. On success this stores a normal session -- from here on the guest is
 * using the ordinary app (their own dashboard, scoped by the People
 * directory entry the grant created), not a bespoke guest UI.
 */
export function GuestEntry() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) { setError('This link is missing its access code.'); return; }
    api.guestAccess.resolve(token)
      .then((res) => {
        session.set(res.token);
        // Full reload so the app boots fresh with the new session, same as after a normal login.
        window.location.href = '/dashboard';
      })
      .catch((e: Error) => setError(e.message));
  }, [token]);

  return (
    <PublicFrame width={480}>
      {error ? <LinkProblem message={error} /> : <div role="status" style={{ fontSize: 14, color: 'var(--muted)' }}>Signing you in…</div>}
    </PublicFrame>
  );
}
