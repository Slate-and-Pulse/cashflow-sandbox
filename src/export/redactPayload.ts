import { cadenceToMonthlyCents, computeMonthlySummary } from '../core/moneyMath';
import {
  type BucketGroup,
  type CashflowDocument,
  type LifeEvent,
  type Scenario,
} from '../core/schema';
import { type ThemeId } from '../core/themes';

export const BASIS_POINTS_UNIT = 10_000;

export interface RedactedIncome {
  id: string;
  label: string;
  monthlyBps: number;
}

export interface RedactedBucket {
  id: string;
  label: string;
  group: BucketGroup;
  monthlyBps: number;
  liquid: boolean;
}

export interface RedactedLifeEvent {
  id: string;
  label: string;
  enabled: boolean;
  startMonth: number;
  durationMonths: number;
  ongoing?: boolean;
  pauseLockedSavings?: boolean;
  monthlyIncomeDeltaBps: number;
  monthlySpendDeltaBps: number;
  oneTimeDeltaBps: number;
}

export interface RedactedScenario {
  id: string;
  name: string;
  horizonMonths: number;
  incomeDeltaPct: number;
  spendDeltaPct: number;
  housingDeltaBps: number;
  annualInflationPct: number;
  annualCashYieldPct?: number;
  events: RedactedLifeEvent[];
}

/**
 * Redacted payload contains ZERO raw monetary amounts (*Cents) and ZERO currency symbols.
 * Every flow is normalized into integer basis points of baseline monthly income (10000 = 100.00%).
 */
export interface RedactedSnapshotDocument {
  schemaVersion: 1;
  redacted: true;
  name: string;
  emergencyTargetMonths: number;
  startingCashBps: number;
  incomes: RedactedIncome[];
  buckets: RedactedBucket[];
  scenarios: RedactedScenario[];
  activeScenarioId: string;
}

export interface SnapshotEnvelope {
  kind: 'full' | 'redacted';
  exportedAt: string;
  theme: ThemeId;
  watermark: boolean;
  fullDoc?: CashflowDocument;
  redactedDoc?: RedactedSnapshotDocument;
}

export function redactDocumentForSnapshot(doc: CashflowDocument): RedactedSnapshotDocument {
  const baseSummary = computeMonthlySummary(doc);
  const baseFlow =
    baseSummary.totalIncomeCents > 0
      ? baseSummary.totalIncomeCents
      : Math.max(1, baseSummary.totalAllocatedCents);

  const toBps = (minor: number) => Math.round((minor / baseFlow) * BASIS_POINTS_UNIT);

  const incomes: RedactedIncome[] = doc.incomes.map((inc) => ({
    id: inc.id,
    label: inc.label,
    monthlyBps: toBps(inc.monthlyCents),
  }));

  const buckets: RedactedBucket[] = doc.buckets.map((b) => ({
    id: b.id,
    label: b.label,
    group: b.group,
    monthlyBps: toBps(cadenceToMonthlyCents(b.amountCents, b.cadence)),
    liquid: b.liquid,
  }));

  const scenarios: RedactedScenario[] = doc.scenarios.map((s) => ({
    id: s.id,
    name: s.name,
    horizonMonths: s.horizonMonths,
    incomeDeltaPct: s.incomeDeltaPct,
    spendDeltaPct: s.spendDeltaPct,
    housingDeltaBps: toBps(s.housingDeltaCents),
    annualInflationPct: s.annualInflationPct,
    ...(s.annualCashYieldPct ? { annualCashYieldPct: s.annualCashYieldPct } : {}),
    events: s.events.map((ev) => ({
      id: ev.id,
      label: ev.label,
      enabled: ev.enabled,
      startMonth: ev.startMonth,
      durationMonths: ev.durationMonths,
      ...(ev.ongoing ? { ongoing: true } : {}),
      ...(ev.pauseLockedSavings ? { pauseLockedSavings: true } : {}),
      monthlyIncomeDeltaBps: toBps(ev.monthlyIncomeDeltaCents),
      monthlySpendDeltaBps: toBps(ev.monthlySpendDeltaCents),
      oneTimeDeltaBps: toBps(ev.oneTimeDeltaCents),
    })),
  }));

  return {
    schemaVersion: 1,
    redacted: true,
    name: doc.name,
    emergencyTargetMonths: doc.emergencyTargetMonths,
    startingCashBps: toBps(doc.startingCashCents),
    incomes,
    buckets,
    scenarios,
    activeScenarioId: doc.activeScenarioId,
  };
}

/**
 * Rehydrate a RedactedSnapshotDocument into an in-memory basis-point CashflowDocument
 * so the exact same moneyMath, runwayEngine, SankeyChart, and RunwayChart modules run
 * live interactive sliders without ever holding real dollar numbers.
 */
export function hydrateRedactedToVirtualDoc(
  redacted: RedactedSnapshotDocument
): CashflowDocument {
  const scenarios: Scenario[] = redacted.scenarios.map((s) => ({
    id: s.id,
    name: s.name,
    horizonMonths: s.horizonMonths,
    incomeDeltaPct: s.incomeDeltaPct,
    spendDeltaPct: s.spendDeltaPct,
    housingDeltaCents: s.housingDeltaBps,
    annualInflationPct: s.annualInflationPct,
    ...(s.annualCashYieldPct ? { annualCashYieldPct: s.annualCashYieldPct } : {}),
    lumpSumBills: false,
    events: s.events.map(
      (ev): LifeEvent => ({
        id: ev.id,
        label: ev.label,
        enabled: ev.enabled,
        startMonth: ev.startMonth,
        durationMonths: ev.durationMonths,
        ...(ev.ongoing ? { ongoing: true } : {}),
        ...(ev.pauseLockedSavings ? { pauseLockedSavings: true } : {}),
        monthlyIncomeDeltaCents: ev.monthlyIncomeDeltaBps,
        monthlySpendDeltaCents: ev.monthlySpendDeltaBps,
        oneTimeDeltaCents: ev.oneTimeDeltaBps,
      })
    ),
  }));

  return {
    schemaVersion: 1,
    id: 'redacted_snapshot',
    name: redacted.name,
    updatedAt: Date.now(),
    currency: 'USD',
    locale: 'en-US',
    startingCashCents: redacted.startingCashBps,
    emergencyTargetMonths: redacted.emergencyTargetMonths,
    isSample: false,
    incomes: redacted.incomes.map((i) => ({
      id: i.id,
      label: i.label,
      monthlyCents: i.monthlyBps,
    })),
    buckets: redacted.buckets.map((b) => ({
      id: b.id,
      label: b.label,
      group: b.group,
      cadence: 'monthly',
      amountCents: b.monthlyBps,
      liquid: b.liquid,
      renewalMonth: 1,
    })),
    scenarios,
    activeScenarioId: redacted.activeScenarioId,
    csvRules: [],
  };
}
