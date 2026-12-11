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
      subtitle="$29 one-time purchase via Polar. No subscription, 5 activations, works offline forever."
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
                Source: <strong>{license.source}</strong>
                {license.keyPreview ? ` (${license.keyPreview})` : ''}
              </p>
            </div>
            <button
              type="button"
              class="cf-btn cf-btn--ghost cf-btn--sm"
              data-testid="deactivate-license-btn"
              onClick={handleDeactivate}
            >
              Deactivate
            </button>
          </div>
        </div>
      ) : (
        <div class="cf-vault-box">
          <h3 class="cf-subheading">What Pro Unlocks</h3>
          <ul class="cf-feature-list">
            <li>Unlimited side-by-side What-If scenarios and up to 10-year runway horizon</li>
            <li>Unlimited Life Events plus lump-sum annual/quarterly bill hit simulation</li>
            <li>Unlimited local bank/card CSV rows plus saved keyword categorization rules</li>
            <li>AES-256-GCM password-encrypted .cashflow.enc local vault backups</li>
            <li>Clean Single-File Interactive HTML Money Snapshots (Normal &amp; Percentages-Only)</li>
          </ul>
          <a
            href={POLAR_CHECKOUT_URL}
            target="_blank"
            rel="noopener noreferrer"
            class="cf-btn cf-btn--primary cf-btn--sm"
          >
            Get Pro ($29 One-Time)
          </a>
        </div>
      )}

      {/* License Key Activation */}
      <div class="cf-vault-box">
        <label for="pro-key-input" class="cf-subheading">
          Activate License Key
        </label>
        <p class="cf-muted-note">
          Enter your Polar key (<code>CFS-...</code>) or offline signed key (<code>CFS1....</code>).
          Only the key and Slate &amp; Pulse org ID are sent when validating via Polar; zero financial
          numbers ever leave your device.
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
            {busy ? 'Checking...' : 'Validate'}
          </button>
        </div>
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
    </ModalDialog>
  );
}
