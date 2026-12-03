import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/dm-sans/wght.css';
import './styles.css';
import { App } from './App';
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
