import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  launchTestBrowser,
  startStaticServer,
  trackNetworkAndErrors,
} from './helpers.mjs';

test('Free cap LimitDialog (no dead disabled buttons), Polar mock activation, AES-GCM vault & Redacted HTML Snapshot', async () => {
  const { server, url, origin } = await startStaticServer();
  const browser = await launchTestBrowser();
  try {
    const context = await browser.newContext({ acceptDownloads: true });
    const page = await context.newPage();
    const { pageErrors } = trackNetworkAndErrors(page, origin);

    await page.goto(`${url}/app/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="sankey-chart"]');

    // 1. Free cap on Compare Scenario (1/1) stays clickable and opens LimitDialog
    assert.equal(await page.locator('[data-testid="add-scenario-btn"]').isDisabled(), false);
    await page.click('[data-testid="add-scenario-btn"]');
    await page.waitForSelector('[data-testid="limit-dialog"]');
    await page.keyboard.press('Escape');

    // Starter has 1 Life Event so 1 Free slot is open: add 2nd event succeeds
    await page.click('[data-testid="add-life-event-btn"]');
    await page.waitForSelector('[data-testid="life-event-dialog"]');
    await page.click('[data-testid="save-life-event-btn"]');

    // Now at 2/2 cap -> button stays clickable and opens LimitDialog
    assert.equal(await page.locator('[data-testid="add-life-event-btn"]').isDisabled(), false);
    await page.click('[data-testid="add-life-event-btn"]');
    await page.waitForSelector('[data-testid="limit-dialog"]');
    await page.click('[data-testid="limit-unlock-pro-btn"]');
    await page.waitForSelector('[data-testid="pro-license-dialog"]');
    const checkoutHref = await page.locator('[data-testid="pro-checkout-link"]').getAttribute('href');
    assert.ok(
      checkoutHref && checkoutHref.startsWith('https://buy.polar.sh/polar_cl_'),
      `Expected live Polar checkout URL, got ${checkoutHref}`
    );

    // 2. Mock Polar /validate route and activate Pro key + verify offline reload persistence
    await page.route('https://api.polar.sh/v1/customer-portal/license-keys/validate', async (route) => {
      const body = JSON.parse(route.request().postData() || '{}');
      assert.equal(body.key, 'CFS-E2E-TEST-2026');
      assert.equal(body.organization_id, '9c59b4d6-f22f-4a84-ab7b-11d1d6a61d16');
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'granted', customer: { email: 'pro@slatepulse.dev' } }),
      });
    });

    await page.fill('[data-testid="pro-key-input"]', 'CFS-E2E-TEST-2026');
    await page.click('[data-testid="validate-license-btn"]');
    await page.waitForSelector('[data-testid="pro-active-banner"]');
    await page.keyboard.press('Escape');

    // Reload and verify cached Pro license persists offline
    await page.reload({ waitUntil: 'networkidle' });
    const isProAfterReload = await page.evaluate(() => window.__CF__.getLicense().isPro);
    assert.equal(isProAfterReload, true);

    // 3. Pro multi-scenario comparison now works
    await page.click('[data-testid="add-scenario-btn"]');
    const scnCount = await page.evaluate(() => window.__CF__.getDoc().scenarios.length);
    assert.equal(scnCount, 2);

    // 4. Set distinctive numbers so we can verify both Vault round-trip & Redacted HTML stripping
    await page.click('[data-testid="toggle-numbers-btn"]');
    await page.locator('[data-testid="input-starting-cash"]').fill('41923');
    const firstIncomeAmount = page.locator('[data-testid="income-amount-inc_primary"]');
    await firstIncomeAmount.fill('7341');
    await firstIncomeAmount.blur();
    await page.click('[data-testid="close-numbers-btn"]');
    await page.waitForTimeout(150);

    // 5. AES-256-GCM encrypted vault export, wrong-password error, and valid restore
    await page.click('[data-testid="open-vault-btn"]');
    await page.waitForSelector('[data-testid="vault-backup-dialog"]');
    await page.fill('[data-testid="vault-encrypt-pass-input"]', 'SlatePulse#2026!');
    const [vaultDl] = await Promise.all([
      page.waitForEvent('download'),
      page.click('[data-testid="export-encrypted-vault-btn"]'),
    ]);
    const vaultPath = path.join(os.tmpdir(), `cf-vault-${Date.now()}.cashflow.enc`);
    await vaultDl.saveAs(vaultPath);

    // Verify file on disk is ciphertext envelope (does NOT contain plaintext numbers)
    const vaultText = fs.readFileSync(vaultPath, 'utf8');
    assert.ok(vaultText.includes('"kdf": "PBKDF2-SHA256"'));
    assert.equal(vaultText.includes('4192300'), false);

    // Upload encrypted vault back, test wrong passphrase -> inline role="alert" error
    await page.setInputFiles('[data-testid="vault-restore-file-input"]', vaultPath);
    await page.waitForSelector('[data-testid="vault-decrypt-panel"]');
    await page.fill('[data-testid="vault-decrypt-pass-input"]', 'WrongPassphrase');
    await page.click('[data-testid="vault-decrypt-submit-btn"]');
    const alertText = await page.locator('[data-testid="vault-backup-dialog"] [role="alert"]').textContent();
    assert.ok(alertText?.includes('Incorrect passphrase'));

    // Now decrypt with the correct passphrase
    await page.fill('[data-testid="vault-decrypt-pass-input"]', 'SlatePulse#2026!');
    await page.click('[data-testid="vault-decrypt-submit-btn"]');
    await page.waitForSelector('[data-testid="vault-backup-dialog"]', { state: 'detached' });
    assert.equal(await page.evaluate(() => window.__CF__.getDoc().startingCashCents), 4192300);

    // 6. Export Redacted Percentages-Only Single-File Interactive HTML Snapshot
    await page.click('[data-testid="open-export-btn"]');
    await page.waitForSelector('[data-testid="export-dialog"]');
    await page.click('[data-testid="export-redacted-toggle"] input');
    const [redDl] = await Promise.all([
      page.waitForEvent('download'),
      page.click('[data-testid="export-html-snapshot-btn"]'),
    ]);
    const redHtmlPath = path.join(os.tmpdir(), `cf-redacted-${Date.now()}.html`);
    await redDl.saveAs(redHtmlPath);

    // CRITICAL PRIVACY PROOF: exact raw dollar amounts must NEVER appear anywhere in the raw HTML file
    const rawHtml = fs.readFileSync(redHtmlPath, 'utf8');
    assert.equal(rawHtml.includes('41923'), false, 'Starting cash leaked in redacted HTML!');
    assert.equal(rawHtml.includes('4192300'), false, 'Starting cash cents leaked in redacted HTML!');
    assert.equal(rawHtml.includes('7341'), false, 'Salary leaked in redacted HTML!');
    assert.equal(rawHtml.includes('734100'), false, 'Salary cents leaked in redacted HTML!');
    // And the embedded JSON payload itself must contain zero *Cents fields
    const payloadMatch = rawHtml.match(/<script id="cf-snapshot-data" type="application\/json">([\s\S]*?)<\/script>/);
    assert.ok(payloadMatch && payloadMatch[1]);
    assert.equal(payloadMatch[1].includes('startingCashCents'), false);
    assert.equal(payloadMatch[1].includes('monthlyCents'), false);
    assert.equal(payloadMatch[1].includes('amountCents'), false);

    // Open redacted HTML snapshot via file:// -> drag sliders -> verify 0 errors & 0 external requests
    const snapPage = await context.newPage();
    const snapTracker = trackNetworkAndErrors(snapPage, null);
    await snapPage.goto(`file://${redHtmlPath}`, { waitUntil: 'load' });
    await snapPage.waitForSelector('[data-testid="snapshot-app"]');
    assert.equal(await snapPage.evaluate(() => window.__CF_SNAPSHOT__.redacted), true);
    assert.equal(await snapPage.evaluate(() => window.__CF_SNAPSHOT__.watermark), false);

    await snapPage.locator('[data-testid="snap-slider-income"]').fill('25');
    await snapPage.locator('[data-testid="snap-slider-income"]').dispatchEvent('input');
    assert.equal((await snapPage.locator('[data-testid="snap-val-income"]').textContent())?.trim(), '+25%');

    assert.deepEqual(snapTracker.externalRequests, []);
    assert.deepEqual(snapTracker.pageErrors, []);
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser.close();
    server.close();
  }
});
