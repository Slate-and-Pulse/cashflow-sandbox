import { useState } from 'preact/hooks';
import { CURRENCY_CODES, CURRENCIES, type CurrencyCode } from '../../core/currencies';
import { type CashflowDocument, type PresetId } from '../../core/schema';
import { THEME_IDS, type ThemeId } from '../../core/themes';

export interface SettingsPopoverProps {
  popoverId: string;
  docName: string;
  theme: ThemeId;
  currency: CurrencyCode;
  documents: readonly CashflowDocument[];
  activeDocId: string;
  showInstallAction: boolean;
  assetPrefix?: string;
  onRenameDoc: (name: string) => void;
  onSelectTheme: (theme: ThemeId) => void;
  onSelectCurrency: (currency: CurrencyCode) => void;
  onSelectDoc: (docId: string) => void;
  onDeleteDoc: (docId: string) => void;
  onLoadPreset: (preset: PresetId) => void;
  onOpenInstall: () => void;
  onOpenGuide: () => void;
  onOpenVault: () => void;
  onOpenCsv: () => void;
  onOpenPro: () => void;
}

export function SettingsPopover({
  popoverId,
  docName,
  theme,
  currency,
  documents,
  activeDocId,
  showInstallAction,
  assetPrefix = '../',
  onRenameDoc,
  onSelectTheme,
  onSelectCurrency,
  onSelectDoc,
  onDeleteDoc,
  onLoadPreset,
  onOpenInstall,
  onOpenGuide,
  onOpenVault,
  onOpenCsv,
  onOpenPro,
}: SettingsPopoverProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState(docName);

  const closePopover = () => {
    setConfirmDeleteId(null);
    const el = document.getElementById(popoverId) as (HTMLElement & { hidePopover?: () => void }) | null;
    try {
      el?.hidePopover?.();
    } catch {
      // ignore
    }
  };

  const commitRename = () => {
    const trimmed = renameDraft.trim();
    if (trimmed && trimmed !== docName) {
      onRenameDoc(trimmed);
    }
  };

  return (
    <div
      id={popoverId}
      {...({ popover: 'auto' } as Record<string, string>)}
      class="cf-popover"
      data-testid="settings-popover"
    >
      <div class="cf-popover__section">
        <span class="cf-popover__label">Theme</span>
        <div class="cf-seg-group cf-seg-group--full">
          {THEME_IDS.map((id) => (
            <button
              key={id}
              type="button"
              class={`cf-seg-btn${theme === id ? ' cf-seg-btn--active' : ''}`}
              data-testid={`theme-btn-${id}`}
              onClick={() => onSelectTheme(id)}
            >
              {id === 'midnight-slate' ? 'Slate' : id === 'paper-light' ? 'Light' : 'Contrast'}
            </button>
          ))}
        </div>
      </div>

      <div class="cf-popover__section">
        <label for="cf-currency-select" class="cf-popover__label">
          Currency
        </label>
        <select
          id="cf-currency-select"
          data-testid="currency-select"
          class="cf-select"
          value={currency}
          onChange={(e) =>
            onSelectCurrency((e.currentTarget as HTMLSelectElement).value as CurrencyCode)
          }
        >
          {CURRENCY_CODES.map((code) => (
            <option key={code} value={code}>
              {CURRENCIES[code].label}
            </option>
          ))}
        </select>
      </div>

      <div class="cf-popover__section">
        <label for="cf-workspace-rename" class="cf-popover__label">
          Current Workspace Name
        </label>
        <div class="cf-item-row">
          <input
            id="cf-workspace-rename"
            type="text"
            class="cf-input"
            value={renameDraft}
            onFocus={() => setRenameDraft(docName)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.isComposing || e.keyCode === 229) return;
              if (e.key === 'Enter') {
                e.preventDefault();
                commitRename();
                (e.currentTarget as HTMLInputElement).blur();
              }
            }}
            onInput={(e) => setRenameDraft((e.currentTarget as HTMLInputElement).value)}
          />
        </div>
      </div>

      <div class="cf-popover__section">
        <span class="cf-popover__label">Saved Workspaces ({documents.length})</span>
        <ul class="cf-doc-list">
          {documents.map((d) => {
            const confirming = confirmDeleteId === d.id;
            return (
              <li key={d.id} class="cf-doc-list__item">
                {confirming ? (
                  <>
                    <button
                      type="button"
                      class="cf-btn cf-btn--danger cf-btn--xs"
                      style={{ flex: '1 1 auto' }}
                      data-testid={`confirm-delete-workspace-${d.id}`}
                      onClick={() => {
                        setConfirmDeleteId(null);
                        onDeleteDoc(d.id);
                      }}
                    >
                      Delete &quot;{d.name.slice(0, 14)}&quot;?
                    </button>
                    <button
                      type="button"
                      class="cf-btn cf-btn--secondary cf-btn--xs"
                      onClick={() => setConfirmDeleteId(null)}
                    >
                      Keep
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      class={`cf-doc-list__select${d.id === activeDocId ? ' cf-doc-list__select--active' : ''}`}
                      data-testid={`workspace-item-${d.id}`}
                      onClick={() => {
                        setConfirmDeleteId(null);
                        onSelectDoc(d.id);
                        closePopover();
                      }}
                    >
                      {d.name}
                    </button>
                    <button
                      type="button"
                      class="cf-icon-btn cf-icon-btn--sm cf-icon-btn--danger"
                      aria-label={`Delete workspace ${d.name}`}
                      data-testid={`delete-workspace-${d.id}`}
                      onClick={() => setConfirmDeleteId(d.id)}
                    >
                      ×
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div class="cf-popover__section">
        <span class="cf-popover__label">Start From Preset</span>
        <div class="cf-preset-grid">
          <button
            type="button"
            class="cf-btn cf-btn--secondary cf-btn--sm"
            data-testid="preset-household"
            onClick={() => {
              onLoadPreset('household');
              closePopover();
            }}
          >
            Household
          </button>
          <button
            type="button"
            class="cf-btn cf-btn--secondary cf-btn--sm"
            data-testid="preset-single"
            onClick={() => {
              onLoadPreset('single');
              closePopover();
            }}
          >
            Single
          </button>
          <button
            type="button"
            class="cf-btn cf-btn--secondary cf-btn--sm"
            data-testid="preset-freelancer"
            onClick={() => {
              onLoadPreset('freelancer');
              closePopover();
            }}
          >
            Freelancer
          </button>
          <button
            type="button"
            class="cf-btn cf-btn--secondary cf-btn--sm"
            data-testid="preset-blank"
            onClick={() => {
              onLoadPreset('blank');
              closePopover();
            }}
          >
            Blank
          </button>
        </div>
      </div>

      <div class="cf-popover__section cf-popover__actions">
        <button
          type="button"
          class="cf-popover-action"
          onClick={() => {
            closePopover();
            onOpenCsv();
          }}
        >
          Import Bank / Card CSV
        </button>
        <button
          type="button"
          class="cf-popover-action"
          onClick={() => {
            closePopover();
            onOpenVault();
          }}
        >
          Backup &amp; Locked Vault
        </button>
        <button
          type="button"
          class="cf-popover-action"
          onClick={() => {
            closePopover();
            onOpenPro();
          }}
        >
          Pro License &amp; Settings
        </button>
        {showInstallAction && (
          <button
            type="button"
            class="cf-popover-action cf-install-chrome"
            onClick={() => {
              closePopover();
              onOpenInstall();
            }}
          >
            Install Offline App
          </button>
        )}
        <button
          type="button"
          class="cf-popover-action"
          onClick={() => {
            closePopover();
            onOpenGuide();
          }}
        >
          Shortcuts &amp; Guide (?)
        </button>
        <a class="cf-popover-action" href={`${assetPrefix}`}>
          Overview &amp; Pricing
        </a>
        <a class="cf-popover-action" href={`${assetPrefix}privacy.html`}>
          Offline Privacy Guarantee
        </a>
      </div>
    </div>
  );
}
