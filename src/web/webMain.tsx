import { render } from 'preact';
import { applyThemeToDocument } from '../core/themes';

declare const __APP_VERSION__: string;

const root = document.getElementById('app');
if (root) {
  applyThemeToDocument('midnight-slate');
  root.replaceChildren();
  render(
    <main class="static-fallback">
      <h1>Cashflow Sandbox v{__APP_VERSION__}</h1>
      <p>Bootstrapping offline workspace...</p>
    </main>,
    root
  );
}
