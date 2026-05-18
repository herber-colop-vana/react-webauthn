// ----------------------------------------------------------------------------
// React entry point. Mounts <App /> into #root from index.html.
// Nothing WebAuthn-specific lives here — App.tsx and the page components do
// the real work.
// ----------------------------------------------------------------------------

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
