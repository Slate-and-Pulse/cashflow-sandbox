import { useState } from 'preact/hooks';
import { type CurrencyCode } from '../../core/currencies';
import { type CashflowDocument, type PresetId } from '../../core/schema';
import { type ThemeId } from '../../core/themes';
import { SettingsPopover } from './SettingsPopover';

export interface HeaderBarProps {
  docName: string;
  isPro: boolean;
  canUndo: boolean;
  canRedo: boolean;
  numbersOpen: boolean;
  theme: ThemeId;
  currency: CurrencyCode;
  documents: readonly CashflowDocument[];
  activeDocId: string;
  showInstallAction: boolean;
  assetPrefix?: string;
  onUndo: () => void;
  onRedo: () => void;
  onRenameDoc: (name: string) => void;
  onToggleNumbers: () => void;
  onOpenCsv: () => void;
  onOpenVault: () => void;
  onOpenExport: () => void;
  onOpenPro: () => void;
  onOpenInstall: () => void;
  onOpenGuide: () => void;
  onSelectTheme: (theme: ThemeId) => void;
  onSelectCurrency: (currency: CurrencyCode) => void;
  onSelectDoc: (docId: string) => void;
  onDeleteDoc: (docId: string) => void;
  onLoadPreset: (preset: PresetId) => void;
}

export function HeaderBar({
  docName,
  isPro,
  canUndo,
  canRedo,
  numbersOpen,
  theme,
  currency,
  documents,
  activeDocId,
  showInstallAction,
  assetPrefix = '../',
  onUndo,
  onRedo,
  onRenameDoc,
  onToggleNumbers,
  onOpenCsv,
  onOpenVault,
  onOpenExport,
  onOpenPro,
  onOpenInstall,
  onOpenGuide,
  onSelectTheme,
  onSelectCurrency,
  onSelectDoc,
  onDeleteDoc,
  onLoadPreset,
}: HeaderBarProps) {
  const popoverId = 'cf-settings-popover';
  const [renaming, setRenaming] = useState(false);
  const [draftName, setDraftName] = useState(docName);

  const startRename = () => {
    setDraftName(docName);
    setRenaming(true);
  };

  const commitRename = () => {
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== docName) {
      onRenameDoc(trimmed);
    }
    setRenaming(false);
  };

  return (
    <header class="cf-header" data-testid="app-header">
      <div class="cf-header__brand">
        <a href={assetPrefix} class="cf-header__brand-link" title="Cashflow Sandbox overview">
          <img
            src={`${assetPrefix}favicon-32.png`}
            alt=""
            width="24"
            height="24"
            class="cf-header__logo"
          />
          <span class="cf-header__title">Cashflow Sandbox</span>
        </a>

        {renaming ? (
          <input
            type="text"
            class="cf-input cf-input--header-rename"
            aria-label="Rename workspace"
            data-testid="workspace-rename-input"
            value={draftName}
            autoFocus
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.isComposing || e.keyCode === 229) return;
              if (e.key === 'Enter') {
                e.preventDefault();
                commitRename();
              } else if (e.key === 'Escape') {
                setRenaming(false);
              }
            }}
            onInput={(e) => setDraftName((e.currentTarget as HTMLInputElement).value)}
          />
        ) : (
          <button
            type="button"
            class="cf-header__doc-pill"
            title={`Rename "${docName}"`}
            data-testid="workspace-name-pill"
            onClick={startRename}
          >
            <span>{docName}</span>
            <span class="cf-header__doc-edit" aria-hidden="true">✎</span>
          </button>
        )}
      </div>

      <div class="cf-header__actions">
        <div class="cf-header__undo-group">
          <button
            type="button"
            class="cf-icon-btn"
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
            disabled={!canUndo}
            data-testid="undo-btn"
            onClick={onUndo}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M9 14L4 9l5-5" stroke-linecap="round" stroke-linejoin="round" />
              <path d="M20 20v-7a4 4 0 00-4-4H4" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
          <button
            type="button"
            class="cf-icon-btn"
            aria-label="Redo"
            title="Redo (Ctrl+Shift+Z)"
            disabled={!canRedo}
            data-testid="redo-btn"
            onClick={onRedo}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M15 14l5-5-5-5" stroke-linecap="round" stroke-linejoin="round" />
              <path d="M4 20v-7a4 4 0 014-4h12" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
        </div>

        <button
          type="button"
          class={`cf-btn cf-btn--secondary cf-btn--sm cf-desktop-only${numbersOpen ? ' cf-btn--active' : ''}`}
          data-testid="toggle-numbers-btn"
          aria-pressed={numbersOpen}
          aria-expanded={numbersOpen}
          onClick={onToggleNumbers}
        >
          Numbers
        </button>

        <button
          type="button"
          class="cf-btn cf-btn--secondary cf-btn--sm cf-wide-only"
          data-testid="open-csv-btn"
          onClick={onOpenCsv}
        >
          CSV
        </button>

        <button
          type="button"
          class="cf-btn cf-btn--secondary cf-btn--sm cf-wide-only"
          data-testid="open-vault-btn"
          onClick={onOpenVault}
        >
          Backup
        </button>

        {showInstallAction && (
          <button
            type="button"
            class="cf-btn cf-btn--ghost cf-btn--sm cf-wide-only cf-install-chrome"
            data-testid="header-install-btn"
            title="Install offline app straight from your browser"
            onClick={onOpenInstall}
          >
            Install
          </button>
        )}

        <button
          type="button"
          class="cf-btn cf-btn--primary cf-btn--sm"
          data-testid="open-export-btn"
          aria-label="Export snapshot or chart"
          onClick={onOpenExport}
        >
          <span class="cf-btn__label-md">Export</span>
          <svg class="cf-btn__icon-sm" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>

        <button
          type="button"
          class={`cf-btn cf-btn--sm ${isPro ? 'cf-btn--pro-active' : 'cf-btn--ghost'}`}
          data-testid="open-pro-btn"
          aria-label={isPro ? 'Pro license active' : 'Cashflow Sandbox Pro'}
          onClick={onOpenPro}
        >
          <span>Pro</span>
        </button>

        <button
          type="button"
          class="cf-icon-btn cf-settings-trigger"
          aria-label="Workspace menu and settings"
          data-testid="open-settings-btn"
          {...({ popovertarget: popoverId } as Record<string, string>)}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="12" cy="5" r="1.5" fill="currentColor" />
            <circle cx="12" cy="12" r="1.5" fill="currentColor" />
            <circle cx="12" cy="19" r="1.5" fill="currentColor" />
          </svg>
        </button>

        <SettingsPopover
          popoverId={popoverId}
          docName={docName}
          theme={theme}
          currency={currency}
          documents={documents}
          activeDocId={activeDocId}
          showInstallAction={showInstallAction}
          assetPrefix={assetPrefix}
          onRenameDoc={onRenameDoc}
          onSelectTheme={onSelectTheme}
          onSelectCurrency={onSelectCurrency}
          onSelectDoc={onSelectDoc}
          onDeleteDoc={onDeleteDoc}
          onLoadPreset={onLoadPreset}
          onOpenInstall={onOpenInstall}
          onOpenGuide={onOpenGuide}
          onOpenVault={onOpenVault}
          onOpenCsv={onOpenCsv}
          onOpenPro={onOpenPro}
        />
      </div>
    </header>
  );
}
