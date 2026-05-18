// ----------------------------------------------------------------------------
// In-memory data store.
//
// Holds users and their registered credentials in plain JS Maps. Everything
// vanishes on restart — that's the point of a POC. In a real implementation
// these two maps become two database tables (users and credentials, joined
// on user_id).
//
// The shapes here represent the minimum a relying party MUST persist to make
// WebAuthn work:
//   - per user: a stable random `id` (the "user handle") plus their username
//   - per credential: id, public key, signCount, and the transports the
//     authenticator advertised. Everything else (label, createdAt) is UX.
// ----------------------------------------------------------------------------

import { randomBytes } from 'node:crypto';
import type { AuthenticatorTransportFuture } from '@simplewebauthn/server';

export type StoredCredential = {
  // base64url-encoded credential ID returned by the authenticator. Used as
  // the lookup key during the authentication ceremony.
  id: string;
  // COSE-encoded public key. We never see the private key — it lives inside
  // the authenticator and signs assertions on demand.
  publicKey: Uint8Array<ArrayBuffer>;
  // The authenticator's signCount at the last successful authentication.
  // Must move forward (or stay at 0 for authenticators that don't track it);
  // a backwards jump indicates a cloned credential and the server rejects.
  counter: number;
  // Hints to the browser about how this credential can be reached
  // (e.g. ['internal'] for platform authenticators, ['usb','nfc'] for keys).
  transports?: AuthenticatorTransportFuture[];
  // Cosmetic label shown in the UI ("MacBook Touch ID", "YubiKey 5").
  label: string;
  createdAt: string;
};

export type User = {
  // Stable random bytes that act as the "user handle" in WebAuthn. This is
  // what the authenticator stores alongside the credential — NOT the
  // username (which the spec lets users change). 16 random bytes is plenty.
  id: Uint8Array<ArrayBuffer>;
  username: string;
  credentials: StoredCredential[];
};

// Primary table: one row per registered user.
const users = new Map<string, User>();

// Secondary index: credentialID → username. Lets login lookups skip the
// O(N×M) scan of every user's credentials. In SQL this would be the
// `credentials` table's primary key column.
const credentialsIndex = new Map<string, string>();

/** Look up a user by username, creating one if absent. Used at registration. */
export function getOrCreateUser(username: string): User {
  let user = users.get(username);
  if (!user) {
    user = { id: Uint8Array.from(randomBytes(16)), username, credentials: [] };
    users.set(username, user);
  }
  return user;
}

/** Look up a user without creating one. Used when we already expect to find them. */
export function getUser(username: string): User | undefined {
  return users.get(username);
}

/**
 * Reverse-lookup: given a credentialID coming back from an assertion, find
 * which user it belongs to. This is how login works when the client doesn't
 * (and doesn't have to) tell us the username up front.
 */
export function findUserByCredentialID(credentialID: string): User | undefined {
  const username = credentialsIndex.get(credentialID);
  return username ? users.get(username) : undefined;
}

/** Attach a freshly-verified credential to a user and index it. */
export function addCredential(username: string, cred: StoredCredential): void {
  const user = users.get(username);
  if (!user) throw new Error(`Unknown user: ${username}`);
  user.credentials.push(cred);
  credentialsIndex.set(cred.id, username);
}

/** Detach a credential from a user (and the index). Returns whether anything was removed. */
export function removeCredential(username: string, credentialID: string): boolean {
  const user = users.get(username);
  if (!user) return false;
  const before = user.credentials.length;
  user.credentials = user.credentials.filter((c) => c.id !== credentialID);
  credentialsIndex.delete(credentialID);
  return user.credentials.length < before;
}

/**
 * Persist the new signCount after a successful authentication. Skipping this
 * means a replayed assertion would pass the next time, defeating one of
 * WebAuthn's anti-clone protections.
 */
export function updateCounter(credentialID: string, newCounter: number): void {
  const user = findUserByCredentialID(credentialID);
  if (!user) return;
  const cred = user.credentials.find((c) => c.id === credentialID);
  if (cred) cred.counter = newCounter;
}
