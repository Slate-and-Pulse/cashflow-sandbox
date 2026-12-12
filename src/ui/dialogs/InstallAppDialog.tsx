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
      setResultMsg('Installing now. Cashflow Sandbox will open straight to your workspace, even offline.');
    } else if (outcome === 'dismissed') {
      setResultMsg('Install dismissed. You can install anytime from your browser menu.');
    } else {
      setResultMsg('Use your browser address bar or Share menu to install this app.');
    }
  };

  return (
    <ModalDialog
      open={open}
      size="sm"
      title="Install Offline App"
      subtitle="Installs straight from this page in ~5 seconds - no app store, no account, free, works offline."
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
              Install Free App
            </button>
          )}
        </>
      }
    >
      <p class="cf-muted-note">
        Once added to your dock or home screen, Cashflow Sandbox opens directly into your workspace
        and works in Airplane Mode with your numbers staying strictly on this device.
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
