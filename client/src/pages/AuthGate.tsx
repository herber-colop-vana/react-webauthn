// ----------------------------------------------------------------------------
// AuthGate page — the unauthenticated landing screen.
//
// Renders a username field plus two buttons: "Register" (run the WebAuthn
// registration ceremony) and "Sign in" (run the authentication ceremony).
// The two ceremonies are symmetric on the client side: get options from the
// server, hand them to @simplewebauthn/browser, post the response back.
// ----------------------------------------------------------------------------

import { useState } from 'react';
import {
  startRegistration,
  startAuthentication,
} from '@simplewebauthn/browser';
import { api } from '../api.js';

type Props = { onAuthenticated: () => void };

export function AuthGate({ onAuthenticated }: Props) {
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Registration ceremony from the client side.
   *
   * 1) Ask the server for options (challenge + RP info).
   * 2) `startRegistration` triggers the OS passkey prompt; the authenticator
   *    creates a keypair and signs an attestation. The library handles all
   *    base64url ↔ ArrayBuffer conversion the WebAuthn API otherwise demands.
   * 3) Post the attestation back to the server for verification + storage.
   */
  async function register() {
    setError(null);
    setBusy(true);
    try {
      const options = await api.post<any>('/api/register/options', { username });
      const response = await startRegistration({ optionsJSON: options });
      await api.post('/api/register/verify', {
        username,
        response,
        label: deriveLabel(),
      });
      onAuthenticated();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  /**
   * Authentication ceremony from the client side.
   *
   * Symmetric to register(): options → authenticator signs the challenge →
   * verify. If `username` is blank we omit it, asking the server for
   * discoverable-credential options so the authenticator picks the passkey.
   */
  async function signIn() {
    setError(null);
    setBusy(true);
    try {
      const options = await api.post<any>('/api/login/options', {
        username: username || undefined,
      });
      const response = await startAuthentication({ optionsJSON: options });
      await api.post('/api/login/verify', { response });
      onAuthenticated();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <h1>WebAuthn POC</h1>
      <p><small>Register a passkey, or sign in if you already have one.</small></p>
      <input
        placeholder="username"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        autoComplete="username webauthn"
      />
      <button onClick={register} disabled={busy || !username}>Register</button>
      <button className="secondary" onClick={signIn} disabled={busy}>
        Sign in
      </button>
      <p><small>Leave username empty when signing in to try the discoverable-credential flow.</small></p>
      {error && <pre>{error}</pre>}
    </div>
  );
}

/**
 * Pick a friendly default name for the new credential based on the platform.
 * The user could be prompted instead — this is just a UX nicety so the
 * credential list doesn't fill up with "Passkey 1, Passkey 2, ...".
 */
function deriveLabel(): string {
  const ua = navigator.userAgent;
  if (/Mac/i.test(ua)) return 'Mac passkey';
  if (/Windows/i.test(ua)) return 'Windows passkey';
  if (/Android/i.test(ua)) return 'Android passkey';
  if (/iPhone|iPad/i.test(ua)) return 'iOS passkey';
  return 'Passkey';
}
