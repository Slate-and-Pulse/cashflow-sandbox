import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createPresetDocument } from '../../src/core/schema';
import { computeMonthlySummary } from '../../src/core/moneyMath';
import {
  buildSingleFileHtmlSnapshot,
  escapeJsonForHtmlScript,
} from '../../src/export/htmlSnapshot';
import {
  hydrateRedactedToVirtualDoc,
  redactDocumentForSnapshot,
} from '../../src/export/redactPayload';
import {
  buildStandaloneRunwaySvg,
  buildStandaloneSankeySvg,
} from '../../src/export/chartExport';

const MOCK_SCRIPT = 'console.log("snapshot");';
const MOCK_CSS = 'body { margin: 0; }';

test('Single-File HTML Snapshot includes strict offline CSP, zero external URLs, and escapes XSS payloads', () => {
  const doc = createPresetDocument('household', 'USD');
  doc.name = 'Evil </script><img src=x onerror=alert(1)> Plan';
  doc.incomes[0]!.label = 'Salary & <svg onload=alert(2)>';
  doc.buckets[0]!.label = 'Rent </style><script>alert(3)</script>';

  const html = buildSingleFileHtmlSnapshot(doc, {
    theme: 'midnight-slate',
    redacted: false,
    watermark: false,
    snapshotScript: MOCK_SCRIPT,
    snapshotCss: MOCK_CSS,
  });

  // Strict offline CSP
  assert.ok(
    html.includes(
      `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline';"`
    )
  );
  // Zero external http(s) references
  assert.equal(/https?:\/\//i.test(html), false);
  // Zero em dashes
  assert.equal(html.includes('\u2014'), false);
  // Unescaped XSS payload must never appear raw in the document
  assert.equal(html.includes('<img src=x onerror=alert(1)>'), false);
  assert.equal(html.includes('<svg onload=alert(2)>'), false);
  assert.equal(html.includes('<script>alert(3)</script>'), false);

  // Unicode line separators escaped cleanly
  const esc = escapeJsonForHtmlScript('a<\u2028\u2029>&b');
  assert.ok(esc.includes('\\u003c'));
  assert.ok(esc.includes('\\u003e'));
  assert.ok(esc.includes('\\u0026'));
  assert.ok(esc.includes('\\u2028'));
  assert.ok(esc.includes('\\u2029'));
});

test('Percentages-Only redaction strips 100% of raw dollar amounts while preserving exact ratios & runway months', () => {
  const doc = createPresetDocument('blank', 'USD');
  doc.name = 'Secret Household';
  doc.startingCashCents = 4_192_300; // $41,923.00
  doc.emergencyTargetMonths = 6;
  doc.incomes = [{ id: 'inc_1', label: 'Primary Salary', monthlyCents: 734_100 }]; // $7,341.00
  doc.buckets = [
    { id: 'b1', label: 'Rent', group: 'essentials', cadence: 'monthly', amountCents: 218_700, liquid: false, renewalMonth: 1 },
    { id: 'b2', label: 'Living', group: 'living', cadence: 'monthly', amountCents: 147_900, liquid: false, renewalMonth: 1 },
    { id: 'b3', label: 'Savings', group: 'savings', cadence: 'monthly', amountCents: 251_200, liquid: true, renewalMonth: 1 },
  ];

  const origSummary = computeMonthlySummary(doc);
  const redacted = redactDocumentForSnapshot(doc);
  const rehydrated = hydrateRedactedToVirtualDoc(redacted);
  const redSummary = computeMonthlySummary(rehydrated);

  // Runway in months and savings rate must match closely (within 0.1 rounding)
  assert.ok(Math.abs(origSummary.emergencyRunwayMonths - redSummary.emergencyRunwayMonths) <= 0.15);
  assert.ok(Math.abs(origSummary.savingsRatePct - redSummary.savingsRatePct) <= 0.15);

  const html = buildSingleFileHtmlSnapshot(doc, {
    theme: 'paper-light',
    redacted: true,
    watermark: false,
    snapshotScript: MOCK_SCRIPT,
    snapshotCss: MOCK_CSS,
  });

  // NONE of the raw source dollar amounts or raw cent integers may exist anywhere in exported HTML
  const forbiddenTokens = [
    '41923',
    '4192300',
    '7341',
    '734100',
    '2187',
    '218700',
    '1479',
    '147900',
    '2512',
    '251200',
    'startingCashCents',
    'monthlyCents',
    'amountCents',
  ];
  for (const tok of forbiddenTokens) {
    assert.equal(
      html.includes(tok),
      false,
      `Forbidden raw financial token "${tok}" leaked into redacted HTML snapshot!`
    );
  }
});

test('Standalone Sankey & Runway SVG exports resolve CSS vars to literal colors and escape XML', () => {
  const doc = createPresetDocument('household', 'USD');
  doc.name = 'Smith & Co <2026>';

  const sankeySvg = buildStandaloneSankeySvg(doc, 'midnight-slate', { redacted: false });
  const sankeyRedactedSvg = buildStandaloneSankeySvg(doc, 'paper-light', { redacted: true });
  const runwaySvg = buildStandaloneRunwaySvg(doc, 'high-contrast', { redacted: false });

  for (const svg of [sankeySvg, sankeyRedactedSvg, runwaySvg]) {
    assert.ok(svg.startsWith('<?xml version="1.0"'));
    assert.ok(svg.includes('Smith &amp; Co &lt;2026&gt;'));
    assert.equal(svg.includes('var(--cf-'), false, 'Standalone SVG must resolve all CSS vars');
    assert.equal(svg.includes('\u2014'), false, 'Standalone SVG must contain zero em dashes');
  }

  // Redacted Sankey SVG must not expose raw salary ($5,600)
  assert.equal(sankeyRedactedSvg.includes('5,600'), false);
  assert.ok(sankeyRedactedSvg.includes('80.0%'));
});

test('Built dist/web/snapshot.js bundle stays under 95 KB and embeds cleanly into HTML snapshot', () => {
  const snapPath = path.join(process.cwd(), 'dist', 'web', 'snapshot.js');
  const cssPath = path.join(process.cwd(), 'dist', 'web', 'app.css');
  assert.ok(fs.existsSync(snapPath), 'dist/web/snapshot.js must exist');
  const script = fs.readFileSync(snapPath, 'utf8');
  const css = fs.readFileSync(cssPath, 'utf8');
  assert.ok(Buffer.byteLength(script, 'utf8') <= 95 * 1024);

  const doc = createPresetDocument('household', 'USD');
  const html = buildSingleFileHtmlSnapshot(doc, {
    theme: 'midnight-slate',
    redacted: false,
    watermark: false,
    snapshotScript: script,
    snapshotCss: css,
  });
  assert.ok(html.length > 10_000);
  assert.ok(html.includes('id="cf-snapshot-data"'));
});
