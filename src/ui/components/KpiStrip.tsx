import { type CurrencyCode, formatMoney } from '../../core/currencies';
import { type MonthlyCashflowSummary } from '../../core/moneyMath';

export interface KpiStripProps {
  summary: MonthlyCashflowSummary;
  currency: CurrencyCode;
  locale: string;
  emergencyTargetMonths: number;
  redacted?: boolean;
}

export function KpiStrip({
  summary,
  currency,
  locale,
  emergencyTargetMonths,
  redacted = false,
}: KpiStripProps) {
  const isDeficit = summary.deficitCents > 0;
  const surplusOrDeficitCents = isDeficit
    ? -summary.deficitCents
    : summary.unallocatedSurplusCents;

  const surplusSharePct =
    summary.totalIncomeCents > 0
      ? Math.round((surplusOrDeficitCents / summary.totalIncomeCents) * 1000) / 10
      : 0;

  const runwayDisplay = !Number.isFinite(summary.emergencyRunwayMonths)
    ? 'Infinite'
    : `${summary.emergencyRunwayMonths.toFixed(1)} mo`;

  const runwayTone =
    summary.emergencyRunwayMonths >= emergencyTargetMonths
      ? 'surplus'
      : summary.emergencyRunwayMonths >= Math.max(1, emergencyTargetMonths / 2)
        ? 'warn'
        : 'danger';

  return (
    <section class="cf-kpi-strip" aria-label="Monthly cashflow summary">
      <article class="cf-kpi-card" data-testid="kpi-income">
        <span class="cf-kpi-card__label">Monthly Net Inflow</span>
        <strong class="cf-kpi-card__value cf-num">
          {redacted ? '100%' : formatMoney(summary.totalIncomeCents, currency, locale)}
        </strong>
        <span class="cf-kpi-card__sub cf-num">
          {redacted
            ? 'Normalized baseline'
            : `${formatMoney(summary.totalIncomeCents * 12, currency, locale)} / yr`}
        </span>
      </article>

      <article
        class={`cf-kpi-card cf-kpi-card--${isDeficit ? 'danger' : 'surplus'}`}
        data-testid="kpi-surplus"
      >
        <span class="cf-kpi-card__label">
          {isDeficit ? 'Monthly Deficit' : 'Leftover Each Month'}
        </span>
        <strong class="cf-kpi-card__value cf-num">
          {redacted
            ? `${surplusSharePct > 0 ? '+' : ''}${surplusSharePct.toFixed(1)}%`
            : formatMoney(surplusOrDeficitCents, currency, locale, { showSign: true })}
        </strong>
        <span class="cf-kpi-card__sub cf-num">
          {isDeficit
            ? 'Drawing down cash buffer'
            : `${surplusSharePct.toFixed(1)}% of net inflow`}
        </span>
      </article>

      <article class="cf-kpi-card" data-testid="kpi-savings-rate">
        <span class="cf-kpi-card__label">Savings Rate</span>
        <strong class="cf-kpi-card__value cf-num">
          {summary.savingsRatePct.toFixed(1)}%
        </strong>
        <span class="cf-kpi-card__sub cf-num">
          {redacted
            ? 'Savings + surplus share'
            : `${formatMoney(summary.netRetainedMonthlyCents, currency, locale)} / mo retained`}
        </span>
      </article>

      <article
        class={`cf-kpi-card cf-kpi-card--${runwayTone}`}
        data-testid="kpi-runway"
      >
        <span class="cf-kpi-card__label">Emergency Runway</span>
        <strong class="cf-kpi-card__value cf-num">{runwayDisplay}</strong>
        <span class="cf-kpi-card__sub cf-num">
          Target: {emergencyTargetMonths} mo ({redacted ? 'expenses only' : `${formatMoney(summary.totalExpensesCents, currency, locale)}/mo burn`})
        </span>
      </article>
    </section>
  );
}
