import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectDelimiter,
  guessColumnMapping,
  parseCsvRaw,
  summarizeCsvTransactions,
} from '../../src/core/csvParser';
import { DEFAULT_CSV_RULES } from '../../src/core/schema';

test('RFC-4180 CSV parser strips BOM, handles quoted commas, escaped quotes, multiline notes, and 2-month span', () => {
  const csv = [
    '\uFEFFDate,Description,Amount',
    '2026-01-01,"TRADER JOE\'S, ""Downtown""",-142.50',
    '2026-01-12,"ACME PAYROLL\nDirect Deposit",4500.00',
    '2026-02-26,"TRADER JOE\'S Market",-157.50',
  ].join('\r\n');

  assert.equal(detectDelimiter(csv), ',');
  const parsed = parseCsvRaw(csv);
  assert.deepEqual(parsed.headers, ['Date', 'Description', 'Amount']);
  assert.equal(parsed.rows.length, 3);
  assert.equal(parsed.rows[0]![1], 'TRADER JOE\'S, "Downtown"');

  const mapping = guessColumnMapping(parsed.headers);
  const summary = summarizeCsvTransactions(parsed.rows, mapping, DEFAULT_CSV_RULES, {
    currency: 'USD',
    signFlip: false,
  });

  // 57 elapsed days (~1.87 mo) rounds to 2 months
  assert.equal(summary.monthsDetected, 2);
  assert.equal(summary.estimatedMonthlyIncomeCents, 225_000);
  const groceries = summary.buckets.find((b) => b.label === 'Groceries & Dining');
  assert.ok(groceries);
  assert.equal(groceries.monthlyCents, 15_000);
});

test('30-day statement crossing a month boundary (Jan 15 to Feb 14) detects 1 month without cutting averages in half', () => {
  const csv = [
    'Date,Description,Amount',
    '2026-01-15,EMPLOYER PAYROLL,5000.00',
    '2026-01-18,RENT APARTMENT,-2000.00',
    '2026-02-14,TRADER JOES,-400.00',
  ].join('\n');

  const parsed = parseCsvRaw(csv);
  const mapping = guessColumnMapping(parsed.headers);
  const summary = summarizeCsvTransactions(parsed.rows, mapping, DEFAULT_CSV_RULES, {
    currency: 'USD',
    signFlip: false,
  });

  assert.equal(summary.monthsDetected, 1);
  assert.equal(summary.estimatedMonthlyIncomeCents, 500_000);
  const rent = summary.buckets.find((b) => b.label === 'Housing & Utilities');
  assert.equal(rent?.monthlyCents, 200_000);

  // Manual overrideMonths still lets user divide by 2 if desired
  const overridden = summarizeCsvTransactions(parsed.rows, mapping, DEFAULT_CSV_RULES, {
    currency: 'USD',
    signFlip: false,
    overrideMonths: 2,
  });
  assert.equal(overridden.effectiveMonths, 2);
  assert.equal(overridden.estimatedMonthlyIncomeCents, 250_000);
});

test('Bank preamble header lines are auto-skipped and transfer/CC autopay rows are ignored without double-counting', () => {
  const csv = [
    'Account Statement Export',
    'IBAN;PL1234567890',
    'Generated;2026-03-31',
    'Data;Opis;Debit;Credit',
    '05.03.2026;LIDL WARSZAWA;1.200,50;',
    '10.03.2026;Wynagrodzenie;;8.500,00',
    '12.03.2026;PRZELEW WLASNY OSZCZEDNOSCI;2.000,00;',
    '14.03.2026;CHASE CREDIT CARD PAYMENT;1.500,00;',
    '15.03.2026;RENT APARTMENT;3.200,00;',
  ].join('\n');

  assert.equal(detectDelimiter(csv), ';');
  const parsed = parseCsvRaw(csv);
  assert.equal(parsed.skippedPreambleRows, 3);
  assert.deepEqual(parsed.headers, ['Data', 'Opis', 'Debit', 'Credit']);

  const mapping = guessColumnMapping(parsed.headers);
  assert.equal(mapping.amountMode, 'split');

  const summary = summarizeCsvTransactions(parsed.rows, mapping, DEFAULT_CSV_RULES, {
    currency: 'PLN',
    signFlip: false,
  });

  assert.equal(summary.monthsDetected, 1);
  assert.equal(summary.ignoredCount, 2);
  assert.equal(summary.estimatedMonthlyIncomeCents, 850_000);
  const rent = summary.buckets.find((b) => b.label === 'Housing & Utilities');
  const food = summary.buckets.find((b) => b.label === 'Groceries & Dining');
  assert.equal(rent?.monthlyCents, 320_000);
  assert.equal(food?.monthlyCents, 120_050);

  // Per-row manual exclusion removes row 0 (LIDL) cleanly
  const withExcluded = summarizeCsvTransactions(parsed.rows, mapping, DEFAULT_CSV_RULES, {
    currency: 'PLN',
    signFlip: false,
    excludedRowIndices: new Set([0]),
  });
  assert.equal(withExcluded.buckets.some((b) => b.label === 'Groceries & Dining'), false);
});

test('Sign flip handles credit card statements where charges are positive and respects maxRows Free cap', () => {
  const lines = ['Date,Merchant,Amount'];
  for (let i = 1; i <= 70; i++) {
    lines.push(`2026-04-${String((i % 28) + 1).padStart(2, '0')},NETFLIX CHARGE,15.00`);
  }
  const parsed = parseCsvRaw(lines.join('\n'));
  const mapping = guessColumnMapping(parsed.headers);

  const capped = summarizeCsvTransactions(parsed.rows, mapping, DEFAULT_CSV_RULES, {
    currency: 'USD',
    signFlip: true,
    maxRows: 60,
  });

  assert.equal(capped.totalRows, 70);
  assert.equal(capped.processedRows, 60);
  assert.equal(capped.truncated, true);
  assert.equal(capped.buckets[0]!.monthlyCents, 60 * 1500);
});
