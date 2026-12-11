import { useState } from 'preact/hooks';
import {
  canPromptInstall,
  triggerInstallPrompt,
} from '../../core/pwaInstall';
import { ModalDialog } from '../components/ModalDialog';

export interface InstallAppDialogProps {
  open: boolean;
  onClose: () => void;
}

export function InstallAppDialog({ open, onClose }: InstallAppDialogProps) {
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const promptAvailable = canPromptInstall();

  const handleInstall = async () => {
    const outcome = await triggerInstallPrompt();
    if (outcome === 'accepted') {
      setResultMsg('Installation started. Cashflow Sandbox will open as a standalone offline app.');
    } else if (outcome === 'dismissed') {
      setResultMsg('Install prompt dismissed. You can install anytime from your browser menu.');
    } else {
      setResultMsg('Use your browser address bar or Share menu to install this app.');
    }
  };

  return (
    <ModalDialog
      open={open}
      size="sm"
      title="Install Offline App"
      subtitle="Run Cashflow Sandbox directly from your dock or home screen, even in Airplane Mode."
      onClose={onClose}
      testId="install-app-dialog"
      footer={
        <>
          <button type="button" class="cf-btn cf-btn--secondary" onClick={onClose}>
            Close
          </button>
          {promptAvailable && (
            <button
              type="button"
              class="cf-btn cf-btn--primary"
              onClick={() => void handleInstall()}
            >
              Install Now
            </button>
          )}
        </>
      }
    >
      <p class="cf-muted-note">
        Cashflow Sandbox is a self-contained Progressive Web App (PWA). Once installed, every chart,
        slider, CSV parser, and vault tool works offline with zero network calls.
      </p>
      {!promptAvailable && (
        <ul class="cf-feature-list">
          <li>
            <strong>Chrome / Edge / Brave:</strong> Click the install icon in the address bar or open
            Browser Menu &rarr; Save and Share &rarr; Install Cashflow Sandbox.
          </li>
          <li>
            <strong>Safari (macOS / iOS):</strong> Open Share &rarr; Add to Dock or Add to Home
            Screen.
          </li>
        </ul>
      )}
      {resultMsg && <p class="cf-status-ok">{resultMsg}</p>}
    </ModalDialog>
  );
}
