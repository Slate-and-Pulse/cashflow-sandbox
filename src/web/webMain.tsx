import { render } from 'preact';
import { initEarlyPwaCapture } from '../core/pwaInstall';
import { loadSavedTheme, loadWorkspaceState } from '../core/storage';
import { applyThemeToDocument } from '../core/themes';
import { AppShell } from '../ui/AppShell';

// Capture beforeinstallprompt synchronously BEFORE any async hydration
initEarlyPwaCapture();

// Apply saved theme immediately to avoid flash
applyThemeToDocument(loadSavedTheme());

function configureServiceWorker(): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const host = window.location.hostname.toLowerCase();
  const isLocalhost =
    host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
  const params = new URLSearchParams(window.location.search);
  const forceSw = params.get('sw') === '1';

  if (isLocalhost && !forceSw) {
    // Escape hatch: unregister stale SW on localhost unless ?sw=1 is explicitly set
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => undefined);
    return;
  }

  const swPrefix = window.location.pathname.startsWith('/app') ? '../' : './';
  window.addEventListener('load', () => {
    void navigator.serviceWorker
      .register(`${swPrefix}sw.js`, { scope: swPrefix })
      .catch(() => undefined);
  });
}

configureServiceWorker();

async function boot(): Promise<void> {
  const rootEl = document.getElementById('app');
  if (!rootEl) return;

  const { documents, activeDoc } = await loadWorkspaceState();
  // Clear static semantic fallback HTML cleanly without innerHTML
  rootEl.replaceChildren();
  render(<AppShell initialDocuments={documents} initialActiveDoc={activeDoc} />, rootEl);
}

void boot();
