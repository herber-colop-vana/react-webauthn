// ----------------------------------------------------------------------------
// Vite dev server config.
//
// Two important pieces for WebAuthn:
//   - port 5173 matches what the server has configured as its `origin`. The
//     authenticator + browser refuse the ceremony on any other origin.
//   - the /api proxy forwards backend calls through Vite so cookies stay
//     first-party. That sidesteps SameSite/cross-origin cookie quirks in
//     dev — without it the session wouldn't persist between /options and
//     /verify, and every ceremony would fail.
// ----------------------------------------------------------------------------

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
});
