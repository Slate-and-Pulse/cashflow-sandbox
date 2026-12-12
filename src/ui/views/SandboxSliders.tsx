import { type JSX } from 'preact';
import {
  type CurrencyCode,
  CURRENCIES,
  formatMoney,
} from '../../core/currencies';
import { formatProjectionMonth } from '../../core/runwayEngine';
import {
  FREE_MAX_HORIZON_MONTHS,
  FREE_MAX_LIFE_EVENTS,
  type LifeEvent,
  PRO_MAX_HORIZON_MONTHS,
  type Scenario,
} from '../../core/schema';

export interface SandboxSlidersProps {
  scenario: Scenario;
  housingBucketLabel: string;
  currency: CurrencyCode;
  locale: string;
  isPro: boolean;
  onBeginBatch: () => void;
  onCommitBatch: () => void;
  onPatchScenario: (patch: Partial<Scenario>, discrete?: boolean) => void;
  onResetSliders: () => void;
  onAddEvent: () => void;
  onEditEvent: (event: LifeEvent) => void;
  onToggleEvent: (eventId: string) => void;
  onDeleteEvent: (eventId: string) => void;
  onOpenLimit: (reason: 'events' | 'horizon' | 'lump-sum') => void;
}

function sliderStyle(val: number, min: number, max: number): JSX.CSSProperties {
  return {
    '--attr-min': String(min),
    '--attr-max': String(max),
    '--control-value': String(val),
  } as JSX.CSSProperties;
}

export function SandboxSliders({
  scenario,
  housingBucketLabel,
  currency,
  locale,
  isPro,
  onBeginBatch,
  onCommitBatch,
  onPatchScenario,
  onResetSliders,
  onAddEvent,
  onEditEvent,
  onToggleEvent,
  onDeleteEvent,
  onOpenLimit,
}: SandboxSlidersProps) {
  const meta = CURRENCIES[currency];
  const housingStep = currency === 'JPY' ? 5000 : currency === 'PLN' ? 10000 : 5000;
  const housingMin = -housingStep * 20;
  const housingMax = housingStep * 30;
  const cashYieldPct = scenario.annualCashYieldPct ?? 0;

  const hasSlidersMoved =
    scenario.incomeDeltaPct !== 0 ||
    scenario.spendDeltaPct !== 0 ||
    scenario.housingDeltaCents !== 0 ||
    scenario.annualInflationPct !== 3 ||
    cashYieldPct !== 0;

  const eventCount = scenario.events.length;
  const atFreeEventCap = !isPro && eventCount >= FREE_MAX_LIFE_EVENTS;

  const handleHorizonChange = (nextMonths: number) => {
    if (!isPro && nextMonths > FREE_MAX_HORIZON_MONTHS) {
      onOpenLimit('horizon');
      return;
    }
    onPatchScenario({ horizonMonths: nextMonths });
  };

  return (
    <section class="cf-card cf-sliders-panel" aria-label="What-If scenario controls">
      <div class="cf-card__header">
        <div>
          <h2 class="cf-card__title">What-If Controls</h2>
          <p class="cf-card__sub">Slide any lever to see how your month and savings respond.</p>
        </div>
        {hasSlidersMoved && (
          <button
            type="button"
            class="cf-btn cf-btn--ghost cf-btn--sm"
            onClick={onResetSliders}
            data-testid="reset-sliders-btn"
          >
            Reset
          </button>
        )}
      </div>

      <div class="cf-slider-list">
        {/* Income % */}
        <div class="cf-slider-row">
          <div class="cf-slider-row__head">
            <label for="slider-income">Income Change</label>
            <output for="slider-income" class="cf-slider-val cf-num" data-testid="val-income-delta">
              {scenario.incomeDeltaPct > 0 ? `+${scenario.incomeDeltaPct}%` : `${scenario.incomeDeltaPct}%`}
            </output>
          </div>
          <input
            id="slider-income"
            data-testid="slider-income"
            type="range"
            min={-50}
            max={100}
            step={1}
            value={scenario.incomeDeltaPct}
            aria-valuetext={`${scenario.incomeDeltaPct}% income change`}
            style={sliderStyle(scenario.incomeDeltaPct, -50, 100)}
            onPointerDown={onBeginBatch}
            onPointerUp={onCommitBatch}
            onBlur={onCommitBatch}
            onInput={(e) =>
              onPatchScenario({ incomeDeltaPct: Number((e.currentTarget as HTMLInputElement).value) })
            }
          />
        </div>

        {/* Spending % */}
        <div class="cf-slider-row">
          <div class="cf-slider-row__head">
            <label for="slider-spend">Spending Change</label>
            <output for="slider-spend" class="cf-slider-val cf-num" data-testid="val-spend-delta">
              {scenario.spendDeltaPct > 0 ? `+${scenario.spendDeltaPct}%` : `${scenario.spendDeltaPct}%`}
            </output>
          </div>
          <input
            id="slider-spend"
            data-testid="slider-spend"
            type="range"
            min={-40}
            max={60}
            step={1}
            value={scenario.spendDeltaPct}
            aria-valuetext={`${scenario.spendDeltaPct}% spending change`}
            style={sliderStyle(scenario.spendDeltaPct, -40, 60)}
            onPointerDown={onBeginBatch}
            onPointerUp={onCommitBatch}
            onBlur={onCommitBatch}
            onInput={(e) =>
              onPatchScenario({ spendDeltaPct: Number((e.currentTarget as HTMLInputElement).value) })
            }
          />
        </div>

        {/* Housing Delta */}
        <div class="cf-slider-row">
          <div class="cf-slider-row__head">
            <label for="slider-housing">Housing / Rent Change</label>
            <output for="slider-housing" class="cf-slider-val cf-num" data-testid="val-housing-delta">
              {formatMoney(scenario.housingDeltaCents, currency, locale, { showSign: true })}/mo
            </output>
          </div>
          <input
            id="slider-housing"
            data-testid="slider-housing"
            type="range"
            min={housingMin}
            max={housingMax}
            step={housingStep}
            value={scenario.housingDeltaCents}
            aria-valuetext={`${formatMoney(scenario.housingDeltaCents, currency, locale, { showSign: true })} monthly housing change`}
            style={sliderStyle(scenario.housingDeltaCents, housingMin, housingMax)}
            onPointerDown={onBeginBatch}
            onPointerUp={onCommitBatch}
            onBlur={onCommitBatch}
            onInput={(e) =>
              onPatchScenario({
                housingDeltaCents: Number((e.currentTarget as HTMLInputElement).value),
              })
            }
          />
          <span class="cf-slider-hint" data-testid="housing-target-hint">
            Adjusts: {housingBucketLabel}
          </span>
        </div>

        {/* Horizon */}
        <div class="cf-slider-row">
          <div class="cf-slider-row__head">
            <label for="slider-horizon">Timeline Length</label>
            <output for="slider-horizon" class="cf-slider-val cf-num" data-testid="val-horizon">
              {(scenario.horizonMonths / 12).toFixed(1)} yr ({scenario.horizonMonths} mo)
            </output>
          </div>
          <input
            id="slider-horizon"
            data-testid="slider-horizon"
            type="range"
            min={12}
            max={isPro ? PRO_MAX_HORIZON_MONTHS : 60}
            step={6}
            value={scenario.horizonMonths}
            aria-valuetext={`${scenario.horizonMonths} months timeline`}
            style={sliderStyle(
              scenario.horizonMonths,
              12,
              isPro ? PRO_MAX_HORIZON_MONTHS : 60
            )}
            onPointerDown={onBeginBatch}
            onPointerUp={onCommitBatch}
            onBlur={onCommitBatch}
            onInput={(e) =>
              handleHorizonChange(Number((e.currentTarget as HTMLInputElement).value))
            }
          />
        </div>
      </div>

      {/* Collapsible Forecast Assumptions (Inflation, Cash Yield, Lump-Sum Bills) */}
      <details class="cf-assumptions">
        <summary class="cf-assumptions__summary">
          <span>Forecast Assumptions</span>
          <span class="cf-num cf-assumptions__meta">
            {scenario.annualInflationPct}% inflation
            {cashYieldPct > 0 ? ` · ${cashYieldPct}% yield` : ''}
          </span>
        </summary>

        <div class="cf-assumptions__body">
          <div class="cf-slider-row">
            <div class="cf-slider-row__head">
              <label for="slider-inflation">Annual Expense Inflation</label>
              <output for="slider-inflation" class="cf-slider-val cf-num" data-testid="val-inflation">
                {scenario.annualInflationPct}% / yr
              </output>
            </div>
            <input
              id="slider-inflation"
              data-testid="slider-inflation"
              type="range"
              min={0}
              max={12}
              step={1}
              value={scenario.annualInflationPct}
              aria-valuetext={`${scenario.annualInflationPct}% annual inflation`}
              style={sliderStyle(scenario.annualInflationPct, 0, 12)}
              onPointerDown={onBeginBatch}
              onPointerUp={onCommitBatch}
              onBlur={onCommitBatch}
              onInput={(e) =>
                onPatchScenario({
                  annualInflationPct: Number((e.currentTarget as HTMLInputElement).value),
                })
              }
            />
          </div>

          <div class="cf-slider-row">
            <div class="cf-slider-row__head">
              <label for="slider-yield">Cash Savings Yield (APY)</label>
              <output for="slider-yield" class="cf-slider-val cf-num" data-testid="val-yield">
                {cashYieldPct.toFixed(1)}% / yr
              </output>
            </div>
            <input
              id="slider-yield"
              data-testid="slider-yield"
              type="range"
              min={0}
              max={10}
              step={0.5}
              value={cashYieldPct}
              aria-valuetext={`${cashYieldPct}% annual cash yield`}
              style={sliderStyle(cashYieldPct, 0, 10)}
              onPointerDown={onBeginBatch}
              onPointerUp={onCommitBatch}
              onBlur={onCommitBatch}
              onInput={(e) =>
                onPatchScenario({
                  annualCashYieldPct: Number((e.currentTarget as HTMLInputElement).value),
                })
              }
            />
          </div>

          <label class="cf-toggle-row" data-testid="lump-sum-toggle">
            <input
              type="checkbox"
              checked={scenario.lumpSumBills}
              onChange={(e) => {
                const want = (e.currentTarget as HTMLInputElement).checked;
                if (!isPro && want) {
                  (e.currentTarget as HTMLInputElement).checked = false;
                  onOpenLimit('lump-sum');
                  return;
                }
                onPatchScenario({ lumpSumBills: want }, true);
              }}
            />
            <span>Simulate lump-sum yearly &amp; quarterly bills</span>
          </label>
        </div>
      </details>

      {/* Life Events Section */}
      <div class="cf-events-section">
        <div class="cf-events-section__head">
          <h3 class="cf-subheading">Life Events</h3>
          <button
            type="button"
            class="cf-btn cf-btn--secondary cf-btn--sm"
            data-testid="add-life-event-btn"
            onClick={() => {
              if (atFreeEventCap) {
                onOpenLimit('events');
              } else {
                onAddEvent();
              }
            }}
          >
            + Add Event
          </button>
        </div>

        {scenario.events.length === 0 ? (
          <p class="cf-muted-note">
            Test a career break, car purchase, parental leave, or paid-off loan on your timeline.
          </p>
        ) : (
          <ul class="cf-event-list">
            {scenario.events.map((evt) => {
              const parts: string[] = [];
              if (evt.oneTimeDeltaCents !== 0) {
                parts.push(
                  formatMoney(evt.oneTimeDeltaCents, currency, locale, { showSign: true })
                );
              }
              if (evt.monthlyIncomeDeltaCents !== 0) {
                parts.push(
                  `Income ${formatMoney(evt.monthlyIncomeDeltaCents, currency, locale, { showSign: true })}/mo`
                );
              }
              if (evt.monthlySpendDeltaCents !== 0) {
                parts.push(
                  `Spend ${formatMoney(evt.monthlySpendDeltaCents, currency, locale, { showSign: true })}/mo`
                );
              }
              const when = evt.ongoing
                ? `From ${formatProjectionMonth(evt.startMonth, { shortYear: true })}`
                : evt.durationMonths > 1
                  ? `${formatProjectionMonth(evt.startMonth, { shortYear: true })} - ${formatProjectionMonth(evt.startMonth + evt.durationMonths - 1, { shortYear: true })}`
                  : formatProjectionMonth(evt.startMonth, { shortYear: true });

              return (
                <li
                  key={evt.id}
                  class={`cf-event-chip${evt.enabled ? '' : ' cf-event-chip--muted'}`}
                  data-testid={`life-event-${evt.id}`}
                >
                  <label class="cf-event-chip__toggle">
                    <input
                      type="checkbox"
                      checked={evt.enabled}
                      aria-label={`Enable ${evt.label}`}
                      onChange={() => onToggleEvent(evt.id)}
                    />
                    <span class="cf-event-chip__info">
                      <strong>{evt.label}</strong>
                      <small class="cf-num">
                        {when}
                        {parts.length > 0 ? ` · ${parts.join(', ')}` : ''}
                      </small>
                    </span>
                  </label>
                  <div class="cf-event-chip__actions">
                    <button
                      type="button"
                      class="cf-icon-btn cf-icon-btn--sm"
                      aria-label={`Edit ${evt.label}`}
                      onClick={() => onEditEvent(evt)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      class="cf-icon-btn cf-icon-btn--sm cf-icon-btn--danger"
                      aria-label={`Delete ${evt.label}`}
                      onClick={() => onDeleteEvent(evt.id)}
                    >
                      ×
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <p class="cf-micro-note">
        Amounts in {meta.code} ({meta.symbol}). Stays strictly on this device.
      </p>
    </section>
  );
}
