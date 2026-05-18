// ----------------------------------------------------------------------------
// Relying Party (RP) configuration.
//
// In WebAuthn the "relying party" is your application — the party the
// authenticator is creating credentials for. These four values appear in
// every registration/authentication ceremony and the browser refuses to
// proceed if they're inconsistent.
// ----------------------------------------------------------------------------

// Human-readable name shown by the OS during the passkey prompt.
export const rpName = 'WebAuthn POC';

// rpID is HOSTNAME ONLY — no scheme, no port. The authenticator binds each
// credential to this value, and the browser enforces that the page's origin
// matches it. `localhost` is the one host browsers accept over plain HTTP;
// in production this would be e.g. `example.com`.
export const rpID = 'localhost';

// The exact origin the SPA is served from, including scheme + port. The
// server checks this against `clientDataJSON.origin` returned by the
// authenticator and rejects any mismatch.
export const origin = 'http://localhost:5173';

// Backend HTTP port. The SPA on :5173 proxies /api here (see vite.config.ts).
export const port = 3000;

// express-session signing key. Real apps load this from an env var/secret
// store; hard-coding is fine for a lab POC.
export const sessionSecret = 'dev-only-not-a-real-secret';
