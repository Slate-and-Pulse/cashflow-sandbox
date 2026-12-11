import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { RunwayChart } from '../charts/RunwayChart';
import { SankeyChart } from '../charts/SankeyChart';
import { CURRENCIES, type CurrencyCode } from '../core/currencies';
import {
  type LicenseState,
  loadLicenseState,
} from '../core/license';
import { computeSankeyLayout } from '../core/moneyMath';
import {
  canPromptInstall,
  isStandaloneMode,
  subscribePwaInstall,
} from '../core/pwaInstall';
import { simulateRunway } from '../core/runwayEngine';
import {
  type CashflowDocument,
  createId,
  createPresetDocument,
  getActiveScenario,
  type LifeEvent,
  type PresetId,
  type Scenario,
} from '../core/schema';
import {
  deleteWorkspaceDocument,
  isSampleBannerDismissed,
  loadSavedTheme,
  saveThemePreference,
  saveWorkspaceDocument,
  setSampleBannerDismissed,
} from '../core/storage';
import { applyThemeToDocument, type ThemeId } from '../core/themes';
import { HeaderBar } from './components/HeaderBar';
import { KpiStrip } from './components/KpiStrip';
import { ModalDialog } from './components/ModalDialog';
import { UndoHistoryManager } from './components/UndoHistory';
import { NumbersEditor } from './views/NumbersEditor';
import { SandboxSliders } from './views/SandboxSliders';

export type ModalId =
  | 'event'
  | 'csv'
  | 'vault'
  | 'export'
  | 'pro'
  | 'limit'
  | 'install'
  | 'guide'
  | null;

export type LimitReason = 'events' | 'scenarios' | 'horizon' | 'lump-sum' | 'csv' | 'vault' | 'snapshot';

export interface AppShellProps {
  initialDocuments: CashflowDocument[];
  initialActiveDoc: CashflowDocument;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export function AppShell({ initialDocuments, initialActiveDoc }: AppShellProps) {
  const [documents, setDocuments] = useState<CashflowDocument[]>(initialDocuments);
  const [doc, setDoc] = useState<CashflowDocument>(initialActiveDoc);
  const [theme, setTheme] = useState<ThemeId>(() => loadSavedTheme());
  const [license, setLicense] = useState<LicenseState>(() => loadLicenseState());
  const [sampleBannerDismissed, setBannerDismissed] = useState<boolean>(() =>
    isSampleBannerDismissed()
  );

  const [numbersOpen, setNumbersOpen] = useState(false);
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const [stageFocus, setStageFocus] = useState<'split' | 'flow' | 'runway'>('split');
  const [mobileTab, setMobileTab] = useState<'flow' | 'runway' | 'numbers'>('flow');
  const [activeModal, setActiveModal] = useState<ModalId>(null);
  const [limitReason, setLimitReason] = useState<LimitReason>('events');
  const [editingEvent, setEditingEvent] = useState<LifeEvent | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [installReady, setInstallReady] = useState<boolean>(() => !isStandaloneMode());

  // Undo/Redo history manager + version tick to refresh canUndo/canRedo immediately
  const undoRef = useRef<UndoHistoryManager<CashflowDocument>>(
    new UndoHistoryManager<CashflowDocument>()
  );
  const [, setHistoryTick] = useState(0);
  const docRef = useRef<CashflowDocument>(doc);
  docRef.current = doc;
  const docsRef = useRef<CashflowDocument[]>(documents);
  docsRef.current = documents;

  // Guard deleting active workspace so autosave never resurrects it
  const suppressNextSaveRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3200);
    return () => clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    applyThemeToDocument(theme);
    saveThemePreference(theme);
  }, [theme]);

  useEffect(() => {
    return subscribePwaInstall(() => {
      setInstallReady(!isStandaloneMode() || canPromptInstall());
    });
  }, []);

  // Dual-write persistence on document change (guarded against post-delete resurrection)
  useEffect(() => {
    if (suppressNextSaveRef.current) {
      suppressNextSaveRef.current = false;
      return;
    }
    let cancelled = false;
    void saveWorkspaceDocument(doc, docsRef.current).then((nextList) => {
      if (!cancelled) {
        setDocuments(nextList);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [doc]);

  const applyDocChange = useCallback(
    (
      updater: (prev: CashflowDocument) => CashflowDocument,
      mode: 'discrete' | 'debounced' | 'batch' = 'debounced'
    ) => {
      const prev = docRef.current;
      const nextRaw = updater(prev);
      const next: CashflowDocument = { ...nextRaw, updatedAt: Date.now() };
      if (mode === 'discrete') {
        undoRef.current.recordDiscrete(prev, next);
      } else if (mode === 'debounced') {
        undoRef.current.recordDebounced(prev, () => setHistoryTick((n) => n + 1));
      }
      setDoc(next);
      setHistoryTick((n) => n + 1);
    },
    []
  );

  const handleUndo = useCallback(() => {
    const prev = undoRef.current.undo(docRef.current);
    if (!prev) return;
    setDoc({ ...prev, updatedAt: Date.now() });
    setHistoryTick((n) => n + 1);
  }, []);

  const handleRedo = useCallback(() => {
    const next = undoRef.current.redo(docRef.current);
    if (!next) return;
    setDoc({ ...next, updatedAt: Date.now() });
    setHistoryTick((n) => n + 1);
  }, []);

  // Global keyboard shortcuts (blocked when any <dialog open> or editable input is focused)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      if (isEditableTarget(e.target)) return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if (e.key === '?' && !mod) {
        e.preventDefault();
        setActiveModal('guide');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  const activeScenario = useMemo(() => getActiveScenario(doc), [doc]);

  const sankeyLayout = useMemo(
    () => computeSankeyLayout(doc, activeScenario, 760, 340),
    [doc, activeScenario]
  );

  const runwaySim = useMemo(() => {
    const compareOthers = license.isPro
      ? doc.scenarios.filter((s) => s.id !== activeScenario.id).slice(0, 3)
      : [];
    return simulateRunway(doc, activeScenario, compareOthers);
  }, [doc, activeScenario, license.isPro]);

  // Expose deterministic inspection hook for Playwright & debugging
  useEffect(() => {
    const win = window as unknown as Record<string, unknown>;
    win.__CF__ = {
      getDoc: () => docRef.current,
      getSummary: () => sankeyLayout.summary,
      getRunway: () => runwaySim,
      getLicense: () => license,
      getTheme: () => theme,
      canUndo: () => undoRef.current.canUndo,
      canRedo: () => undoRef.current.canRedo,
      hasPendingEdit: () => undoRef.current.hasPendingEdit,
    };
  }, [sankeyLayout, runwaySim, license, theme]);

  const patchActiveScenario = useCallback(
    (patch: Partial<Scenario>, discrete = false) => {
      applyDocChange(
        (prev) => ({
          ...prev,
          scenarios: prev.scenarios.map((s) =>
            s.id === prev.activeScenarioId ? { ...s, ...patch } : s
          ),
        }),
        discrete ? 'discrete' : 'batch'
      );
    },
    [applyDocChange]
  );

  const handleResetSliders = () => {
    patchActiveScenario(
      {
        incomeDeltaPct: 0,
        spendDeltaPct: 0,
        housingDeltaCents: 0,
        annualInflationPct: 3,
      },
      true
    );
  };

  const handleLoadPreset = (preset: PresetId) => {
    const fresh = createPresetDocument(preset, doc.currency);
    undoRef.current.recordDiscrete(docRef.current, fresh);
    setDoc(fresh);
    setBannerDismissed(false);
    setSampleBannerDismissed(false);
    if (preset === 'blank') {
      setNumbersOpen(true);
      setMobileTab('numbers');
    }
    setHistoryTick((n) => n + 1);
    showToast(`Loaded "${fresh.name}"`);
  };

  const handleSelectDoc = (docId: string) => {
    const target = documents.find((d) => d.id === docId);
    if (!target || target.id === doc.id) return;
    undoRef.current.reset();
    suppressNextSaveRef.current = true;
    setDoc(target);
    setHistoryTick((n) => n + 1);
  };

  const handleDeleteDoc = async (docId: string) => {
    suppressNextSaveRef.current = true;
    const result = await deleteWorkspaceDocument(docId, docsRef.current);
    undoRef.current.reset();
    setDocuments(result.documents);
    setDoc(result.activeDoc);
    setHistoryTick((n) => n + 1);
    showToast('Workspace deleted');
  };

  const handleSelectCurrency = (currency: CurrencyCode) => {
    applyDocChange(
      (prev) => ({
        ...prev,
        currency,
        locale: CURRENCIES[currency].defaultLocale,
      }),
      'discrete'
    );
  };

  const handleFocusBucket = (bucketId: string) => {
    setNumbersOpen(true);
    setMobileTab('numbers');
    setFocusedItemId(bucketId);
  };

  const handleFocusIncome = (incomeId: string) => {
    setNumbersOpen(true);
    setMobileTab('numbers');
    setFocusedItemId(incomeId);
  };

  const handleToggleEvent = (eventId: string) => {
    applyDocChange(
      (prev) => ({
        ...prev,
        scenarios: prev.scenarios.map((s) =>
          s.id === prev.activeScenarioId
            ? {
                ...s,
                events: s.events.map((ev) =>
                  ev.id === eventId ? { ...ev, enabled: !ev.enabled } : ev
                ),
              }
            : s
        ),
      }),
      'discrete'
    );
  };

  const handleDeleteEvent = (eventId: string) => {
    applyDocChange(
      (prev) => ({
        ...prev,
        scenarios: prev.scenarios.map((s) =>
          s.id === prev.activeScenarioId
            ? { ...s, events: s.events.filter((ev) => ev.id !== eventId) }
            : s
        ),
      }),
      'discrete'
    );
  };

  const handleQuickAddEvent = () => {
    const newEvt: LifeEvent = {
      id: createId('evt'),
      label: 'Car Down Payment',
      enabled: true,
      startMonth: 6,
      durationMonths: 1,
      monthlyIncomeDeltaCents: 0,
      monthlySpendDeltaCents: 0,
      oneTimeDeltaCents: doc.currency === 'JPY' ? -700000 : -600000,
    };
    setEditingEvent(newEvt);
    setActiveModal('event');
  };

  const openLimit = (reason: LimitReason) => {
    setLimitReason(reason);
    setActiveModal('limit');
  };

  return (
    <div class="cf-app" data-testid="app-root">
      <HeaderBar
        docName={doc.name}
        isPro={license.isPro}
        canUndo={undoRef.current.canUndo}
        canRedo={undoRef.current.canRedo}
        numbersOpen={numbersOpen}
        theme={theme}
        currency={doc.currency}
        documents={documents}
        activeDocId={doc.id}
        showInstallAction={installReady}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onToggleNumbers={() => setNumbersOpen((v) => !v)}
        onOpenCsv={() => setActiveModal('csv')}
        onOpenVault={() => setActiveModal('vault')}
        onOpenExport={() => setActiveModal('export')}
        onOpenPro={() => setActiveModal('pro')}
        onOpenInstall={() => setActiveModal('install')}
        onOpenGuide={() => setActiveModal('guide')}
        onSelectTheme={setTheme}
        onSelectCurrency={handleSelectCurrency}
        onSelectDoc={handleSelectDoc}
        onDeleteDoc={(id) => void handleDeleteDoc(id)}
        onLoadPreset={handleLoadPreset}
      />

      {/* Calm dismissible sample household top bar */}
      {doc.isSample && !sampleBannerDismissed && (
        <div class="cf-sample-bar" data-testid="sample-banner">
          <span>
            <strong>Sample household:</strong> edit freely, switch preset, or{' '}
            <button
              type="button"
              class="cf-link-btn"
              onClick={() => handleLoadPreset('blank')}
            >
              Start Blank
            </button>
            .
          </span>
          <div class="cf-sample-bar__actions">
            <button
              type="button"
              class="cf-btn cf-btn--ghost cf-btn--xs"
              onClick={() => {
                setNumbersOpen(true);
                setMobileTab('numbers');
              }}
            >
              Enter My Numbers
            </button>
            <button
              type="button"
              class="cf-icon-btn cf-icon-btn--sm"
              aria-label="Dismiss sample banner"
              onClick={() => {
                setBannerDismissed(true);
                setSampleBannerDismissed(true);
              }}
            >
              ×
            </button>
          </div>
        </div>
      )}

      <main class="cf-main">
        <KpiStrip
          summary={sankeyLayout.summary}
          currency={doc.currency}
          locale={doc.locale}
          emergencyTargetMonths={doc.emergencyTargetMonths}
        />

        {/* Mobile 3-tab switcher (Flow | Runway | Numbers) */}
        <nav class="cf-mobile-tabs" aria-label="Workspace views">
          <button
            type="button"
            class={`cf-tab-btn${mobileTab === 'flow' ? ' cf-tab-btn--active' : ''}`}
            data-testid="mobile-tab-flow"
            onClick={() => setMobileTab('flow')}
          >
            Flow
          </button>
          <button
            type="button"
            class={`cf-tab-btn${mobileTab === 'runway' ? ' cf-tab-btn--active' : ''}`}
            data-testid="mobile-tab-runway"
            onClick={() => setMobileTab('runway')}
          >
            Runway
          </button>
          <button
            type="button"
            class={`cf-tab-btn${mobileTab === 'numbers' ? ' cf-tab-btn--active' : ''}`}
            data-testid="mobile-tab-numbers"
            onClick={() => setMobileTab('numbers')}
          >
            Numbers
          </button>
        </nav>

        {/* Main 2-pane workspace */}
        <div class={`cf-workspace${numbersOpen ? ' cf-workspace--with-drawer' : ''}`}>
          {/* Primary Charts Stage */}
          <div class="cf-stage">
            <div class="cf-stage__toolbar cf-desktop-only">
              <div class="cf-seg-group" role="group" aria-label="Chart layout">
                <button
                  type="button"
                  class={`cf-seg-btn${stageFocus === 'split' ? ' cf-seg-btn--active' : ''}`}
                  onClick={() => setStageFocus('split')}
                >
                  Split View
                </button>
                <button
                  type="button"
                  class={`cf-seg-btn${stageFocus === 'flow' ? ' cf-seg-btn--active' : ''}`}
                  onClick={() => setStageFocus('flow')}
                >
                  Flow Only
                </button>
                <button
                  type="button"
                  class={`cf-seg-btn${stageFocus === 'runway' ? ' cf-seg-btn--active' : ''}`}
                  onClick={() => setStageFocus('runway')}
                >
                  Runway Only
                </button>
              </div>
              <span class="cf-offline-pill" title="Zero bank logins, zero analytics, zero cloud sync">
                100% Offline
              </span>
            </div>

            {/* Sankey Cashflow Card */}
            <section
              class={`cf-card cf-chart-card${stageFocus === 'runway' ? ' cf-desktop-hidden' : ''}${mobileTab !== 'flow' ? ' cf-mobile-hidden' : ''}`}
              aria-label="Monthly Cashflow Sankey"
            >
              <div class="cf-card__header">
                <div>
                  <h2 class="cf-card__title">Monthly Cashflow Flow</h2>
                  <p class="cf-card__sub">
                    Inflow to core buckets ({activeScenario.name})
                  </p>
                </div>
                <button
                  type="button"
                  class="cf-btn cf-btn--ghost cf-btn--sm"
                  onClick={() => {
                    setNumbersOpen(true);
                    setMobileTab('numbers');
                  }}
                >
                  Edit Numbers
                </button>
              </div>
              <SankeyChart
                layout={sankeyLayout}
                currency={doc.currency}
                locale={doc.locale}
                onSelectBucket={handleFocusBucket}
                onSelectIncome={handleFocusIncome}
              />
            </section>

            {/* Runway Card */}
            <section
              class={`cf-card cf-chart-card${stageFocus === 'flow' ? ' cf-desktop-hidden' : ''}${mobileTab !== 'runway' ? ' cf-mobile-hidden' : ''}`}
              aria-label="Multi-Year Cash Runway"
            >
              <div class="cf-card__header">
                <div>
                  <h2 class="cf-card__title">What-If Cash Runway</h2>
                  <p class="cf-card__sub">
                    {activeScenario.horizonMonths}-month liquid balance vs. baseline
                  </p>
                </div>
              </div>
              <RunwayChart
                simulation={runwaySim}
                events={activeScenario.events}
                currency={doc.currency}
                locale={doc.locale}
              />
            </section>
          </div>

          {/* Right Dock: Sliders & Life Events */}
          <aside class={`cf-dock${mobileTab === 'numbers' ? ' cf-mobile-hidden' : ''}`}>
            <SandboxSliders
              scenario={activeScenario}
              currency={doc.currency}
              locale={doc.locale}
              isPro={license.isPro}
              onBeginBatch={() => undoRef.current.beginBatch(docRef.current)}
              onCommitBatch={() => {
                undoRef.current.commitBatch(docRef.current);
                setHistoryTick((n) => n + 1);
              }}
              onPatchScenario={patchActiveScenario}
              onResetSliders={handleResetSliders}
              onAddEvent={handleQuickAddEvent}
              onEditEvent={(ev) => {
                setEditingEvent(ev);
                setActiveModal('event');
              }}
              onToggleEvent={handleToggleEvent}
              onDeleteEvent={handleDeleteEvent}
              onOpenLimit={openLimit}
            />
          </aside>

          {/* Collapsible Numbers Drawer (Desktop side panel / Mobile tab) */}
          <aside
            class={`cf-drawer${numbersOpen ? ' cf-drawer--open' : ''}${mobileTab !== 'numbers' ? ' cf-mobile-hidden' : ''}`}
            aria-label="Numbers editor"
          >
            <div class="cf-card cf-drawer__card">
              <NumbersEditor
                doc={doc}
                focusedItemId={focusedItemId}
                onUpdateDoc={(fn, discrete) =>
                  applyDocChange(fn, discrete ? 'discrete' : 'debounced')
                }
                onOpenCsvImport={() => setActiveModal('csv')}
              />
            </div>
          </aside>
        </div>
      </main>

      {/* Temporary M2 modal stubs replaced with full Pro dialogs in Milestone 3 & 4 */}
      <ModalDialog
        open={activeModal !== null}
        title={
          activeModal === 'limit'
            ? 'Free Plan Limit Reached'
            : activeModal === 'event'
              ? editingEvent
                ? 'Edit Life Event'
                : 'Add Life Event'
              : 'Coming in Milestone 3'
        }
        onClose={() => setActiveModal(null)}
        testId="active-modal"
      >
        <p class="cf-muted-note">
          {activeModal === 'limit'
            ? `This action (${limitReason}) unlocks with a one-time $29 Pro license.`
            : 'Full dialog workflow wired in Milestone 3.'}
        </p>
      </ModalDialog>

      {toastMsg && (
        <div class="cf-toast" role="status" aria-live="polite">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
