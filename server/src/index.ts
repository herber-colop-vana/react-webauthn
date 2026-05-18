// ----------------------------------------------------------------------------
// Server entry point.
//
// Wires together the four things a WebAuthn relying party needs at the HTTP
// edge:
//   1. CORS that allows credentials (cookies) from the SPA origin.
//   2. JSON body parsing (the attestation/assertion responses arrive as JSON).
//   3. Session middleware — required because WebAuthn ceremonies span two
//      requests (options → verify) and the challenge has to survive between
//      them. See session.ts.
//   4. The three feature routers: registration, login, account management.
// ----------------------------------------------------------------------------

import express from 'express';
import cors from 'cors';
import { origin, port } from './config.js';
import { sessionMiddleware } from './session.js';
import { registerRouter } from './routes/register.js';
import { loginRouter } from './routes/login.js';
import { accountRouter } from './routes/account.js';

const app = express();

// `credentials: true` lets the browser send the session cookie cross-origin;
// it's redundant when using the Vite proxy in dev, but kept for clarity and
// for any direct browser → :3000 calls (e.g. curl, Postman, tests).
app.use(cors({ origin, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(sessionMiddleware);

app.use('/api/register', registerRouter); // POST /options, POST /verify
app.use('/api/login', loginRouter);       // POST /options, POST /verify
app.use('/api', accountRouter);           // GET /me, DELETE /credentials/:id, POST /logout

app.listen(port, () => {
  console.log(`webauthn-poc server listening on http://localhost:${port}`);
});
