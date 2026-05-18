// ----------------------------------------------------------------------------
// Account page — shown once the user is authenticated.
//
// Lists the user's passkeys and lets them:
//   - register an additional passkey (reuses the registration ceremony,
//     this time scoped to the session — see addPasskey below)
//   - delete a passkey
//   - log out
// ----------------------------------------------------------------------------

import { useState } from 'react';
import { startRegistration } from '@simplewebauthn/browser';
import { api, type Me } from '../api.js';

type Props = { me: Me; onChange: () => void; onLogout: () => void };

export function Account({ me, onChange, onLogout }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Run the registration ceremony for the already-authenticated user.
   *
   * Crucially we do NOT send a username — the server resolves the identity
   * from `req.session.loggedInUser`. That prevents a logged-in attacker
   * from registering a passkey under a different user's account by tampering
   * with the request body.
   */
  async function addPasskey() {
    setError(null);
    setBusy(true);
    try {
      const options = await api.post<any>('/api/register/options', {});
      const response = await startRegistration({ optionsJSON: options });
      await api.post('/api/register/verify', { response, label: prompt('Label?') || 'New passkey' });
      onChange();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  /** Delete a passkey by its credential ID. Server confirms it belongs to the logged-in user. */
  async function remove(id: string) {
    setError(null);
    setBusy(true);
    try {
      await api.del(`/api/credentials/${encodeURIComponent(id)}`);
      onChange();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  /** End the session for this browser. Registered passkeys remain valid. */
  async function logout() {
    await api.post('/api/logout');
    onLogout();
  }

  return (
    <div className="card">
      <h1>Hello, {me.username}</h1>
      <h2>Your passkeys</h2>
      <ul>
        {me.credentials.map((c) => (
          <li key={c.id}>
            <div>
              <strong>{c.label}</strong>
              <br />
              <small>{c.id.slice(0, 16)}… · {new Date(c.createdAt).toLocaleString()}</small>
            </div>
            <button
              className="danger"
              disabled={busy}
              onClick={() => remove(c.id)}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <button onClick={addPasskey} disabled={busy}>Add another passkey</button>
      <button className="secondary" onClick={logout} disabled={busy}>Log out</button>
      {error && <pre>{error}</pre>}
    </div>
  );
}
