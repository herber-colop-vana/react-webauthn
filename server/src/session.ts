// ----------------------------------------------------------------------------
// Session middleware.
//
// A WebAuthn ceremony is TWO requests:
//   1. POST /options — server generates a random challenge and sends it down
//   2. POST /verify  — client returns the signed challenge
// Between those requests we need to remember which challenge we issued, and
// that's what the session is for. Using the session also gives us a
// natural place to remember "this browser is logged in as Alice" once the
// ceremony succeeds.
//
// In production swap MemoryStore for Redis/DB-backed sessions — MemoryStore
// is in-process and forgets everything on restart (same caveat as store.ts).
// ----------------------------------------------------------------------------

import session from 'express-session';
import { sessionSecret } from './config.js';

// Augment express-session's SessionData so `req.session.currentChallenge`
// and `req.session.loggedInUser` are typed throughout the codebase.
declare module 'express-session' {
  interface SessionData {
    // Set by /options handlers, checked by /verify handlers, then cleared.
    currentChallenge?: string;
    // Set on a successful verify. Used by /api/me and the "add another
    // passkey" flow to identify the user without trusting the request body.
    loggedInUser?: string;
  }
}

export const sessionMiddleware = session({
  secret: sessionSecret,
  resave: false,
  // saveUninitialized: true so the session cookie is set on the very first
  // request — that way the challenge stored during /options is still there
  // when /verify arrives a moment later.
  saveUninitialized: true,
  cookie: {
    httpOnly: true,        // JS can't read it; mitigates XSS exfiltration
    sameSite: 'lax',       // OK for first-party flows (and the Vite proxy)
    secure: false,         // dev only — must be true behind HTTPS in prod
    maxAge: 1000 * 60 * 60, // 1 hour
  },
});
