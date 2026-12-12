import { useState } from 'preact/hooks';
import {
  clearLicenseState,
  isLocalPreviewAllowed,
  type LicenseState,
  POLAR_CHECKOUT_URL,
  setLocalProPreview,
  validateLicenseKey,
} from '../../core/license';
import { ModalDialog } from '../components/ModalDialog';

export interface ProLicenseDialogProps {
  open: boolean;
  license: LicenseState;
  onLicenseChange: (next: LicenseState) => void;
  onClose: () => void;
}

export function ProLicenseDialog({
  open,
  license,
  onLicenseChange,
  onClose,
}: ProLicenseDialogProps) {
  const [keyInput, setKeyInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const allowLocalPreview = isLocalPreviewAllowed();

  const handleValidate = async () => {
    setError(null);
    setStatus(null);
    setBusy(true);
    try {
      const res = await validateLicenseKey(keyInput);
      if (res.ok) {
        onLicenseChange(res.state);
        setKeyInput('');
        setStatus(res.message);
      } else {
        setError(res.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDeactivate = () => {
    const next = clearLicenseState();
    onLicenseChange(next);
    setError(null);
    setStatus('License removed from this browser.');
  };

  const handleToggleLocalPreview = (checked: boolean) => {
    const next = setLocalProPreview(checked);
    onLicenseChange(next);
    setError(null);
    setStatus(checked ? 'Local Pro preview enabled.' : 'Local Pro preview disabled.');
  };

  return (
    <ModalDialog
      open={open}
      title="Cashflow Sandbox Pro"
      subtitle="Pay once ($19), own forever. No subscriptions, up to 5 devices, works offline."
      onClose={onClose}
      error={error}
      testId="pro-license-dialog"
      footer={
        <button type="button" class="cf-btn cf-btn--secondary" onClick={onClose}>
          Close
        </button>
      }
    >
      {license.isPro ? (
        <div class="cf-vault-box cf-vault-box--pro" data-testid="pro-active-banner">
          <div class="cf-card__header" style={{ marginBottom: '6px' }}>
            <div>
              <h3 class="cf-subheading" style={{ color: 'var(--cf-surplus)' }}>
                Pro License Active
              </h3>
              <p class="cf-muted-note">
                Status: <strong>Unlocked on this device</strong>
                {license.keyPreview ? ` (${license.keyPreview})` : ''}
              </p>
            </div>
            <button
              type="button"
              class="cf-btn cf-btn--ghost cf-btn--sm"
              data-testid="deactivate-license-btn"
              onClick={handleDeactivate}
            >
              Remove License
            </button>
          </div>
        </div>
      ) : (
        <div class="cf-vault-box">
          <h3 class="cf-subheading">What Pro Unlocks</h3>
          <ul class="cf-feature-list">
            <li>Compare unlimited what-if plans side by side across up to 10 years</li>
            <li>Unlimited life events plus yearly and quarterly lump-sum bill hits</li>
            <li>Import full-year bank or card CSV statements and save custom category rules</li>
            <li>Password-locked backup files you can safely keep on any drive or USB</li>
            <li>Clean shareable offline snapshots, plus Percentages-Only mode for sharing without real amounts</li>
          </ul>
          <a
            href={POLAR_CHECKOUT_URL}
            target="_blank"
            rel="noopener noreferrer"
            class="cf-btn cf-btn--primary cf-btn--sm"
            data-testid="pro-checkout-link"
          >
            Get Pro ($19 One-Time)
          </a>
        </div>
      )}

      {/* License Key Activation */}
      <div class="cf-vault-box">
        <label for="pro-key-input" class="cf-subheading">
          Already Have a License Key?
        </label>
        <p class="cf-muted-note">
          Paste your key below to unlock Pro on this device. Your financial numbers never leave your browser.
        </p>
        <div class="cf-item-row">
          <input
            id="pro-key-input"
            type="text"
            class="cf-input cf-num"
            placeholder="CFS-XXXX-XXXX-XXXX"
            data-testid="pro-key-input"
            value={keyInput}
            onKeyDown={(e) => {
              if (e.isComposing || e.keyCode === 229) return;
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleValidate();
              }
            }}
            onInput={(e) => setKeyInput((e.currentTarget as HTMLInputElement).value)}
          />
          <button
            type="button"
            class="cf-btn cf-btn--primary cf-btn--sm"
            disabled={busy || !keyInput.trim()}
            data-testid="validate-license-btn"
            onClick={() => void handleValidate()}
          >
            {busy ? 'Checking...' : 'Activate'}
          </button>
        </div>
        <details class="cf-assumptions" style={{ marginTop: '6px' }}>
          <summary class="cf-assumptions__summary">
            <span>How license verification works</span>
          </summary>
          <p class="cf-micro-note" style={{ marginTop: '8px' }}>
            Standard keys (<code>CFS-...</code>) check once against our license server sending only
            the key and store ID, then cache locally for permanent offline use. Signed offline keys
            (<code>CFS1....</code>) verify locally with zero network requests.
          </p>
        </details>
      </div>

      {/* Strictly localhost / ?preview=1 staging toggle */}
      {allowLocalPreview && (
        <label class="cf-toggle-row" data-testid="local-pro-preview-toggle">
          <input
            type="checkbox"
            checked={license.isPro && license.source === 'local-preview'}
            onChange={(e) =>
              handleToggleLocalPreview((e.currentTarget as HTMLInputElement).checked)
            }
          />
          <span>Preview Pro locally (localhost / staging only)</span>
        </label>
      )}

      {status && <p class="cf-status-ok">{status}</p>}

      <p class="cf-micro-note">
        Need help with your license? Email{' '}
        <a href="mailto:contact@cashflowsandbox.com" class="cf-link-btn">
          contact@cashflowsandbox.com
        </a>
        .
      </p>
    </ModalDialog>
  );
}
