// ----------------------------------------------------------------------------
// Account routes.
//
// These endpoints sit outside the WebAuthn ceremony itself — they manage
// the logged-in session and the user's credential collection:
//
//   GET    /api/me                 — who is logged in + their passkeys
//   DELETE /api/credentials/:id    — remove a passkey
//   POST   /api/logout             — drop the session
// ----------------------------------------------------------------------------

import { Router } from 'express';
import { getUser, removeCredential } from '../store.js';

export const accountRouter = Router();

/**
 * GET /api/me
 *
 * The SPA hits this on startup to decide whether to show the login page or
 * the account page. Returns 401 if the session isn't authenticated.
 */
accountRouter.get('/me', (req, res) => {
  const username = req.session.loggedInUser;
  if (!username) {
    res.status(401).json({ error: 'not logged in' });
    return;
  }
  const user = getUser(username);
  if (!user) {
    res.status(401).json({ error: 'unknown user' });
    return;
  }
  res.json({
    username: user.username,
    credentials: user.credentials.map((c) => ({
      id: c.id,
      label: c.label,
      createdAt: c.createdAt,
      transports: c.transports,
    })),
  });
});

/**
 * DELETE /api/credentials/:id
 *
 * Remove a passkey from the logged-in user. Only the owner can delete their
 * own credentials — we read the username from the session, never from the
 * URL or body.
 */
accountRouter.delete('/credentials/:id', (req, res) => {
  const username = req.session.loggedInUser;
  if (!username) {
    res.status(401).json({ error: 'not logged in' });
    return;
  }
  const removed = removeCredential(username, req.params.id);
  if (!removed) {
    res.status(404).json({ error: 'credential not found' });
    return;
  }
  res.json({ ok: true });
});

/**
 * POST /api/logout
 *
 * Destroy the session. The user's credentials stay registered — logout only
 * affects this browser. To revoke a credential entirely, delete it via
 * DELETE /credentials/:id.
 */
accountRouter.post('/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});
