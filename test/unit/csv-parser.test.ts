import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectDelimiter,
  guessColumnMapping,
  parseCsvRaw,
  summarizeCsvTransactions,
} from '../../src/core/csvParser';
import { DEFAULT_CSV_RULES } from '../../src/core/schema';

test('RFC-4180 CSV parser strips BOM, handles quoted commas, escaped quotes, and multiline notes', () => {
  const csv = [
    '\uFEFFDate,Description,Amount',
    '2026-01-05,"TRADER JOE\'S, ""Downtown""",-142.50',
    '2026-01-12,"ACME PAYROLL\nDirect Deposit",4500.00',
    '2026-02-05,"TRADER JOE\'S Market",-157.50',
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

  assert.equal(summary.monthsDetected, 2);
  // $4,500 across 2 months -> $2,250/mo
  assert.equal(summary.estimatedMonthlyIncomeCents, 225_000);
  // $142.50 + $157.50 = $300 across 2 months -> $150/mo Groceries & Dining
  const groceries = summary.buckets.find((b) => b.label === 'Groceries & Dining');
  assert.ok(groceries);
  assert.equal(groceries.monthlyCents, 15_000);
});

test('EU semicolon CSV with split Debit/Credit columns and EU decimal commas parses cleanly', () => {
  const csv = [
    'Data;Opis;Debit;Credit',
    '05.03.2026;LIDL WARSZAWA;1.200,50;',
    '10.03.2026;Wynagrodzenie;;8.500,00',
    '15.03.2026;RENT APARTMENT;3.200,00;',
  ].join('\n');

  assert.equal(detectDelimiter(csv), ';');
  const parsed = parseCsvRaw(csv);
  const mapping = guessColumnMapping(parsed.headers);
  assert.equal(mapping.amountMode, 'split');

  const summary = summarizeCsvTransactions(parsed.rows, mapping, DEFAULT_CSV_RULES, {
    currency: 'PLN',
    signFlip: false,
  });

  assert.equal(summary.monthsDetected, 1);
  assert.equal(summary.estimatedMonthlyIncomeCents, 850_000);
  const rent = summary.buckets.find((b) => b.label === 'Housing & Utilities');
  const food = summary.buckets.find((b) => b.label === 'Groceries & Dining');
  assert.equal(rent?.monthlyCents, 320_000);
  assert.equal(food?.monthlyCents, 120_050);
});

test('Sign flip handles credit card statements where charges are positive and respects maxRows Free cap', () => {
  const lines = ['Date,Merchant,Amount'];
  for (let i = 1; i <= 30; i++) {
    lines.push(`2026-04-${String((i % 28) + 1).padStart(2, '0')},NETFLIX CHARGE,15.00`);
  }
  const parsed = parseCsvRaw(lines.join('\n'));
  const mapping = guessColumnMapping(parsed.headers);

  const capped = summarizeCsvTransactions(parsed.rows, mapping, DEFAULT_CSV_RULES, {
    currency: 'USD',
    signFlip: true,
    maxRows: 25,
  });

  assert.equal(capped.totalRows, 30);
  assert.equal(capped.processedRows, 25);
  assert.equal(capped.truncated, true);
  assert.equal(capped.buckets[0]!.monthlyCents, 25 * 1500);
});
