# WebAuthn POC

Lab project to understand WebAuthn end-to-end before bringing it into a
larger codebase. React + TypeScript SPA on the client, Express + TypeScript
on the server, in-memory state (no database).

Uses [`@simplewebauthn/server`](https://simplewebauthn.dev) and
[`@simplewebauthn/browser`](https://simplewebauthn.dev).

## Run it

Two terminals:

```bash
# terminal 1
cd server
npm install
npm run dev   # http://localhost:3000

# terminal 2
cd client
npm install
npm run dev   # http://localhost:5173
```

Open <http://localhost:5173>.

## Try it

1. Type a username → **Register** → use Touch ID / Windows Hello / a
   security key. You're logged in.
2. **Log out** → **Sign in** (with or without typing the username — empty
   exercises the discoverable-credential flow). Authenticate with the
   same passkey.
3. From the account page, **Add another passkey** to register a second
   credential (e.g., a security key alongside your platform authenticator).
4. **Remove** a credential and try to sign in with it — it fails.
5. Restart the server — all state is gone. That's the in-memory store
   working as designed; a real implementation persists `users` and
   `credentials` to a database.

## What's where

```
server/src/
  config.ts              rpID / rpName / origin / port
  store.ts               In-memory users + credentials
  session.ts             express-session (challenge + loggedInUser)
  routes/register.ts     POST /api/register/{options,verify}
  routes/login.ts        POST /api/login/{options,verify}
  routes/account.ts      GET /api/me, DELETE /api/credentials/:id, POST /api/logout
  index.ts               Express app bootstrap

client/src/
  api.ts                 fetch wrapper (credentials: 'include')
  pages/AuthGate.tsx     username + Register / Sign in
  pages/Account.tsx      passkey list + add/remove + logout
  App.tsx                /api/me gate
```

## Things worth knowing

- **rpID is hostname only** (`localhost`), origin is the full URL the
  browser sees (`http://localhost:5173`). Mismatched origin = rejected
  ceremony.
- **The challenge lives on the session** between `/options` and `/verify`.
  Never trust a challenge sent by the client.
- **signCount** is persisted after every successful login. Replayed
  assertions get rejected because the counter wouldn't advance.
- **excludeCredentials** on registration stops the browser from enrolling
  the same authenticator twice for one user.
- The Vite dev server proxies `/api` to the backend so cookies stay
  first-party.
