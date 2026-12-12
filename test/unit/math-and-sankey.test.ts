import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cadenceToMonthlyCents,
  computeMonthlySummary,
  computeSankeyLayout,
} from '../../src/core/moneyMath';
import { createPresetDocument } from '../../src/core/schema';
import {
  detectInitialCurrency,
  formatMoney,
  parseMoneyInputToCents,
} from '../../src/core/currencies';

test('cadenceToMonthlyCents normalizes all cadences deterministically in integer cents', () => {
  assert.equal(cadenceToMonthlyCents(10000, 'monthly'), 10000);
  assert.equal(cadenceToMonthlyCents(120000, 'annual'), 10000);
  assert.equal(cadenceToMonthlyCents(30000, 'quarterly'), 10000);
  assert.equal(cadenceToMonthlyCents(10000, 'weekly'), Math.round((10000 * 52) / 12));
  assert.equal(cadenceToMonthlyCents(20000, 'biweekly'), Math.round((20000 * 26) / 12));
  assert.equal(cadenceToMonthlyCents(-500, 'monthly'), 0);
});

test('Sankey layout conserves inflow === outflow to the exact cent in surplus mode', () => {
  const doc = createPresetDocument('household', 'USD');
  const layout = computeSankeyLayout(doc);

  assert.equal(layout.isEmpty, false);
  assert.equal(layout.summary.deficitCents, 0);
  assert.equal(layout.leftSumCents, layout.totalFlowCents);
  assert.equal(layout.rightSumCents, layout.totalFlowCents);
  assert.equal(
    layout.summary.totalIncomeCents,
    layout.summary.totalAllocatedCents + layout.summary.unallocatedSurplusCents
  );

  // Every node & link must have finite numeric coordinates
  for (const n of layout.nodes) {
    assert.ok(Number.isFinite(n.x) && Number.isFinite(n.y) && Number.isFinite(n.height));
    assert.ok(n.height > 0);
  }
  for (const l of layout.links) {
    assert.ok(Number.isFinite(l.thickness) && l.thickness > 0);
    assert.ok(!l.pathD.includes('NaN'));
  }
});

test('Sankey layout creates a Cash Drawdown (Deficit) bridge and conserves exact cents in deficit mode', () => {
  const doc = createPresetDocument('household', 'USD');
  const layout = computeSankeyLayout(doc, {
    incomeDeltaPct: -50,
    spendDeltaPct: 10,
    housingDeltaCents: 50000,
  });

  assert.ok(layout.summary.deficitCents > 0);
  assert.equal(layout.summary.unallocatedSurplusCents, 0);
  assert.equal(layout.leftSumCents, layout.rightSumCents);
  assert.equal(layout.leftSumCents, layout.totalFlowCents);
  assert.ok(layout.nodes.some((n) => n.kind === 'deficit'));
});

test('Zero-income / blank document produces safe empty layout without NaN', () => {
  const doc = createPresetDocument('blank', 'USD');
  const layout = computeSankeyLayout(doc);
  assert.equal(layout.isEmpty, true);
  assert.equal(layout.totalFlowCents, 0);
  assert.equal(layout.nodes.length, 0);
  assert.equal(layout.links.length, 0);
  assert.equal(layout.summary.savingsRatePct, 0);
  assert.equal(layout.summary.emergencyRunwayMonths, 0);
});

test('Emergency runway divides starting cash by monthly expenses only (excluding savings)', () => {
  const doc = createPresetDocument('blank', 'USD');
  doc.startingCashCents = 1_200_000; // $12,000
  doc.incomes = [{ id: 'inc_1', label: 'Pay', monthlyCents: 500_000 }];
  doc.buckets = [
    { id: 'b1', label: 'Rent', group: 'essentials', cadence: 'monthly', amountCents: 200_000, liquid: false, renewalMonth: 1 },
    { id: 'b2', label: 'Index', group: 'savings', cadence: 'monthly', amountCents: 150_000, liquid: true, renewalMonth: 1 },
    { id: 'b3', label: '401k', group: 'savings', cadence: 'monthly', amountCents: 50_000, liquid: false, renewalMonth: 1 },
  ];

  const summary = computeMonthlySummary(doc);
  assert.equal(summary.totalExpensesCents, 200_000);
  assert.equal(summary.totalSavingsCents, 200_000);
  assert.equal(summary.liquidSavingsCents, 150_000);
  assert.equal(summary.lockedSavingsCents, 50_000);
  // $12,000 / $2,000 = 6.0 months (savings excluded from burn!)
  assert.equal(summary.emergencyRunwayMonths, 6);
  // Net liquid delta = 500k income - 200k expenses - 50k locked savings = +250k/mo
  assert.equal(summary.netLiquidMonthlyDeltaCents, 250_000);
});

test('Currency detection, formatting, and EU/US/JPY parsing work accurately', () => {
  assert.equal(detectInitialCurrency('pl-PL'), 'PLN');
  assert.equal(detectInitialCurrency('en-GB'), 'GBP');
  assert.equal(detectInitialCurrency('de-DE'), 'EUR');
  assert.equal(detectInitialCurrency('de-CH'), 'CHF');
  assert.equal(detectInitialCurrency('ja-JP'), 'JPY');
  assert.equal(detectInitialCurrency('en-US'), 'USD');

  assert.equal(parseMoneyInputToCents('$1,234.56', 'USD'), 123456);
  assert.equal(parseMoneyInputToCents('1.234,56 €', 'EUR'), 123456);
  assert.equal(parseMoneyInputToCents('(450.25)', 'USD'), -45025);
  assert.equal(parseMoneyInputToCents('¥150,000', 'JPY'), 150000);

  assert.ok(formatMoney(150000, 'JPY', 'ja-JP').includes('150,000'));
  assert.ok(formatMoney(-12500, 'USD', 'en-US').startsWith('-'));
});

test('Income cadences (biweekly & annual) normalize accurately through schema validation', async () => {
  const { validateAndFix } = await import('../../src/core/schema');
  const raw = {
    schemaVersion: 1,
    id: 'doc_cadence',
    name: 'Biweekly Earner',
    currency: 'USD',
    startingCashCents: 500_000,
    emergencyTargetMonths: 6,
    incomes: [
      { id: 'i1', label: 'Biweekly Pay', cadence: 'biweekly', amountCents: 250_000, monthlyCents: 0 },
      { id: 'i2', label: 'Annual Bonus', cadence: 'annual', amountCents: 1_200_000, monthlyCents: 0 },
    ],
    buckets: [],
    scenarios: [],
  };
  const fixed = validateAndFix(raw, 'USD');
  assert.equal(fixed.incomes[0]!.monthlyCents, Math.round((250_000 * 26) / 12));
  assert.equal(fixed.incomes[1]!.monthlyCents, 100_000);
});
