import { useState } from 'preact/hooks';
import {
  type CashflowDocument,
  serializeCanonical,
  validateAndFix,
} from '../../core/schema';
import {
  decryptVault,
  DEFAULT_PBKDF2_ITERATIONS,
  encryptVault,
  evaluatePassphraseStrength,
  isVaultEnvelope,
} from '../../core/vaultCrypto';
import { ModalDialog } from '../components/ModalDialog';

export interface VaultBackupDialogProps {
  open: boolean;
  doc: CashflowDocument;
  isPro: boolean;
  onImportDocument: (doc: CashflowDocument) => void;
  onOpenLimit: () => void;
  onClose: () => void;
}

function triggerDownload(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 36) || 'cashflow'
  );
}

export function VaultBackupDialog({
  open,
  doc,
  isPro,
  onImportDocument,
  onOpenLimit,
  onClose,
}: VaultBackupDialogProps) {
  const [passphrase, setPassphrase] = useState('');
  const [decryptPass, setDecryptPass] = useState('');
  const [pendingEncryptedRaw, setPendingEncryptedRaw] = useState<unknown | null>(null);
  const [pendingFileName, setPendingFileName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const strength = evaluatePassphraseStrength(passphrase);

  const handleExportPlain = () => {
    setError(null);
    const json = serializeCanonical(doc);
    triggerDownload(`${slugify(doc.name)}.cashflow`, json, 'application/json');
    setStatus('Saved portable .cashflow backup to your device.');
  };

  const handleExportEncrypted = async () => {
    if (!isPro) {
      onOpenLimit();
      return;
    }
    setError(null);
    setStatus(null);
    if (passphrase.length < 4) {
      setError('Enter a passphrase (at least 4 characters; 12+ recommended).');
      return;
    }
    setBusy(true);
    try {
      const json = serializeCanonical(doc);
      const env = await encryptVault(json, passphrase, DEFAULT_PBKDF2_ITERATIONS);
      triggerDownload(
        `${slugify(doc.name)}.cashflow.enc`,
        JSON.stringify(env, null, 2),
        'application/json'
      );
      setPassphrase('');
      setStatus('Locked .cashflow.enc backup saved. Your passphrase is never stored.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Encryption failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreFile = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setStatus(null);
    setPendingEncryptedRaw(null);
    setPendingFileName(null);
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      if (isVaultEnvelope(parsed)) {
        setPendingEncryptedRaw(parsed);
        setPendingFileName(file.name);
        setDecryptPass('');
        return;
      }
      const imported = validateAndFix(parsed, doc.currency);
      onImportDocument(imported);
      onClose();
    } catch {
      setError('Selected file is not a valid .cashflow or .cashflow.enc backup.');
    }
  };

  const handleDecryptRestore = async () => {
    if (!pendingEncryptedRaw) return;
    setError(null);
    setBusy(true);
    try {
      const plaintext = await decryptVault(pendingEncryptedRaw, decryptPass);
      const parsed: unknown = JSON.parse(plaintext);
      const imported = validateAndFix(parsed, doc.currency);
      setDecryptPass('');
      setPendingEncryptedRaw(null);
      onImportDocument(imported);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unlock backup file.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title="Local Backup & Locked Vault"
      subtitle="Save a portable copy to your computer or restore a previous backup."
      onClose={onClose}
      error={error}
      testId="vault-backup-dialog"
      footer={
        <button type="button" class="cf-btn cf-btn--secondary" onClick={onClose}>
          Close
        </button>
      }
    >
      {/* Plain Backup (Free) */}
      <section class="cf-vault-box">
        <div class="cf-card__header" style={{ marginBottom: '6px' }}>
          <div>
            <h3 class="cf-subheading">Portable Backup (.cashflow)</h3>
            <p class="cf-card__sub">Save a clean copy of this workspace to your computer.</p>
          </div>
          <button
            type="button"
            class="cf-btn cf-btn--secondary cf-btn--sm"
            data-testid="export-plain-json-btn"
            onClick={handleExportPlain}
          >
            Download .cashflow
          </button>
        </div>
      </section>

      {/* Password-Locked Backup (Pro) */}
      <section class="cf-vault-box">
        <h3 class="cf-subheading">
          Password-Locked Vault (.cashflow.enc) {!isPro && <span class="cf-cap-pill">Pro</span>}
        </h3>
        <p class="cf-muted-note">
          Lock your backup with a password so you can safely keep a copy in iCloud, Google Drive, or
          on a USB drive. Your password is never stored and cannot be recovered if lost.
        </p>
        <div class="cf-field">
          <label for="vault-pass-input">Vault Passphrase</label>
          <input
            id="vault-pass-input"
            type="password"
            class="cf-input"
            autoComplete="new-password"
            data-testid="vault-encrypt-pass-input"
            placeholder="Enter a strong passphrase..."
            value={passphrase}
            onKeyDown={(e) => {
              if (e.isComposing || e.keyCode === 229) return;
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleExportEncrypted();
              }
            }}
            onInput={(e) => setPassphrase((e.currentTarget as HTMLInputElement).value)}
          />
          {passphrase.length > 0 && (
            <span class={`cf-strength cf-strength--${strength.level}`}>
              {strength.label}
            </span>
          )}
        </div>
        <div>
          <button
            type="button"
            class="cf-btn cf-btn--primary cf-btn--sm"
            disabled={busy}
            data-testid="export-encrypted-vault-btn"
            onClick={() => void handleExportEncrypted()}
          >
            {busy ? 'Locking...' : 'Download Locked .cashflow.enc'}
          </button>
        </div>
        <details class="cf-assumptions" style={{ marginTop: '4px' }}>
          <summary class="cf-assumptions__summary">
            <span>Encryption details</span>
          </summary>
          <p class="cf-micro-note" style={{ marginTop: '6px' }}>
            Encrypted locally in your browser using Web Crypto (<code>PBKDF2-SHA256</code> with
            600,000 iterations + <code>AES-256-GCM</code> with a fresh salt and IV per file).
          </p>
        </details>
      </section>

      {/* Restore Section */}
      <section class="cf-vault-box">
        <h3 class="cf-subheading">Restore From File</h3>
        <p class="cf-muted-note">
          Open either a standard <code>.cashflow</code> backup or a password-locked{' '}
          <code>.cashflow.enc</code> vault.
        </p>
        <div>
          <label class="cf-btn cf-btn--secondary cf-btn--sm">
            Choose Backup File
            <input
              type="file"
              accept=".cashflow,.enc,.json,application/json"
              class="cf-sr-only"
              data-testid="vault-restore-file-input"
              onChange={(e) =>
                void handleRestoreFile((e.currentTarget as HTMLInputElement).files?.[0] ?? null)
              }
            />
          </label>
        </div>

        {pendingEncryptedRaw !== null && (
          <div class="cf-decrypt-box" data-testid="vault-decrypt-panel">
            <p class="cf-muted-note">
              Locked vault detected: <strong>{pendingFileName}</strong>
            </p>
            <input
              type="password"
              class="cf-input"
              autoComplete="current-password"
              placeholder="Enter passphrase to unlock..."
              data-testid="vault-decrypt-pass-input"
              value={decryptPass}
              onKeyDown={(e) => {
                if (e.isComposing || e.keyCode === 229) return;
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleDecryptRestore();
                }
              }}
              onInput={(e) => setDecryptPass((e.currentTarget as HTMLInputElement).value)}
            />
            <button
              type="button"
              class="cf-btn cf-btn--primary cf-btn--sm"
              disabled={busy}
              data-testid="vault-decrypt-submit-btn"
              onClick={() => void handleDecryptRestore()}
            >
              {busy ? 'Unlocking...' : 'Unlock & Restore Vault'}
            </button>
          </div>
        )}
      </section>

      {status && <p class="cf-status-ok">{status}</p>}
    </ModalDialog>
  );
}
