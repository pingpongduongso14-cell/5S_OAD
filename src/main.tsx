import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    __5S_OAD_BOOTED__?: boolean;
  }
}

const CHUNK_RELOAD_KEY = '5s_oad_chunk_reload';

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    try {
      if (!window.sessionStorage.getItem(CHUNK_RELOAD_KEY)) {
        window.sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
        window.location.reload();
      }
    } catch {
      window.location.reload();
    }
  });
}

const rootEl = document.getElementById('root');
if (rootEl) {
  window.__5S_OAD_BOOTED__ = true;
  try {
    window.sessionStorage.removeItem(CHUNK_RELOAD_KEY);
  } catch {
    // Ignore storage access restrictions in private mobile WebViews
  }
  createRoot(rootEl).render(<App />);
}
