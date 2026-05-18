# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this repo is

A learning POC for WebAuthn / passkeys: React+TS SPA, Express+TS backend, in-memory state. The intent is to port the patterns into a separate larger project — this codebase is the teaching artifact, not the destination. **Do not propose adding persistence, auth providers, additional routes, or production hardening.** Keep dependencies and scaffolding minimal so the protocol stays legible.

`walkthrough.html` at the repo root is the canonical narrative of how the code works (paper-styled HTML, opens with a double-click). If you change ceremony behavior, update the walkthrough.

## Commands

The client and server are **two independent npm projects** at the repo root. They must run in two terminals; the SPA is unusable without the backend because Vite proxies `/api` to it.

```bash
# server (port 3000)
cd server && npm install && npm run dev

# client (port 5173) — open this in the browser
cd client && npm install && npm run dev
```

Other scripts (run inside `server/` or `client/`):

- `npm run typecheck` — `tsc --noEmit`
- `npm run build` — compile (server emits `dist/`, client builds via Vite)

There are no tests. Verification is manual: register a passkey, log out, sign in, add a second credential, remove one, restart the server (all state should be gone).

## Architecture — the big picture

### The two-step ceremony is the architectural primitive

Both registration and authentication follow the same shape:

1. **Client** `POST /api/<flow>/options` → **server** generates a random challenge via `@simplewebauthn/server`, stores it on the session, returns the options JSON.
2. **Client** hands those options to `@simplewebauthn/browser` (`startRegistration` or `startAuthentication`), which calls `navigator.credentials.create/get()`; authenticator returns a signed response.
3. **Client** `POST /api/<flow>/verify` with the response → **server** pulls the expected challenge back off the session, calls `verifyRegistrationResponse` / `verifyAuthenticationResponse`, persists state, returns `{ verified: true }`.

When changing either ceremony, consider the parallel in the other. They are intentionally symmetric.

### The session is structurally required, not optional

`server/src/session.ts` exists because steps 1 and 3 above are *separate HTTP requests* and the challenge generated in step 1 must be readable in step 3. This is why express-session is wired in even though there's no database. `req.session.currentChallenge` is the bridge; `req.session.loggedInUser` rides on the same session as a side effect.

### Username trust boundary

`/api/register/options` and `/api/register/verify` resolve the username as `req.session.loggedInUser ?? req.body.username`. That precedence is a security boundary: when a session exists (the "add another passkey" flow on the Account page), the server trusts the session over the body. Never simplify this to "always trust body" — it would let a logged-in attacker enroll passkeys under another user's account.

### Three places that must stay in sync

If you change ports, origins, or RP host, update all three:

- `server/src/config.ts` — `rpID` (hostname only), `origin` (full URL), `port`
- `server/src/index.ts` — CORS `origin`
- `client/vite.config.ts` — dev server `port` and `proxy` target

Mismatches don't throw at startup; they throw inside SimpleWebAuthn with messages like "unexpected origin" or "rpID hash mismatch" — confusing if you don't know what to look for.

### Vite proxy is part of the architecture

The `/api` proxy in `client/vite.config.ts` makes the backend look first-party to the browser, which is what keeps the session cookie working across the two-step ceremony. Without the proxy, SameSite + cross-origin cookie rules break the session silently. Don't remove it.

### Replay protection lives in the counter

`StoredCredential.counter` in `server/src/store.ts` holds the authenticator's `signCount`. `verifyAuthenticationResponse` rejects any assertion whose counter doesn't move forward from the stored value. `server/src/routes/login.ts` *must* call `updateCounter()` after every successful verify — without that, replay protection silently degrades.

## Library version pinning

- `@simplewebauthn/server` and `@simplewebauthn/browser` are both **v13**. The API differs across major versions (notably the `credential` parameter shape in `verifyAuthenticationResponse` was `authenticator` in older versions, and `startRegistration`/`startAuthentication` take `{ optionsJSON }` rather than the options object directly). Don't copy-paste from tutorials targeting older versions without checking.
- In v13, `credential.id` returned by `verifyRegistrationResponse` is a **base64url string**, not a Uint8Array. The store types reflect this.

## TypeScript quirk worth knowing

TypeScript 5.7 made `Uint8Array` generic over its buffer type. `@simplewebauthn`'s types want `Uint8Array<ArrayBuffer>` specifically, so `server/src/store.ts` declares `publicKey` and `User.id` as `Uint8Array<ArrayBuffer>` and uses `Uint8Array.from(randomBytes(...))` for construction. Don't relax these to bare `Uint8Array` — TS will complain at the ceremony call sites.

## Project structure (at a glance)

```
server/src/
  index.ts              wires CORS, JSON, session, routes
  config.ts             rpID / rpName / origin / port (the strict values)
  store.ts              in-memory Maps (users + credentialID index)
  session.ts            express-session + SessionData augmentation
  routes/register.ts    POST /options, POST /verify
  routes/login.ts       POST /options, POST /verify
  routes/account.ts     GET /me, DELETE /credentials/:id, POST /logout

client/src/
  main.tsx              React bootstrap
  App.tsx               /api/me gate → <AuthGate /> or <Account />
  api.ts                fetch wrapper — note `credentials: 'include'`
  pages/AuthGate.tsx    username + Register / Sign in
  pages/Account.tsx     passkey list + add/remove + logout
```
