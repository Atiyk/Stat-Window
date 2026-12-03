import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/dm-sans/wght.css';
import './styles.css';
import { App, reloadForNewVersion } from './App';
import { puzzleDay } from './engine/daily';
import { startAnalytics, trackOnce } from './lib/track';
import { applyLegacyPrivacyRedirect, isOriginTransferPage, OriginTransfer } from './lib/save-transfer';

// A personalized challenge link (/c?day=…) normally reaches the game through the server's
// redirect to /?day=…. If the app itself is served at /c, read it as that same link.
if (window.location.pathname === '/c' || window.location.pathname === '/c/') {
  const params = new URLSearchParams(window.location.search);
  if (!params.has('via')) params.set('via', 'card');
  window.history.replaceState(null, '', `/?${params.toString()}${window.location.hash}`);
}

// A standalone question link (/q/<slug>) normally arrives through the server's refresh to /?q=<slug>.
// If the app itself is served at /q/<slug> (dev, or a rewrite miss), read it as that same link.
const question = /^\/q\/([^/]{1,60})\/?$/.exec(window.location.pathname);
if (question) {
  const params = new URLSearchParams(window.location.search);
  // Slugs are plain [a-z0-9-]; anything that needs decoding is invalid anyway, and must not throw.
  params.set('q', question[1]!);
  window.history.replaceState(null, '', `/?${params.toString()}${window.location.hash}`);
}

// A tab left open across a deploy asks for lazy chunks (Results, Scouting) that no longer exist.
// Reload once onto the new build: the run is saved, so the reload shows the same results.
window.addEventListener('vite:preloadError', (event) => {
  if (reloadForNewVersion()) event.preventDefault();
});

applyLegacyPrivacyRedirect();
if (!isOriginTransferPage()) startAnalytics();

createRoot(document.getElementById('root')!, {
  onUncaughtError(error) {
    const day = puzzleDay(new Date());
    trackOnce(`game-failure:${day}`, day, { name: 'failure', source: 'game' });
    if (typeof reportError === 'function') reportError(error);
    else console.error(error);
  },
}).render(
  <StrictMode>
    <OriginTransfer><App /></OriginTransfer>
  </StrictMode>,
);
