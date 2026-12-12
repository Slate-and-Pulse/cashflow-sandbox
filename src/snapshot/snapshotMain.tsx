import { type JSX, render } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { RunwayChart } from '../charts/RunwayChart';
import { SankeyChart } from '../charts/SankeyChart';
import { formatMoney } from '../core/currencies';
import { computeSankeyLayout, findPrimaryHousingBucketLabel } from '../core/moneyMath';
import { formatProjectionMonth, simulateRunway } from '../core/runwayEngine';
import {
  type CashflowDocument,
  getActiveScenario,
  type Scenario,
  validateAndFix,
} from '../core/schema';
import {
  applyThemeToDocument,
  isThemeId,
  THEME_IDS,
  type ThemeId,
} from '../core/themes';
import {
  hydrateRedactedToVirtualDoc,
  type SnapshotEnvelope,
} from '../export/redactPayload';
import { KpiStrip } from '../ui/components/KpiStrip';

function sliderStyle(val: number, min: number, max: number): JSX.CSSProperties {
  return {
    '--attr-min': String(min),
    '--attr-max': String(max),
    '--control-value': String(val),
  } as JSX.CSSProperties;
}

interface SnapshotAppProps {
  envelope: SnapshotEnvelope;
  initialDoc: CashflowDocument;
}

function SnapshotViewerApp({ envelope, initialDoc }: SnapshotAppProps) {
  const redacted = envelope.kind === 'redacted';
  const [doc, setDoc] = useState<CashflowDocument>(initialDoc);
  const [theme, setTheme] = useState<ThemeId>(
    isThemeId(envelope.theme) ? envelope.theme : 'midnight-slate'
  );

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const activeScenario = useMemo(() => getActiveScenario(doc), [doc]);
  const housingLabel = useMemo(() => findPrimaryHousingBucketLabel(doc.buckets), [doc.buckets]);
  const sankeyLayout = useMemo(
    () => computeSankeyLayout(doc, activeScenario, 800, 340),
    [doc, activeScenario]
  );
  const runwaySim = useMemo(() => {
    const others = doc.scenarios.filter((s) => s.id !== activeScenario.id).slice(0, 3);
    return simulateRunway(doc, activeScenario, others);
  }, [doc, activeScenario]);

  const housingStep = doc.currency === 'JPY' ? 5000 : doc.currency === 'PLN' ? 10000 : 5000;
  const housingMin = -housingStep * 20;
  const housingMax = housingStep * 30;

  useEffect(() => {
    const win = window as unknown as Record<string, unknown>;
    win.__CF_SNAPSHOT__ = {
      redacted,
      watermark: envelope.watermark,
      getScenario: () => activeScenario,
      getSummary: () => sankeyLayout.summary,
      getRunway: () => runwaySim,
    };
  }, [redacted, envelope.watermark, activeScenario, sankeyLayout, runwaySim]);

  const patchScenario = (patch: Partial<Scenario>) => {
    setDoc((prev) => ({
      ...prev,
      scenarios: prev.scenarios.map((s) =>
        s.id === prev.activeScenarioId ? { ...s, ...patch } : s
      ),
    }));
  };

  const toggleEvent = (eventId: string) => {
    setDoc((prev) => ({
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
    }));
  };

  const resetAll = () => {
    setDoc(initialDoc);
  };

  return (
    <div class="cf-app" data-testid="snapshot-app">
      <header class="cf-header">
        <div class="cf-header__brand">
          <span class="cf-header__title">{doc.name}</span>
          <span class="cf-offline-pill">
            {redacted ? 'Percentages-Only Snapshot' : 'Interactive Offline Snapshot'}
          </span>
        </div>
        <div class="cf-header__actions">
          <div class="cf-seg-group" role="group" aria-label="Theme">
            {THEME_IDS.map((id) => (
              <button
                key={id}
                type="button"
                class={`cf-seg-btn${theme === id ? ' cf-seg-btn--active' : ''}`}
                onClick={() => setTheme(id)}
              >
                {id === 'midnight-slate' ? 'Slate' : id === 'paper-light' ? 'Light' : 'Contrast'}
              </button>
            ))}
          </div>
          <button type="button" class="cf-btn cf-btn--secondary cf-btn--sm" onClick={resetAll}>
            Reset
          </button>
        </div>
      </header>

      {envelope.watermark && (
        <div class="cf-sample-bar" data-testid="snapshot-watermark">
          <span>
            <strong>Cashflow Sandbox Free Preview Snapshot</strong> - Exported {envelope.exportedAt}.
            Upgrade to Pro to remove this banner and unlock Percentages-Only snapshots.
          </span>
        </div>
      )}

      <main class="cf-main">
        <KpiStrip
          summary={sankeyLayout.summary}
          currency={doc.currency}
          locale={doc.locale}
          emergencyTargetMonths={doc.emergencyTargetMonths}
          redacted={redacted}
        />

        {doc.scenarios.length > 1 && (
          <div class="cf-scenario-pills" role="tablist" aria-label="Scenarios">
            {doc.scenarios.map((scn) => (
              <button
                key={scn.id}
                type="button"
                role="tab"
                aria-selected={scn.id === doc.activeScenarioId}
                class={`cf-scenario-pill${scn.id === doc.activeScenarioId ? ' cf-scenario-pill--active' : ''}`}
                onClick={() => setDoc((prev) => ({ ...prev, activeScenarioId: scn.id }))}
              >
                {scn.name}
              </button>
            ))}
          </div>
        )}

        <div class="cf-workspace">
          <div class="cf-stage">
            <section class="cf-card">
              <div class="cf-card__header">
                <div>
                  <h2 class="cf-card__title">Monthly Cashflow</h2>
                  <p class="cf-card__sub">
                    {redacted ? 'Normalized shares of monthly net inflow' : activeScenario.name}
                  </p>
                </div>
              </div>
              <SankeyChart
                layout={sankeyLayout}
                currency={doc.currency}
                locale={doc.locale}
                redacted={redacted}
              />
            </section>

            <section class="cf-card">
              <div class="cf-card__header">
                <div>
                  <h2 class="cf-card__title">What-If Cash Runway</h2>
                  <p class="cf-card__sub">
                    {redacted
                      ? `${activeScenario.horizonMonths}-month balance in months of baseline burn`
                      : `${activeScenario.horizonMonths}-month liquid balance vs. current plan`}
                  </p>
                </div>
              </div>
              <RunwayChart
                simulation={runwaySim}
                events={activeScenario.events}
                currency={doc.currency}
                locale={doc.locale}
                redacted={redacted}
              />
            </section>
          </div>

          <aside class="cf-dock">
            <section class="cf-card" aria-label="Interactive snapshot sliders">
              <div class="cf-card__header">
                <div>
                  <h2 class="cf-card__title">Explore What-Ifs</h2>
                  <p class="cf-card__sub">100% offline. Changes stay in this tab only.</p>
                </div>
              </div>

              <div class="cf-slider-list">
                <div class="cf-slider-row">
                  <div class="cf-slider-row__head">
                    <label for="snap-income">Income Change</label>
                    <output for="snap-income" class="cf-slider-val cf-num" data-testid="snap-val-income">
                      {activeScenario.incomeDeltaPct > 0
                        ? `+${activeScenario.incomeDeltaPct}%`
                        : `${activeScenario.incomeDeltaPct}%`}
                    </output>
                  </div>
                  <input
                    id="snap-income"
                    data-testid="snap-slider-income"
                    type="range"
                    min={-50}
                    max={100}
                    step={1}
                    value={activeScenario.incomeDeltaPct}
                    style={sliderStyle(activeScenario.incomeDeltaPct, -50, 100)}
                    onInput={(e) =>
                      patchScenario({
                        incomeDeltaPct: Number((e.currentTarget as HTMLInputElement).value),
                      })
                    }
                  />
                </div>

                <div class="cf-slider-row">
                  <div class="cf-slider-row__head">
                    <label for="snap-spend">Spending Change</label>
                    <output for="snap-spend" class="cf-slider-val cf-num" data-testid="snap-val-spend">
                      {activeScenario.spendDeltaPct > 0
                        ? `+${activeScenario.spendDeltaPct}%`
                        : `${activeScenario.spendDeltaPct}%`}
                    </output>
                  </div>
                  <input
                    id="snap-spend"
                    data-testid="snap-slider-spend"
                    type="range"
                    min={-40}
                    max={60}
                    step={1}
                    value={activeScenario.spendDeltaPct}
                    style={sliderStyle(activeScenario.spendDeltaPct, -40, 60)}
                    onInput={(e) =>
                      patchScenario({
                        spendDeltaPct: Number((e.currentTarget as HTMLInputElement).value),
                      })
                    }
                  />
                </div>

                {!redacted && (
                  <div class="cf-slider-row">
                    <div class="cf-slider-row__head">
                      <label for="snap-housing">Housing / Rent Change</label>
                      <output for="snap-housing" class="cf-slider-val cf-num" data-testid="snap-val-housing">
                        {formatMoney(activeScenario.housingDeltaCents, doc.currency, doc.locale, { showSign: true })}/mo
                      </output>
                    </div>
                    <input
                      id="snap-housing"
                      data-testid="snap-slider-housing"
                      type="range"
                      min={housingMin}
                      max={housingMax}
                      step={housingStep}
                      value={activeScenario.housingDeltaCents}
                      style={sliderStyle(activeScenario.housingDeltaCents, housingMin, housingMax)}
                      onInput={(e) =>
                        patchScenario({
                          housingDeltaCents: Number((e.currentTarget as HTMLInputElement).value),
                        })
                      }
                    />
                    <span class="cf-slider-hint">Adjusts: {housingLabel}</span>
                  </div>
                )}

                <div class="cf-slider-row">
                  <div class="cf-slider-row__head">
                    <label for="snap-inflation">Annual Inflation</label>
                    <output for="snap-inflation" class="cf-slider-val cf-num">
                      {activeScenario.annualInflationPct}% / yr
                    </output>
                  </div>
                  <input
                    id="snap-inflation"
                    type="range"
                    min={0}
                    max={12}
                    step={1}
                    value={activeScenario.annualInflationPct}
                    style={sliderStyle(activeScenario.annualInflationPct, 0, 12)}
                    onInput={(e) =>
                      patchScenario({
                        annualInflationPct: Number((e.currentTarget as HTMLInputElement).value),
                      })
                    }
                  />
                </div>
              </div>

              {activeScenario.events.length > 0 && (
                <div class="cf-events-section">
                  <h3 class="cf-subheading" style={{ marginBottom: '8px' }}>
                    Life Events
                  </h3>
                  <ul class="cf-event-list">
                    {activeScenario.events.map((ev) => {
                      const when = ev.ongoing
                        ? `From ${formatProjectionMonth(ev.startMonth, { shortYear: true })}`
                        : ev.durationMonths > 1
                          ? `${formatProjectionMonth(ev.startMonth, { shortYear: true })} - ${formatProjectionMonth(ev.startMonth + ev.durationMonths - 1, { shortYear: true })}`
                          : formatProjectionMonth(ev.startMonth, { shortYear: true });
                      const parts: string[] = [];
                      if (!redacted) {
                        if (ev.oneTimeDeltaCents !== 0) {
                          parts.push(
                            formatMoney(ev.oneTimeDeltaCents, doc.currency, doc.locale, { showSign: true })
                          );
                        }
                        if (ev.monthlyIncomeDeltaCents !== 0) {
                          parts.push(
                            `Income ${formatMoney(ev.monthlyIncomeDeltaCents, doc.currency, doc.locale, { showSign: true })}/mo`
                          );
                        }
                        if (ev.monthlySpendDeltaCents !== 0) {
                          parts.push(
                            `Spend ${formatMoney(ev.monthlySpendDeltaCents, doc.currency, doc.locale, { showSign: true })}/mo`
                          );
                        }
                      }
                      return (
                        <li key={ev.id} class={`cf-event-chip${ev.enabled ? '' : ' cf-event-chip--muted'}`}>
                          <label class="cf-event-chip__toggle">
                            <input
                              type="checkbox"
                              checked={ev.enabled}
                              onChange={() => toggleEvent(ev.id)}
                            />
                            <span class="cf-event-chip__info">
                              <strong>{ev.label}</strong>
                              <small class="cf-num">
                                {when}
                                {parts.length > 0 ? ` · ${parts.join(', ')}` : ''}
                              </small>
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              <p class="cf-micro-note">
                Exported {envelope.exportedAt} · Self-contained offline file (zero network calls).
              </p>
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}

function bootSnapshot(): void {
  const root = document.getElementById('snapshot-root');
  const dataEl = document.getElementById('cf-snapshot-data');
  if (!root || !dataEl) return;

  try {
    const parsed = JSON.parse(dataEl.textContent || '{}') as SnapshotEnvelope;
    const doc =
      parsed.kind === 'redacted' && parsed.redactedDoc
        ? hydrateRedactedToVirtualDoc(parsed.redactedDoc)
        : validateAndFix(parsed.fullDoc);
    root.replaceChildren();
    render(<SnapshotViewerApp envelope={parsed} initialDoc={doc} />, root);
  } catch {
    root.replaceChildren();
    render(
      <main class="static-fallback">
        <h1>Unable to read snapshot payload</h1>
        <p>This HTML snapshot file appears to be incomplete or damaged.</p>
      </main>,
      root
    );
  }
}

bootSnapshot();
