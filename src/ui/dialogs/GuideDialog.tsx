import { ModalDialog } from '../components/ModalDialog';

export interface GuideDialogProps {
  open: boolean;
  assetPrefix?: string;
  onClose: () => void;
}

export function GuideDialog({ open, assetPrefix = '../', onClose }: GuideDialogProps) {
  return (
    <ModalDialog
      open={open}
      title="Shortcuts & Offline Privacy Guide"
      subtitle="How Cashflow Sandbox keeps your numbers 100% private on your own device."
      onClose={onClose}
      testId="guide-dialog"
      footer={
        <button type="button" class="cf-btn cf-btn--primary" onClick={onClose}>
          Got It
        </button>
      }
    >
      <section class="cf-vault-box">
        <h3 class="cf-subheading">Keyboard Shortcuts</h3>
        <div class="cf-shortcut-grid">
          <kbd>Ctrl / Cmd + Z</kbd>
          <span>Undo last slider drag or edit</span>
          <kbd>Ctrl / Cmd + Shift + Z</kbd>
          <span>Redo</span>
          <kbd>?</kbd>
          <span>Open this guide (disabled while typing)</span>
          <kbd>Esc</kbd>
          <span>Close any open dialog or popover</span>
        </div>
      </section>

      <section class="cf-vault-box">
        <h3 class="cf-subheading">How to Verify 100% Offline Isolation</h3>
        <ol class="cf-feature-list">
          <li>Open your browser DevTools and select the <strong>Network</strong> tab.</li>
          <li>Edit salaries, drag sliders, import a bank CSV, or encrypt a vault backup.</li>
          <li>Observe <strong>zero outbound requests</strong>. You can even enable Airplane Mode.</li>
        </ol>
        <p class="cf-micro-note">
          Read the full guarantee at <a href={`${assetPrefix}privacy.html`} class="cf-link-btn">privacy.html</a>.
          Questions or feedback? Email{' '}
          <a href="mailto:contact@cashflowsandbox.com" class="cf-link-btn">
            contact@cashflowsandbox.com
          </a>
          .
        </p>
      </section>
    </ModalDialog>
  );
}
