import { render } from 'preact';

const root = document.getElementById('snapshot-root');
if (root) {
  root.replaceChildren();
  render(<main>Cashflow Snapshot Viewer</main>, root);
}
