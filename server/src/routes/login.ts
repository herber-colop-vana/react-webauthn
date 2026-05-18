// ----------------------------------------------------------------------------
// Authentication ceremony ("assertion").
//
// Goal: prove the user possesses the private key matching a credential we
// already have on file. Two steps, parallel to registration:
//
//   POST /options  — server generates a challenge + tells the browser which
//                    credentials are acceptable (or leaves it open, letting
//                    the authenticator pick — "discoverable credentials" /
//                    usernameless login).
//   POST /verify   — server looks up the credential by its returned ID,
//                    verifies the signature against the stored public key,
//                    checks the challenge/origin/rpID, and advances the
//                    signCount. On success the session is marked logged in.
// ----------------------------------------------------------------------------

import { Router } from 'express';
import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import type { AuthenticationResponseJSON } from '@simplewebauthn/server';
import { rpID, origin } from '../config.js';
import {
  findUserByCredentialID,
  getUser,
  updateCounter,
} from '../store.js';

export const loginRouter = Router();

/**
 * POST /api/login/options
 *
 * Build the PublicKeyCredentialRequestOptions for
 * `navigator.credentials.get()`. If the client supplied a username we set
 * `allowCredentials` so the browser only offers that user's passkeys;
 * otherwise we leave it empty and rely on the authenticator's discoverable
 * credentials to pick.
 */
loginRouter.post('/options', async (req, res) => {
  const username = req.body?.username as string | undefined;
  const user = username ? getUser(username) : undefined;

  const options = await generateAuthenticationOptions({
    rpID,
    userVerification: 'preferred',
    allowCredentials: user
      ? user.credentials.map((c) => ({ id: c.id, transports: c.transports }))
      : [],
  });

  req.session.currentChallenge = options.challenge;
  res.json(options);
});

/**
 * POST /api/login/verify
 *
 * Receives the assertion from the authenticator. We use the credentialID in
 * the response to look up which user owns it (and the public key + counter
 * we stored at registration), then ask SimpleWebAuthn to verify the
 * signature. On success we bump the counter and mark the session logged in.
 */
loginRouter.post('/verify', async (req, res) => {
  const { response } = req.body as { response: AuthenticationResponseJSON };
  const expectedChallenge = req.session.currentChallenge;
  if (!expectedChallenge) {
    res.status(400).json({ error: 'no challenge in session' });
    return;
  }

  const user = findUserByCredentialID(response.id);
  const cred = user?.credentials.find((c) => c.id === response.id);
  if (!user || !cred) {
    res.status(400).json({ error: 'credential not recognized' });
    return;
  }

  try {
    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      credential: {
        id: cred.id,
        publicKey: cred.publicKey,
        counter: cred.counter,
        transports: cred.transports,
      },
    });

    if (!verification.verified) {
      res.status(400).json({ verified: false });
      return;
    }

    // signCount must move forward (or stay 0 if the authenticator never
    // increments). Persist it so a replayed assertion gets rejected.
    updateCounter(cred.id, verification.authenticationInfo.newCounter);
    req.session.currentChallenge = undefined;
    req.session.loggedInUser = user.username;
    res.json({ verified: true, username: user.username });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});
