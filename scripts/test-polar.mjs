/**
 * Tier-2 On-Demand Live Polar Smoke Test (per Slate & Pulse PLAYBOOK.md Section 2).
 *
 * Usage:
 *   # Link-only check (no license key required):
 *   npm run test:polar -- --check-link-only
 *
 *   # Full live key validation + offline reload persistence + rollback:
 *   CFS_TEST_KEY="CFS-..." npm run test:polar -- --url https://cashflowsandbox.com/app/
 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const checkLinkOnly = args.includes('--check-link-only');
const urlIdx = args.indexOf('--url');
const targetUrl = urlIdx !== -1 && args[urlIdx + 1] ? args[urlIdx + 1] : 'https://cashflowsandbox.com/app/';

const licenseSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'core', 'license.ts'), 'utf8');
const checkoutMatch = licenseSrc.match(/POLAR_CHECKOUT_URL\s*=\s*['"]([^'"]+)['"]/);
const checkoutUrl = checkoutMatch ? checkoutMatch[1] : '';

function maskKey(k) {
  if (!k || k.length <= 10) return '[REDACTED]';
  return `${k.slice(0, 6)}...${k.slice(-4)}`;
}

async function main() {
  console.log(`[test-polar] Checkout URL: ${checkoutUrl}`);
  if (!checkoutUrl) {
    throw new Error('Could not locate POLAR_CHECKOUT_URL in src/core/license.ts');
  }

  const res = await fetch(checkoutUrl, { method: 'GET', redirect: 'follow' });
  assert.ok(res.status >= 200 && res.status < 400, `Checkout URL returned HTTP ${res.status}`);
  console.log(`[test-polar] Checkout URL reachable (HTTP ${res.status})`);

  if (checkLinkOnly) {
    console.log('[test-polar] --check-link-only passed.');
    return;
  }

  const key = (process.env.CFS_TEST_KEY || '').trim();
  if (!key) {
    console.error('[test-polar] Missing CFS_TEST_KEY env var (or pass --check-link-only).');
    process.exit(1);
  }

  console.log(`[test-polar] Testing live activation on ${targetUrl} with key ${maskKey(key)}`);
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();

    await page.goto(targetUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="open-pro-btn"]');
    await page.click('[data-testid="open-pro-btn"]');
    await page.waitForSelector('[data-testid="pro-key-input"]');
    await page.fill('[data-testid="pro-key-input"]', key);
    await page.click('[data-testid="validate-license-btn"]');
    await page.waitForSelector('[data-testid="pro-active-banner"]', { timeout: 15000 });
    await page.keyboard.press('Escape');

    // Verify offline reload persistence with api.polar.sh blocked
    let polarCalls = 0;
    await page.route('https://api.polar.sh/**', async (route) => {
      polarCalls++;
      await route.abort();
    });
    await page.reload({ waitUntil: 'networkidle' });
    const isProAfterReload = await page.evaluate(() => Boolean(window.__CF__?.getLicense()?.isPro));
    assert.equal(isProAfterReload, true, 'Pro status must persist offline after reload');
    assert.equal(polarCalls, 0, 'Cached offline Pro reload must make 0 calls to api.polar.sh');

    // Verify clean rollback on Remove License
    await page.click('[data-testid="open-pro-btn"]');
    await page.click('[data-testid="deactivate-license-btn"]');
    const isProAfterRemove = await page.evaluate(() => Boolean(window.__CF__?.getLicense()?.isPro));
    assert.equal(isProAfterRemove, false, 'Remove License must revert to Free');

    console.log('[test-polar] Live Polar activation, offline reload persistence, and Free rollback PASSED.');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('[test-polar] FAILED:', err.message);
  process.exit(1);
});
