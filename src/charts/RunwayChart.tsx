import { useId, useMemo, useState } from 'preact/hooks';
import {
  type CurrencyCode,
  formatCompactMoney,
  formatMoney,
} from '../core/currencies';
import { type LifeEvent } from '../core/schema';
import {
  formatProjectionMonth,
  type RunwaySimulation,
} from '../core/runwayEngine';

export interface RunwayChartProps {
  simulation: RunwaySimulation;
  events: readonly LifeEvent[];
  currency: CurrencyCode;
  locale: string;
  redacted?: boolean;
  width?: number;
  height?: number;
}

const COMPARE_COLORS = ['#38bdf8', '#c084fc', '#2dd4bf'];

export function RunwayChart({
  simulation,
  events,
  currency,
  locale,
  redacted = false,
  width = 760,
  height = 300,
}: RunwayChartProps) {
  const gradId = useId();
  const [hoverMonth, setHoverMonth] = useState<number | null>(null);

  const padLeft = 70;
  const padRight = 24;
  const padTop = 26;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const burnDivisor = Math.max(1, simulation.baselineMonthlyExpensesCents);
  const toUnit = (cents: number): number => (redacted ? cents / burnDivisor : cents);

  const bounds = useMemo(() => {
    let minVal = 0;
    let maxVal = Math.max(
      toUnit(simulation.emergencyTargetCents) * 1.15,
      toUnit(simulation.startingCashCents) * 1.15,
      redacted ? 6 : 100_000
    );

    const scan = (pts: readonly { balanceCents: number }[]) => {
      for (const p of pts) {
        const v = toUnit(p.balanceCents);
        if (v < minVal) minVal = v;
        if (v > maxVal) maxVal = v;
      }
    };

    scan(simulation.baseline.points);
    scan(simulation.active.points);
    for (const c of simulation.comparisons) scan(c.points);

    const span = Math.max(redacted ? 2 : 10_000, maxVal - minVal);
    return {
      min: minVal < 0 ? minVal - span * 0.08 : 0,
      max: maxVal + span * 0.1,
    };
  }, [simulation, redacted, burnDivisor]);

  const horizon = Math.max(1, simulation.horizonMonths);
  const xForMonth = (m: number) => padLeft + (m / horizon) * plotW;
  const yForValue = (val: number) => {
    const ratio = (val - bounds.min) / Math.max(1e-6, bounds.max - bounds.min);
    return padTop + plotH - ratio * plotH;
  };

  const makeLinePath = (pts: readonly { month: number; balanceCents: number }[]) =>
    pts
      .map(
        (p, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${xForMonth(p.month).toFixed(1)} ${yForValue(toUnit(p.balanceCents)).toFixed(1)}`
      )
      .join(' ');

  const activeLine = makeLinePath(simulation.active.points);
  const baselineLine = makeLinePath(simulation.baseline.points);
  const zeroY = yForValue(0);
  const areaBottomY = Math.min(padTop + plotH, Math.max(padTop, zeroY));
  const activeArea = `${activeLine} L ${xForMonth(horizon).toFixed(1)} ${areaBottomY.toFixed(1)} L ${xForMonth(0).toFixed(1)} ${areaBottomY.toFixed(1)} Z`;

  const emergencyVal = toUnit(simulation.emergencyTargetCents);
  const emergencyY = yForValue(emergencyVal);
  const showEmergencyLine =
    simulation.emergencyTargetCents > 0 &&
    emergencyY >= padTop &&
    emergencyY <= padTop + plotH;

  // Y-axis ticks (5 clean steps)
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const val = bounds.min + (bounds.max - bounds.min) * t;
    return {
      val,
      y: yForValue(val),
      label: redacted
        ? `${val.toFixed(1)} mo`
        : formatCompactMoney(Math.round(val), currency, locale),
    };
  });

  // X-axis ticks (calendar month labels for instant human grounding)
  const stepMo = horizon <= 24 ? 6 : horizon <= 48 ? 12 : horizon <= 72 ? 12 : 24;
  const xTicks: number[] = [];
  for (let m = 0; m <= horizon; m += stepMo) xTicks.push(m);
  if (xTicks[xTicks.length - 1] !== horizon) xTicks.push(horizon);

  const enabledEvents = events.filter(
    (e) => e.enabled && e.startMonth >= 1 && e.startMonth <= horizon
  );

  const updateFromClientX = (svg: SVGSVGElement, clientX: number) => {
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((clientX - rect.left) / rect.width) * width;
    const rawM = Math.round(((relX - padLeft) / plotW) * horizon);
    const clamped = Math.max(0, Math.min(horizon, rawM));
    setHoverMonth(clamped);
  };

  const handlePointerMove = (e: PointerEvent) => {
    // On touch devices, inspect on tap/pointerdown rather than fighting vertical page scroll
    if (e.pointerType === 'touch') return;
    updateFromClientX(e.currentTarget as SVGSVGElement, e.clientX);
  };

  const handlePointerDown = (e: PointerEvent) => {
    updateFromClientX(e.currentTarget as SVGSVGElement, e.clientX);
  };

  const activePt =
    hoverMonth !== null
      ? simulation.active.points[hoverMonth] ?? null
      : simulation.active.points[simulation.active.points.length - 1] ?? null;
  const basePt =
    hoverMonth !== null
      ? simulation.baseline.points[hoverMonth] ?? null
      : simulation.baseline.points[simulation.baseline.points.length - 1] ?? null;

  const formatBalance = (cents: number): string => {
    if (redacted) return `${(cents / burnDivisor).toFixed(1)} mo burn`;
    return formatMoney(cents, currency, locale, { showDecimals: false });
  };

  const ariaLabel = redacted
    ? `Multi-year cash runway chart over ${horizon} months in months-of-burn mode.`
    : `Multi-year cash runway chart over ${horizon} months. Starting cash ${formatBalance(simulation.startingCashCents)}, projected ending cash ${formatBalance(simulation.active.endBalanceCents)}.`;

  const safetyBadge = (() => {
    if (simulation.active.zeroCashMonth !== null) {
      const m = simulation.active.zeroCashMonth;
      return {
        tone: 'danger',
        text: `Cash hits 0 in ${formatProjectionMonth(m, { shortYear: true })} (M${m})`,
      };
    }
    if (simulation.active.emergencyDropMonth !== null) {
      const m = simulation.active.emergencyDropMonth;
      return {
        tone: 'warn',
        text: `Dips below target in ${formatProjectionMonth(m, { shortYear: true })} (M${m})`,
      };
    }
    if (simulation.active.startedBelowEmergency) {
      if (simulation.active.emergencyRecoveryMonth !== null) {
        const m = simulation.active.emergencyRecoveryMonth;
        return {
          tone: 'surplus',
          text: `Reaches safety target in ${formatProjectionMonth(m, { shortYear: true })} (M${m})`,
        };
      }
      return {
        tone: 'warn',
        text: 'Below safety target through timeline',
      };
    }
    return {
      tone: 'surplus',
      text: 'Stays above safety target',
    };
  })();

  return (
    <div class="cf-runway-wrap" data-testid="runway-chart">
      <div class="cf-runway-legend">
        <span class="cf-legend-item">
          <span class="cf-legend-swatch cf-legend-swatch--scenario" />
          {simulation.active.name}
        </span>
        <span class="cf-legend-item">
          <span class="cf-legend-swatch cf-legend-swatch--baseline" />
          Current Plan
        </span>
        {simulation.comparisons.map((c, idx) => (
          <span key={c.scenarioId} class="cf-legend-item">
            <span
              class="cf-legend-swatch"
              style={{ background: COMPARE_COLORS[idx % COMPARE_COLORS.length] }}
            />
            {c.name}
          </span>
        ))}
        {simulation.emergencyTargetCents > 0 && (
          <span class="cf-legend-item">
            <span class="cf-legend-swatch cf-legend-swatch--emergency" />
            Safety Target
          </span>
        )}
      </div>

      <svg
        class="cf-runway-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={ariaLabel}
        preserveAspectRatio="xMidYMid meet"
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerDown}
        onPointerLeave={() => setHoverMonth(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--cf-chart-scenario)" stop-opacity="0.32" />
            <stop offset="100%" stop-color="var(--cf-chart-scenario)" stop-opacity="0.02" />
          </linearGradient>
        </defs>

        {/* Horizontal grid lines & Y ticks */}
        {yTicks.map((t, i) => (
          <g key={i}>
            <line
              x1={padLeft}
              y1={t.y}
              x2={width - padRight}
              y2={t.y}
              stroke="var(--cf-chart-grid)"
              stroke-width="1"
            />
            <text
              x={padLeft - 8}
              y={t.y + 4}
              text-anchor="end"
              class="cf-svg-axis cf-num"
            >
              {t.label}
            </text>
          </g>
        ))}

        {/* Zero cash baseline if negative territory exists */}
        {bounds.min < 0 && (
          <line
            x1={padLeft}
            y1={zeroY}
            x2={width - padRight}
            y2={zeroY}
            stroke="var(--cf-danger)"
            stroke-width="1.5"
            stroke-dasharray="4 4"
          />
        )}

        {/* Emergency fund threshold line */}
        {showEmergencyLine && (
          <g>
            <line
              x1={padLeft}
              y1={emergencyY}
              x2={width - padRight}
              y2={emergencyY}
              stroke="var(--cf-chart-emergency)"
              stroke-width="1.5"
              stroke-dasharray="6 4"
            />
            <text
              x={width - padRight - 4}
              y={Math.max(padTop + 12, emergencyY - 5)}
              text-anchor="end"
              class="cf-svg-emergency-label"
            >
              Safety Target
            </text>
          </g>
        )}

        {/* X axis ticks with calendar month/year */}
        {xTicks.map((m) => (
          <text
            key={m}
            x={xForMonth(m)}
            y={height - 12}
            text-anchor="middle"
            class="cf-svg-axis cf-num"
          >
            {formatProjectionMonth(m, { shortYear: true })}
          </text>
        ))}

        {/* Extra comparison curves (Pro) */}
        {simulation.comparisons.map((comp, idx) => (
          <path
            key={comp.scenarioId}
            d={makeLinePath(comp.points)}
            fill="none"
            stroke={COMPARE_COLORS[idx % COMPARE_COLORS.length]}
            stroke-width="2"
            stroke-opacity="0.85"
          />
        ))}

        {/* Baseline curve */}
        <path
          d={baselineLine}
          fill="none"
          stroke="var(--cf-chart-baseline)"
          stroke-width="2"
          stroke-dasharray="5 5"
        />

        {/* Active scenario area + line */}
        <path d={activeArea} fill={`url(#${gradId})`} />
        <path
          d={activeLine}
          fill="none"
          stroke="var(--cf-chart-scenario)"
          stroke-width="2.75"
          stroke-linecap="round"
          stroke-linejoin="round"
        />

        {/* Life Event pins */}
        {enabledEvents.map((evt, idx) => {
          const pt = simulation.active.points[evt.startMonth];
          if (!pt) return null;
          const cx = xForMonth(evt.startMonth);
          const cy = yForValue(toUnit(pt.balanceCents));
          const labelY = Math.max(padTop + 11, cy - 12 - (idx % 2) * 14);
          return (
            <g key={evt.id}>
              <line
                x1={cx}
                y1={padTop}
                x2={cx}
                y2={padTop + plotH}
                stroke="var(--cf-accent)"
                stroke-opacity="0.28"
                stroke-dasharray="2 3"
              />
              <circle
                cx={cx}
                cy={cy}
                r="5"
                fill="var(--cf-accent)"
                stroke="var(--cf-surface)"
                stroke-width="2"
              />
              <text
                x={Math.min(width - padRight - 4, Math.max(padLeft + 4, cx))}
                y={labelY}
                text-anchor={cx > width - 120 ? 'end' : cx < padLeft + 60 ? 'start' : 'middle'}
                class="cf-svg-pin-label"
              >
                {evt.label.slice(0, 18)}
              </text>
            </g>
          );
        })}

        {/* Hover / Tap scrub crosshair */}
        {hoverMonth !== null && activePt && (
          <g pointer-events="none">
            <line
              x1={xForMonth(hoverMonth)}
              y1={padTop}
              x2={xForMonth(hoverMonth)}
              y2={padTop + plotH}
              stroke="var(--cf-ink-faint)"
              stroke-width="1"
            />
            <circle
              cx={xForMonth(hoverMonth)}
              cy={yForValue(toUnit(activePt.balanceCents))}
              r="5.5"
              fill="var(--cf-chart-scenario)"
              stroke="var(--cf-ink)"
              stroke-width="2"
            />
          </g>
        )}
      </svg>

      {/* Milestone & Scrub Readout */}
      <div class="cf-chart-readout cf-runway-readout" aria-live="polite">
        {activePt && basePt && (
          <div class="cf-runway-readout__main">
            <strong>
              {hoverMonth !== null
                ? `${formatProjectionMonth(activePt.month)} (M${activePt.month}):`
                : `${formatProjectionMonth(activePt.month)} (End):`}
            </strong>
            <span class="cf-num cf-text-accent">{formatBalance(activePt.balanceCents)}</span>
            <span class="cf-chart-readout__sep">vs Current Plan</span>
            <span class="cf-num">{formatBalance(basePt.balanceCents)}</span>
          </div>
        )}
        <div class="cf-runway-readout__badges">
          <span class="cf-pill cf-num">
            Low: {formatBalance(simulation.active.minBalanceCents)} ({formatProjectionMonth(simulation.active.minBalanceMonth, { shortYear: true })})
          </span>
          {!redacted && simulation.active.totalLockedSavingsCents > 0 && (
            <span class="cf-pill cf-num">
              +{formatBalance(simulation.active.totalLockedSavingsCents)} locked savings
            </span>
          )}
          <span class={`cf-pill cf-pill--${safetyBadge.tone} cf-num`}>
            {safetyBadge.text}
          </span>
        </div>
      </div>
    </div>
  );
}
