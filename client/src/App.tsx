// ----------------------------------------------------------------------------
// Top-level component. Acts as a router with one decision:
//   - if /api/me returns the user → render <Account />
//   - otherwise                   → render <AuthGate /> (login/register)
//
// `refresh()` is passed down so that whenever the children change the auth
// state (register, sign-in, add/remove passkey), the parent re-fetches
// /api/me and the UI updates without any other state plumbing.
// ----------------------------------------------------------------------------

import { useCallback, useEffect, useState } from 'react';
import { AuthGate } from './pages/AuthGate.js';
import { Account } from './pages/Account.js';
import { api, type Me } from './api.js';

export function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  // Single source of truth for "am I logged in and what passkeys do I have?".
  // Called on mount and after any operation that mutates auth state.
  const refresh = useCallback(async () => {
    try {
      const data = await api.get<Me>('/api/me');
      setMe(data);
    } catch {
      setMe(null); // 401 from /api/me lands here
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  if (loading) return <main><div className="card">Loading…</div></main>;

  return (
    <main>
      {me
        ? <Account me={me} onChange={refresh} onLogout={() => setMe(null)} />
        : <AuthGate onAuthenticated={refresh} />}
    </main>
  );
}
