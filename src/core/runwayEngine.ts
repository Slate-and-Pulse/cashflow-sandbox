import {
  type CashflowDocument,
  type Scenario,
} from './schema';
import {
  cadenceToMonthlyCents,
  computeMonthlySummary,
  findPrimaryHousingBucketIndex,
} from './moneyMath';

export interface RunwayPoint {
  month: number;
  balanceCents: number;
  incomeCents: number;
  expenseCents: number;
  lockedSavingsCents: number;
  oneTimeDeltaCents: number;
  netDeltaCents: number;
  activeEventIds: string[];
}

export interface RunwaySeries {
  scenarioId: string;
  name: string;
  points: RunwayPoint[];
  minBalanceCents: number;
  minBalanceMonth: number;
  maxBalanceCents: number;
  endBalanceCents: number;
  emergencyBreachMonth: number | null;
  zeroCashMonth: number | null;
}

export interface RunwaySimulation {
  horizonMonths: number;
  startingCashCents: number;
  emergencyTargetCents: number;
  emergencyRunwayMonths: number;
  baselineMonthlyExpensesCents: number;
  baseline: RunwaySeries;
  active: RunwaySeries;
  comparisons: RunwaySeries[];
}

function isLumpSumHitMonth(
  month: number,
  cadence: 'quarterly' | 'annual',
  renewalMonth: number
): boolean {
  const calMonth = ((month - 1) % 12) + 1;
  const ren = Math.max(1, Math.min(12, Math.round(renewalMonth)));
  if (cadence === 'annual') {
    return calMonth === ren;
  }
  return ((calMonth - ren + 12) % 3) === 0;
}

export function simulateScenarioSeries(
  doc: CashflowDocument,
  scenario: Scenario,
  horizonOverride?: number
): RunwaySeries {
  const horizon = Math.max(1, Math.round(horizonOverride ?? scenario.horizonMonths));
  const summary = computeMonthlySummary(doc, scenario);
  const emergencyTarget = computeMonthlySummary(doc).emergencyTargetCents;
  const housingIdx = findPrimaryHousingBucketIndex(doc.buckets);

  const points: RunwayPoint[] = [
    {
      month: 0,
      balanceCents: doc.startingCashCents,
      incomeCents: 0,
      expenseCents: 0,
      lockedSavingsCents: 0,
      oneTimeDeltaCents: 0,
      netDeltaCents: 0,
      activeEventIds: [],
    },
  ];

  let balance = doc.startingCashCents;
  let minBalanceCents = balance;
  let minBalanceMonth = 0;
  let maxBalanceCents = balance;
  let emergencyBreachMonth: number | null = null;
  let zeroCashMonth: number | null = null;

  const enabledEvents = scenario.events.filter((e) => e.enabled);

  for (let m = 1; m <= horizon; m++) {
    const inflationFactor =
      scenario.annualInflationPct > 0
        ? Math.pow(1 + scenario.annualInflationPct / 100, (m - 1) / 12)
        : 1;

    let monthIncome = summary.totalIncomeCents;
    let monthExpenses = 0;
    let monthLockedSavings = 0;

    if (!scenario.lumpSumBills) {
      monthExpenses = Math.round(summary.totalExpensesCents * inflationFactor);
      monthLockedSavings = summary.lockedSavingsCents;
    } else {
      // Calculate each bucket individually so quarterly/annual bills hit on renewalMonth
      for (let idx = 0; idx < doc.buckets.length; idx++) {
        const b = doc.buckets[idx]!;
        let rawAmount = 0;
        if (b.cadence === 'annual' || b.cadence === 'quarterly') {
          if (isLumpSumHitMonth(m, b.cadence, b.renewalMonth)) {
            rawAmount = b.amountCents;
          }
        } else {
          rawAmount = cadenceToMonthlyCents(b.amountCents, b.cadence);
        }

        if (b.group === 'savings') {
          if (!b.liquid) monthLockedSavings += rawAmount;
        } else {
          let adjusted = Math.round(rawAmount * (1 + scenario.spendDeltaPct / 100));
          if (idx === housingIdx && scenario.housingDeltaCents !== 0) {
            adjusted = Math.max(0, adjusted + scenario.housingDeltaCents);
          } else {
            adjusted = Math.max(0, adjusted);
          }
          monthExpenses += Math.round(adjusted * inflationFactor);
        }
      }
      if (housingIdx === -1 && scenario.housingDeltaCents > 0) {
        monthExpenses += Math.round(scenario.housingDeltaCents * inflationFactor);
      }
    }

    let oneTimeDelta = 0;
    const activeEventIds: string[] = [];

    for (const evt of enabledEvents) {
      const start = Math.max(1, evt.startMonth);
      const end = start + Math.max(1, evt.durationMonths) - 1;
      if (m === start && evt.oneTimeDeltaCents !== 0) {
        oneTimeDelta += evt.oneTimeDeltaCents;
        activeEventIds.push(evt.id);
      }
      if (m >= start && m <= end) {
        if (evt.monthlyIncomeDeltaCents !== 0 || evt.monthlySpendDeltaCents !== 0) {
          monthIncome += evt.monthlyIncomeDeltaCents;
          monthExpenses += evt.monthlySpendDeltaCents;
          if (!activeEventIds.includes(evt.id)) activeEventIds.push(evt.id);
        }
      }
    }

    monthIncome = Math.max(0, Math.round(monthIncome));
    monthExpenses = Math.max(0, Math.round(monthExpenses));

    const netDeltaCents =
      monthIncome - monthExpenses - monthLockedSavings + oneTimeDelta;
    balance = balance + netDeltaCents;

    points.push({
      month: m,
      balanceCents: balance,
      incomeCents: monthIncome,
      expenseCents: monthExpenses,
      lockedSavingsCents: monthLockedSavings,
      oneTimeDeltaCents: oneTimeDelta,
      netDeltaCents,
      activeEventIds,
    });

    if (balance < minBalanceCents) {
      minBalanceCents = balance;
      minBalanceMonth = m;
    }
    if (balance > maxBalanceCents) {
      maxBalanceCents = balance;
    }
    if (emergencyBreachMonth === null && emergencyTarget > 0 && balance < emergencyTarget) {
      emergencyBreachMonth = m;
    }
    if (zeroCashMonth === null && balance <= 0) {
      zeroCashMonth = m;
    }
  }

  return {
    scenarioId: scenario.id,
    name: scenario.name,
    points,
    minBalanceCents,
    minBalanceMonth,
    maxBalanceCents,
    endBalanceCents: balance,
    emergencyBreachMonth,
    zeroCashMonth,
  };
}

export function simulateRunway(
  doc: CashflowDocument,
  activeScenario: Scenario,
  extraCompareScenarios: readonly Scenario[] = []
): RunwaySimulation {
  const baseSummary = computeMonthlySummary(doc);
  const horizonMonths = activeScenario.horizonMonths;

  const baselineScenario: Scenario = {
    id: '__baseline__',
    name: 'Baseline (Current Plan)',
    horizonMonths,
    incomeDeltaPct: 0,
    spendDeltaPct: 0,
    housingDeltaCents: 0,
    annualInflationPct: 0,
    lumpSumBills: false,
    events: [],
  };

  const baseline = simulateScenarioSeries(doc, baselineScenario, horizonMonths);
  const active = simulateScenarioSeries(doc, activeScenario, horizonMonths);
  const comparisons = extraCompareScenarios
    .filter((s) => s.id !== activeScenario.id)
    .map((s) => simulateScenarioSeries(doc, s, horizonMonths));

  return {
    horizonMonths,
    startingCashCents: doc.startingCashCents,
    emergencyTargetCents: baseSummary.emergencyTargetCents,
    emergencyRunwayMonths: baseSummary.emergencyRunwayMonths,
    baselineMonthlyExpensesCents: baseSummary.totalExpensesCents,
    baseline,
    active,
    comparisons,
  };
}
