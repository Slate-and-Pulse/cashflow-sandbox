import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { RunwayChart } from '../charts/RunwayChart';
import { SankeyChart } from '../charts/SankeyChart';
import { CURRENCIES, type CurrencyCode } from '../core/currencies';
import {
  type LicenseState,
  loadLicenseState,
} from '../core/license';
import {
  computeSankeyLayout,
  findPrimaryHousingBucketLabel,
} from '../core/moneyMath';
import {
  canPromptInstall,
  isStandaloneMode,
  subscribePwaInstall,
} from '../core/pwaInstall';
import { simulateRunway } from '../core/runwayEngine';
import {
  type BucketItem,
  type CashflowDocument,
  createId,
  createPresetDocument,
  type CsvRule,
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
  writeWorkspaceDocumentSync,
} from '../core/storage';
import { applyThemeToDocument, type ThemeId } from '../core/themes';
import { HeaderBar } from './components/HeaderBar';
import { KpiStrip } from './components/KpiStrip';
import { UndoHistoryManager } from './components/UndoHistory';
import { CsvImportDialog } from './dialogs/CsvImportDialog';
import { ExportDialog } from './dialogs/ExportDialog';
import { GuideDialog } from './dialogs/GuideDialog';
import { InstallAppDialog } from './dialogs/InstallAppDialog';
import { LifeEventDialog } from './dialogs/LifeEventDialog';
import { LimitDialog } from './dialogs/LimitDialog';
import { ProLicenseDialog } from './dialogs/ProLicenseDialog';
import { ScenarioCompareBar } from './dialogs/ScenarioCompareBar';
import { VaultBackupDialog } from './dialogs/VaultBackupDialog';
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

export type LimitReason =
  | 'events'
  | 'scenarios'
  | 'horizon'
  | 'lump-sum'
  | 'csv'
  | 'vault'
  | 'snapshot';

export interface AppShellProps {
  initialDocuments: CashflowDocument[];
  initialActiveDoc: CashflowDocument;
}

const LS_INSTALL_STRIP_DISMISSED = 'cf_sandbox_install_strip_dismissed_v1';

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

function getAssetPrefix(): string {
  if (typeof window === 'undefined') return './';
  return window.location.pathname.startsWith('/app') ? '../' : './';
}

export function AppShell({ initialDocuments, initialActiveDoc }: AppShellProps) {
  const [documents, setDocuments] = useState<CashflowDocument[]>(initialDocuments);
  const [doc, setDoc] = useState<CashflowDocument>(initialActiveDoc);
  const [theme, setTheme] = useState<ThemeId>(() => loadSavedTheme());
  const [license, setLicense] = useState<LicenseState>(() => loadLicenseState());
  const [sampleBannerDismissed, setBannerDismissed] = useState<boolean>(() =>
    isSampleBannerDismissed()
  );
  const [installStripDismissed, setInstallStripDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LS_INSTALL_STRIP_DISMISSED) === '1';
    } catch {
      return false;
    }
  });

  const [numbersOpen, setNumbersOpen] = useState(false);
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const [stageFocus, setStageFocus] = useState<'split' | 'flow' | 'runway'>('split');
  const [mobileTab, setMobileTab] = useState<'flow' | 'runway' | 'numbers'>('flow');
  const [activeModal, setActiveModal] = useState<ModalId>(null);
  const [limitReason, setLimitReason] = useState<LimitReason>('events');
  const [editingEvent, setEditingEvent] = useState<LifeEvent | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [installReady, setInstallReady] = useState<boolean>(() => !isStandaloneMode());

  const assetPrefix = useMemo(() => getAssetPrefix(), []);

  const undoRef = useRef<UndoHistoryManager<CashflowDocument>>(
    new UndoHistoryManager<CashflowDocument>()
  );
  const [, setHistoryTick] = useState(0);
  const docRef = useRef<CashflowDocument>(doc);
  docRef.current = doc;
  const docsRef = useRef<CashflowDocument[]>(documents);
  docsRef.current = documents;
  const suppressNextSaveRef = useRef(false);

  const showToast = useCallback((msg: string) => setToastMsg(msg), []);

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

  useEffect(() => {
    if (suppressNextSaveRef.current) {
      suppressNextSaveRef.current = false;
      return;
    }
    let cancelled = false;
    void saveWorkspaceDocument(doc, docsRef.current).then((nextList) => {
      if (!cancelled) setDocuments(nextList);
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
      const next: CashflowDocument = { ...updater(prev), updatedAt: Date.now() };
      if (mode === 'discrete') {
        undoRef.current.recordDiscrete(prev, next);
      } else if (mode === 'debounced') {
        undoRef.current.recordDebounced(prev, () => setHistoryTick((n) => n + 1));
      }
      const nextDocs = writeWorkspaceDocumentSync(next, docsRef.current);
      docsRef.current = nextDocs;
      docRef.current = next;
      setDocuments(nextDocs);
      setDoc(next);
      setHistoryTick((n) => n + 1);
    },
    []
  );

  const handleUndo = useCallback(() => {
    const prev = undoRef.current.undo(docRef.current);
    if (!prev) return;
    const next = { ...prev, updatedAt: Date.now() };
    const nextDocs = writeWorkspaceDocumentSync(next, docsRef.current);
    docsRef.current = nextDocs;
    docRef.current = next;
    setDocuments(nextDocs);
    setDoc(next);
    setHistoryTick((n) => n + 1);
  }, []);

  const handleRedo = useCallback(() => {
    const nextRaw = undoRef.current.redo(docRef.current);
    if (!nextRaw) return;
    const next = { ...nextRaw, updatedAt: Date.now() };
    const nextDocs = writeWorkspaceDocumentSync(next, docsRef.current);
    docsRef.current = nextDocs;
    docRef.current = next;
    setDocuments(nextDocs);
    setDoc(next);
    setHistoryTick((n) => n + 1);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape' && numbersOpen && !isEditableTarget(e.target)) {
        setNumbersOpen(false);
        return;
      }
      if (isEditableTarget(e.target)) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (e.key === '?' && !mod) {
        e.preventDefault();
        setActiveModal('guide');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, numbersOpen]);

  const activeScenario = useMemo(() => getActiveScenario(doc), [doc]);
  const housingBucketLabel = useMemo(
    () => findPrimaryHousingBucketLabel(doc.buckets),
    [doc.buckets]
  );
  const sankeyLayout = useMemo(
    () => computeSankeyLayout(doc, activeScenario, 800, 340),
    [doc, activeScenario]
  );
  const runwaySim = useMemo(() => {
    const compareOthers = license.isPro
      ? doc.scenarios.filter((s) => s.id !== activeScenario.id).slice(0, 3)
      : [];
    return simulateRunway(doc, activeScenario, compareOthers);
  }, [doc, activeScenario, license.isPro]);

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

  const openLimit = (reason: LimitReason) => {
    setLimitReason(reason);
    setActiveModal('limit');
  };

  const handleLoadPreset = (preset: PresetId) => {
    const fresh = createPresetDocument(preset, doc.currency);
    undoRef.current.recordDiscrete(docRef.current, fresh);
    const nextDocs = writeWorkspaceDocumentSync(fresh, docsRef.current);
    docsRef.current = nextDocs;
    docRef.current = fresh;
    setDocuments(nextDocs);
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

  const handleRenameDoc = (nextName: string) => {
    applyDocChange((prev) => ({ ...prev, name: nextName, isSample: false }), 'discrete');
    showToast(`Renamed workspace to "${nextName}"`);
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

  const handleSaveLifeEvent = (evt: LifeEvent) => {
    applyDocChange((prev) => ({
      ...prev,
      scenarios: prev.scenarios.map((s) => {
        if (s.id !== prev.activeScenarioId) return s;
        const exists = s.events.some((e) => e.id === evt.id);
        return {
          ...s,
          events: exists
            ? s.events.map((e) => (e.id === evt.id ? evt : e))
            : [...s.events, evt],
        };
      }),
    }), 'discrete');
    showToast(`Saved event "${evt.label}"`);
  };

  const handleDeleteEvent = (eventId: string) => {
    applyDocChange((prev) => ({
      ...prev,
      scenarios: prev.scenarios.map((s) =>
        s.id === prev.activeScenarioId
          ? { ...s, events: s.events.filter((ev) => ev.id !== eventId) }
          : s
      ),
    }), 'discrete');
  };

  const handleDuplicateScenario = () => {
    const copyId = createId('scn');
    applyDocChange((prev) => {
      const cur = getActiveScenario(prev);
      const copy: Scenario = {
        ...structuredClone(cur),
        id: copyId,
        name: `${cur.name} (${prev.scenarios.length + 1})`,
      };
      return {
        ...prev,
        scenarios: [...prev.scenarios, copy],
        activeScenarioId: copyId,
      };
    }, 'discrete');
    showToast('Created comparison scenario');
  };

  const handleApplyCsvBuckets = (
    mode: 'merge' | 'replace',
    nextBuckets: BucketItem[],
    estimatedMonthlyIncomeCents: number,
    rulesToSave?: CsvRule[]
  ) => {
    applyDocChange((prev) => {
      const buckets =
        mode === 'replace' ? nextBuckets : [...prev.buckets, ...nextBuckets];
      const incomes =
        mode === 'replace' && estimatedMonthlyIncomeCents > 0
          ? [{ id: createId('inc'), label: 'Imported Monthly Income', monthlyCents: estimatedMonthlyIncomeCents }]
          : prev.incomes;
      const nextName =
        mode === 'replace' && prev.isSample ? 'My Cashflow' : prev.name;
      return {
        ...prev,
        name: nextName,
        isSample: false,
        incomes,
        buckets,
        csvRules: rulesToSave ?? prev.csvRules,
      };
    }, 'discrete');
    showToast(`Applied ${nextBuckets.length} buckets from CSV`);
  };

  const handleImportDocument = (imported: CashflowDocument) => {
    undoRef.current.recordDiscrete(docRef.current, imported);
    const next = { ...imported, updatedAt: Date.now() };
    const nextDocs = writeWorkspaceDocumentSync(next, docsRef.current);
    docsRef.current = nextDocs;
    docRef.current = next;
    setDocuments(nextDocs);
    setDoc(next);
    setHistoryTick((n) => n + 1);
    showToast(`Restored "${imported.name}"`);
  };

  const dismissInstallStrip = () => {
    setInstallStripDismissed(true);
    try {
      localStorage.setItem(LS_INSTALL_STRIP_DISMISSED, '1');
    } catch {
      // ignore
    }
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
        assetPrefix={assetPrefix}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onRenameDoc={handleRenameDoc}
        onToggleNumbers={() => setNumbersOpen((v) => !v)}
        onOpenCsv={() => setActiveModal('csv')}
        onOpenVault={() => setActiveModal('vault')}
        onOpenExport={() => setActiveModal('export')}
        onOpenPro={() => setActiveModal('pro')}
        onOpenInstall={() => setActiveModal('install')}
        onOpenGuide={() => setActiveModal('guide')}
        onSelectTheme={setTheme}
        onSelectCurrency={(c: CurrencyCode) =>
          applyDocChange(
            (prev) => ({ ...prev, currency: c, locale: CURRENCIES[c].defaultLocale }),
            'discrete'
          )
        }
        onSelectDoc={handleSelectDoc}
        onDeleteDoc={(id) => void handleDeleteDoc(id)}
        onLoadPreset={handleLoadPreset}
      />

      {doc.isSample && !sampleBannerDismissed && (
        <div class="cf-sample-bar" data-testid="sample-banner">
          <span>
            <strong>Sample household:</strong> edit any number, switch presets, or{' '}
            <button type="button" class="cf-link-btn" onClick={() => handleLoadPreset('blank')}>
              Start Blank
            </button>
            .
          </span>
          <div class="cf-sample-bar__actions">
            <button
              type="button"
              class="cf-btn cf-btn--ghost cf-btn--xs"
              data-testid="enter-my-numbers-btn"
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

        <ScenarioCompareBar
          scenarios={doc.scenarios}
          activeScenarioId={doc.activeScenarioId}
          isPro={license.isPro}
          onSelectScenario={(id) =>
            applyDocChange((prev) => ({ ...prev, activeScenarioId: id }), 'discrete')
          }
          onDuplicateScenario={handleDuplicateScenario}
          onRenameScenario={(id, name) =>
            applyDocChange(
              (prev) => ({
                ...prev,
                scenarios: prev.scenarios.map((s) => (s.id === id ? { ...s, name } : s)),
              }),
              'discrete'
            )
          }
          onDeleteScenario={(id) =>
            applyDocChange((prev) => {
              const rest = prev.scenarios.filter((s) => s.id !== id);
              if (rest.length === 0) return prev;
              return { ...prev, scenarios: rest, activeScenarioId: rest[0]!.id };
            }, 'discrete')
          }
          onOpenLimit={() => openLimit('scenarios')}
        />

        <nav class="cf-mobile-tabs" aria-label="Workspace views">
          {(['flow', 'runway', 'numbers'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              class={`cf-tab-btn${mobileTab === tab ? ' cf-tab-btn--active' : ''}`}
              data-testid={`mobile-tab-${tab}`}
              onClick={() => setMobileTab(tab)}
            >
              {tab === 'flow' ? 'Flow' : tab === 'runway' ? 'Runway' : 'Numbers'}
            </button>
          ))}
        </nav>

        <div class={`cf-workspace${numbersOpen ? ' cf-workspace--with-drawer' : ''}`}>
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
              <span class="cf-offline-pill" title="Zero bank logins, zero accounts, zero cloud uploads">
                Works 100% Offline
              </span>
            </div>

            <section
              class={`cf-card cf-chart-card${stageFocus === 'runway' ? ' cf-desktop-hidden' : ''}${mobileTab !== 'flow' ? ' cf-mobile-hidden' : ''}`}
              aria-label="Monthly Cashflow Flow"
            >
              <div class="cf-card__header">
                <div>
                  <h2 class="cf-card__title">Monthly Cashflow</h2>
                  <p class="cf-card__sub">Where your take-home pay goes ({activeScenario.name})</p>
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
                onSelectBucket={(id) => {
                  setNumbersOpen(true);
                  setMobileTab('numbers');
                  setFocusedItemId(id);
                }}
                onSelectIncome={(id) => {
                  setNumbersOpen(true);
                  setMobileTab('numbers');
                  setFocusedItemId(id);
                }}
              />
            </section>

            <section
              class={`cf-card cf-chart-card${stageFocus === 'flow' ? ' cf-desktop-hidden' : ''}${mobileTab !== 'runway' ? ' cf-mobile-hidden' : ''}`}
              aria-label="Multi-Year Cash Runway"
            >
              <div class="cf-card__header">
                <div>
                  <h2 class="cf-card__title">What-If Cash Runway</h2>
                  <p class="cf-card__sub">
                    {activeScenario.horizonMonths}-month liquid balance vs. current plan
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

          <aside class={`cf-dock${mobileTab === 'numbers' ? ' cf-mobile-hidden' : ''}`}>
            <SandboxSliders
              scenario={activeScenario}
              housingBucketLabel={housingBucketLabel}
              currency={doc.currency}
              locale={doc.locale}
              isPro={license.isPro}
              onBeginBatch={() => undoRef.current.beginBatch(docRef.current)}
              onCommitBatch={() => {
                undoRef.current.commitBatch(docRef.current);
                setHistoryTick((n) => n + 1);
              }}
              onPatchScenario={patchActiveScenario}
              onResetSliders={() =>
                patchActiveScenario(
                  {
                    incomeDeltaPct: 0,
                    spendDeltaPct: 0,
                    housingDeltaCents: 0,
                    annualInflationPct: 3,
                    annualCashYieldPct: 0,
                  },
                  true
                )
              }
              onAddEvent={() => {
                setEditingEvent(null);
                setActiveModal('event');
              }}
              onEditEvent={(ev) => {
                setEditingEvent(ev);
                setActiveModal('event');
              }}
              onToggleEvent={(eventId) =>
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
                )
              }
              onDeleteEvent={handleDeleteEvent}
              onOpenLimit={openLimit}
            />
          </aside>

          {/* Slide-over backdrop on desktop/laptop (<1440px) when Numbers drawer is open */}
          {numbersOpen && (
            <div
              class="cf-drawer-backdrop"
              data-testid="numbers-drawer-backdrop"
              aria-hidden="true"
              onClick={() => setNumbersOpen(false)}
            />
          )}

          <aside
            class={`cf-drawer${numbersOpen ? ' cf-drawer--open' : ''}${mobileTab !== 'numbers' ? ' cf-mobile-hidden' : ''}`}
            aria-label="Your Numbers editor"
            data-testid="numbers-drawer"
          >
            <div class="cf-card cf-drawer__card">
              <NumbersEditor
                doc={doc}
                focusedItemId={focusedItemId}
                onUpdateDoc={(fn, discrete) =>
                  applyDocChange(fn, discrete ? 'discrete' : 'debounced')
                }
                onOpenCsvImport={() => setActiveModal('csv')}
                onClose={() => setNumbersOpen(false)}
              />
            </div>
          </aside>
        </div>

        {/* Slim mobile/tablet install strip (auto-hidden when installed or dismissed) */}
        {installReady && !installStripDismissed && (
          <div class="cf-install-strip cf-install-chrome" data-testid="mobile-install-strip">
            <span>Install offline app in ~5 sec (free, no account)</span>
            <div class="cf-install-strip__actions">
              <button
                type="button"
                class="cf-btn cf-btn--secondary cf-btn--xs"
                onClick={() => setActiveModal('install')}
              >
                Install
              </button>
              <button
                type="button"
                class="cf-icon-btn cf-icon-btn--sm"
                aria-label="Dismiss install reminder"
                onClick={dismissInstallStrip}
              >
                ×
              </button>
            </div>
          </div>
        )}
      </main>

      <LifeEventDialog
        open={activeModal === 'event'}
        initialEvent={editingEvent}
        horizonMonths={activeScenario.horizonMonths}
        currency={doc.currency}
        onSave={handleSaveLifeEvent}
        onDelete={handleDeleteEvent}
        onClose={() => setActiveModal(null)}
      />

      <CsvImportDialog
        open={activeModal === 'csv'}
        currency={doc.currency}
        locale={doc.locale}
        isPro={license.isPro}
        savedRules={doc.csvRules}
        onApplyBuckets={handleApplyCsvBuckets}
        onOpenLimit={() => openLimit('csv')}
        onClose={() => setActiveModal(null)}
      />

      <VaultBackupDialog
        open={activeModal === 'vault'}
        doc={doc}
        isPro={license.isPro}
        onImportDocument={handleImportDocument}
        onOpenLimit={() => openLimit('vault')}
        onClose={() => setActiveModal(null)}
      />

      <ProLicenseDialog
        open={activeModal === 'pro'}
        license={license}
        onLicenseChange={setLicense}
        onClose={() => setActiveModal(null)}
      />

      <LimitDialog
        open={activeModal === 'limit'}
        reason={limitReason}
        onUnlockPro={() => setActiveModal('pro')}
        onClose={() => setActiveModal(null)}
      />

      <InstallAppDialog
        open={activeModal === 'install'}
        onClose={() => setActiveModal(null)}
      />

      <GuideDialog
        open={activeModal === 'guide'}
        assetPrefix={assetPrefix}
        onClose={() => setActiveModal(null)}
      />

      <ExportDialog
        open={activeModal === 'export'}
        doc={doc}
        theme={theme}
        isPro={license.isPro}
        onOpenLimit={() => openLimit('snapshot')}
        onClose={() => setActiveModal(null)}
      />

      {toastMsg && (
        <div class="cf-toast" role="status" aria-live="polite">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
