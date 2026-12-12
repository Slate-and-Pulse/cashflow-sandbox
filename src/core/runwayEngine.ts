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
  interestEarnedCents: number;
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
  totalLockedSavingsCents: number;
  startedBelowEmergency: boolean;
  emergencyRecoveryMonth: number | null;
  emergencyDropMonth: number | null;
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

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/**
 * Format a relative month offset (0 = Now, 1 = next month) as a concise calendar label
 * like "Oct '27" (short) or "Oct 2027" (long).
 */
export function formatProjectionMonth(
  offsetMonths: number,
  options: { shortYear?: boolean; baseDate?: Date } = {}
): string {
  if (offsetMonths <= 0) return 'Now';
  const base = options.baseDate ?? new Date();
  const totalMonths = base.getFullYear() * 12 + base.getMonth() + Math.round(offsetMonths);
  const year = Math.floor(totalMonths / 12);
  const monthIdx = ((totalMonths % 12) + 12) % 12;
  const mon = SHORT_MONTHS[monthIdx] ?? 'Jan';
  return options.shortYear ? `${mon} '${String(year).slice(-2)}` : `${mon} ${year}`;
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
  const yieldPct =
    typeof scenario.annualCashYieldPct === 'number' && Number.isFinite(scenario.annualCashYieldPct)
      ? Math.max(0, Math.min(15, scenario.annualCashYieldPct))
      : 0;
  const monthlyYieldRate = yieldPct > 0 ? Math.pow(1 + yieldPct / 100, 1 / 12) - 1 : 0;

  const points: RunwayPoint[] = [
    {
      month: 0,
      balanceCents: doc.startingCashCents,
      incomeCents: 0,
      expenseCents: 0,
      lockedSavingsCents: 0,
      interestEarnedCents: 0,
      oneTimeDeltaCents: 0,
      netDeltaCents: 0,
      activeEventIds: [],
    },
  ];

  let balance = doc.startingCashCents;
  let minBalanceCents = balance;
  let minBalanceMonth = 0;
  let maxBalanceCents = balance;
  let totalLockedSavingsCents = 0;
  const startedBelowEmergency = emergencyTarget > 0 && balance < emergencyTarget;
  let hasReachedEmergency = !startedBelowEmergency;
  let emergencyRecoveryMonth: number | null = null;
  let emergencyDropMonth: number | null = null;
  let emergencyBreachMonth: number | null = null;
  let zeroCashMonth: number | null = null;

  const enabledEvents = scenario.events.filter((e) => e.enabled);

  for (let m = 1; m <= horizon; m++) {
    const inflationFactor =
      scenario.annualInflationPct > 0
        ? Math.pow(1 + scenario.annualInflationPct / 100, (m - 1) / 12)
        : 1;

    const baseMonthIncome = summary.totalIncomeCents;
    let monthIncome = baseMonthIncome;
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
    let pauseLockedForIncomeDrop = false;
    const activeEventIds: string[] = [];

    for (const evt of enabledEvents) {
      const start = Math.max(1, evt.startMonth);
      const end = evt.ongoing ? horizon : start + Math.max(1, evt.durationMonths) - 1;
      if (m === start && evt.oneTimeDeltaCents !== 0) {
        oneTimeDelta += evt.oneTimeDeltaCents;
        activeEventIds.push(evt.id);
      }
      if (m >= start && m <= end) {
        if (evt.monthlyIncomeDeltaCents !== 0 || evt.monthlySpendDeltaCents !== 0) {
          monthIncome += evt.monthlyIncomeDeltaCents;
          monthExpenses += evt.monthlySpendDeltaCents;
          if (evt.pauseLockedSavings && evt.monthlyIncomeDeltaCents < 0) {
            pauseLockedForIncomeDrop = true;
          }
          if (!activeEventIds.includes(evt.id)) activeEventIds.push(evt.id);
        }
      }
    }

    monthIncome = Math.max(0, Math.round(monthIncome));
    monthExpenses = Math.max(0, Math.round(monthExpenses));

    if (pauseLockedForIncomeDrop && monthLockedSavings > 0 && baseMonthIncome > 0) {
      const ratio = Math.max(0, Math.min(1, monthIncome / baseMonthIncome));
      monthLockedSavings = Math.round(monthLockedSavings * ratio);
    }

    const interestEarnedCents =
      monthlyYieldRate > 0 && balance > 0 ? Math.round(balance * monthlyYieldRate) : 0;

    const netDeltaCents =
      monthIncome - monthExpenses - monthLockedSavings + interestEarnedCents + oneTimeDelta;
    balance = balance + netDeltaCents;
    totalLockedSavingsCents += monthLockedSavings;

    points.push({
      month: m,
      balanceCents: balance,
      incomeCents: monthIncome,
      expenseCents: monthExpenses,
      lockedSavingsCents: monthLockedSavings,
      interestEarnedCents,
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
    if (emergencyTarget > 0) {
      if (balance >= emergencyTarget) {
        if (!hasReachedEmergency) {
          hasReachedEmergency = true;
          if (emergencyRecoveryMonth === null) emergencyRecoveryMonth = m;
        }
      } else {
        if (emergencyBreachMonth === null) {
          emergencyBreachMonth = m;
        }
        if (hasReachedEmergency && emergencyDropMonth === null) {
          emergencyDropMonth = m;
        }
      }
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
    totalLockedSavingsCents,
    startedBelowEmergency,
    emergencyRecoveryMonth,
    emergencyDropMonth,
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

  // Baseline matches the active scenario's inflation & cash yield assumptions so the gap
  // isolates actual What-If slider changes and Life Events rather than phantom inflation drag.
  const baselineScenario: Scenario = {
    id: '__baseline__',
    name: 'Current Plan',
    horizonMonths,
    incomeDeltaPct: 0,
    spendDeltaPct: 0,
    housingDeltaCents: 0,
    annualInflationPct: activeScenario.annualInflationPct,
    annualCashYieldPct: activeScenario.annualCashYieldPct ?? 0,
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
