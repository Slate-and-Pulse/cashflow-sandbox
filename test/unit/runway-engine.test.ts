import test from 'node:test';
import assert from 'node:assert/strict';
import { createPresetDocument, type Scenario } from '../../src/core/schema';
import { simulateRunway, simulateScenarioSeries } from '../../src/core/runwayEngine';

test('Runway projection handles liquid vs locked savings and exact month-by-month arithmetic', () => {
  const doc = createPresetDocument('blank', 'USD');
  doc.startingCashCents = 1_000_000; // $10,000
  doc.emergencyTargetMonths = 4;
  doc.incomes = [{ id: 'inc_1', label: 'Salary', monthlyCents: 400_000 }]; // $4,000
  doc.buckets = [
    { id: 'b1', label: 'Rent', group: 'essentials', cadence: 'monthly', amountCents: 250_000, liquid: false, renewalMonth: 1 },
    { id: 'b2', label: 'Liquid Save', group: 'savings', cadence: 'monthly', amountCents: 100_000, liquid: true, renewalMonth: 1 },
    { id: 'b3', label: 'Locked Ret', group: 'savings', cadence: 'monthly', amountCents: 50_000, liquid: false, renewalMonth: 1 },
  ];

  const scn: Scenario = {
    id: 'scn_flat',
    name: 'Flat',
    horizonMonths: 12,
    incomeDeltaPct: 0,
    spendDeltaPct: 0,
    housingDeltaCents: 0,
    annualInflationPct: 0,
    lumpSumBills: false,
    events: [],
  };

  const sim = simulateRunway(doc, scn);
  assert.equal(sim.active.points.length, 13); // months 0..12
  // Monthly liquid delta = 400k - 250k - 50k = +100k/mo
  assert.equal(sim.active.points[1]!.balanceCents, 1_100_000);
  assert.equal(sim.active.endBalanceCents, 2_200_000);
  assert.equal(sim.active.emergencyBreachMonth, null);
  assert.equal(sim.active.zeroCashMonth, null);
});

test('Life Events trigger one-time lump sums, multi-month income drops, emergency breach & zero-cash detection', () => {
  const doc = createPresetDocument('blank', 'USD');
  doc.startingCashCents = 1_000_000; // $10,000
  doc.emergencyTargetMonths = 3; // $6,000 emergency target
  doc.incomes = [{ id: 'i1', label: 'Salary', monthlyCents: 300_000 }];
  doc.buckets = [
    { id: 'b1', label: 'Living', group: 'essentials', cadence: 'monthly', amountCents: 200_000, liquid: false, renewalMonth: 1 },
  ];

  const scn: Scenario = {
    id: 'scn_shock',
    name: 'Shock',
    horizonMonths: 12,
    incomeDeltaPct: 0,
    spendDeltaPct: 0,
    housingDeltaCents: 0,
    annualInflationPct: 0,
    lumpSumBills: false,
    events: [
      {
        id: 'evt_car',
        label: 'Big Repair',
        enabled: true,
        startMonth: 2,
        durationMonths: 1,
        monthlyIncomeDeltaCents: 0,
        monthlySpendDeltaCents: 0,
        oneTimeDeltaCents: -600_000, // -$6,000 in month 2
      },
      {
        id: 'evt_break',
        label: 'Unpaid Break',
        enabled: true,
        startMonth: 3,
        durationMonths: 4,
        monthlyIncomeDeltaCents: -300_000,
        monthlySpendDeltaCents: 0,
        oneTimeDeltaCents: 0,
      },
    ],
  };

  const series = simulateScenarioSeries(doc, scn);
  // Month 1: 10k + 1k = 11k
  assert.equal(series.points[1]!.balanceCents, 1_100_000);
  // Month 2: 11k + 1k - 6k = 6k (still >= 6k target)
  assert.equal(series.points[2]!.balanceCents, 600_000);
  // Month 3: 6k - 2k = 4k -> breaches 6k emergency target!
  assert.equal(series.points[3]!.balanceCents, 400_000);
  assert.equal(series.emergencyBreachMonth, 3);
  // Month 5: 4k - 2k - 2k = 0 -> zeroCashMonth = 5
  assert.equal(series.points[5]!.balanceCents, 0);
  assert.equal(series.zeroCashMonth, 5);
});

test('Annual inflation compounds monthly expenses smoothly over multi-year horizon', () => {
  const doc = createPresetDocument('household', 'USD');
  const noInf: Scenario = { ...doc.scenarios[0]!, events: [], annualInflationPct: 0, horizonMonths: 60 };
  const withInf: Scenario = { ...doc.scenarios[0]!, events: [], annualInflationPct: 6, horizonMonths: 60 };

  const s0 = simulateScenarioSeries(doc, noInf);
  const s6 = simulateScenarioSeries(doc, withInf);

  assert.ok(s6.points[13]!.expenseCents > s0.points[13]!.expenseCents);
  assert.ok(s6.endBalanceCents < s0.endBalanceCents);
});

test('Pro lump-sum annual/quarterly bill toggle reveals seasonal dips on renewalMonth', () => {
  const doc = createPresetDocument('blank', 'USD');
  doc.startingCashCents = 500_000;
  doc.incomes = [{ id: 'i1', label: 'Pay', monthlyCents: 200_000 }];
  doc.buckets = [
    { id: 'b1', label: 'Annual Tax', group: 'essentials', cadence: 'annual', amountCents: 240_000, liquid: false, renewalMonth: 4 },
  ];

  const smoothed: Scenario = {
    id: 's1',
    name: 'Smoothed',
    horizonMonths: 12,
    incomeDeltaPct: 0,
    spendDeltaPct: 0,
    housingDeltaCents: 0,
    annualInflationPct: 0,
    lumpSumBills: false,
    events: [],
  };
  const lumpy: Scenario = { ...smoothed, id: 's2', lumpSumBills: true };

  const resSmooth = simulateScenarioSeries(doc, smoothed);
  const resLumpy = simulateScenarioSeries(doc, lumpy);

  // Month 4 has $2,400 hit in lumpy mode vs $200/mo in smoothed mode
  assert.equal(resSmooth.points[4]!.expenseCents, 20_000);
  assert.equal(resLumpy.points[4]!.expenseCents, 240_000);
  assert.equal(resLumpy.points[3]!.expenseCents, 0);
  // Over a full 12-month cycle with 0% inflation, ending balance equals smoothed!
  assert.equal(resSmooth.endBalanceCents, resLumpy.endBalanceCents);
});
