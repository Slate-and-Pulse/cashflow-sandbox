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
  onUndo: () => void;
  onRedo: () => void;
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
  onUndo,
  onRedo,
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

  return (
    <header class="cf-header" data-testid="app-header">
      <div class="cf-header__brand">
        <img
          src="./favicon-32.png"
          alt=""
          width="24"
          height="24"
          class="cf-header__logo"
        />
        <span class="cf-header__title">Cashflow Sandbox</span>
        <span class="cf-header__doc-pill" title={docName}>
          {docName}
        </span>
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
          aria-label={isPro ? 'Pro license active' : 'Unlock Pro'}
          onClick={onOpenPro}
        >
          <span class="cf-btn__label-md">{isPro ? 'Pro' : 'Unlock Pro'}</span>
          <span class="cf-btn__icon-sm">Pro</span>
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
          theme={theme}
          currency={currency}
          documents={documents}
          activeDocId={activeDocId}
          showInstallAction={showInstallAction}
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
