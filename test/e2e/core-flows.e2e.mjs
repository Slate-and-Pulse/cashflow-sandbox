import test from 'node:test';
import assert from 'node:assert/strict';
import {
  launchTestBrowser,
  startStaticServer,
  trackNetworkAndErrors,
} from './helpers.mjs';

test('Core flows: presets, bucket edits, live sliders, debounced Undo/Redo, reload persistence & delete guard', async () => {
  const { server, url, origin } = await startStaticServer();
  const browser = await launchTestBrowser();
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    const { externalRequests, pageErrors } = trackNetworkAndErrors(page, origin);

    await page.goto(`${url}/app/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="sankey-chart"]');

    // 1. Live slider drag updates Sankey income KPI immediately
    const initialIncome = await page.locator('[data-testid="kpi-income"] strong').textContent();
    const slider = page.locator('[data-testid="slider-income"]');
    await slider.dispatchEvent('pointerdown');
    await slider.fill('20');
    await slider.dispatchEvent('input');
    await slider.dispatchEvent('pointerup');

    const raisedIncome = await page.locator('[data-testid="kpi-income"] strong').textContent();
    assert.notEqual(raisedIncome, initialIncome);

    // Undo restores original income in 1 step
    assert.equal(await page.locator('[data-testid="undo-btn"]').isDisabled(), false);
    await page.click('[data-testid="undo-btn"]');
    assert.equal(
      await page.locator('[data-testid="kpi-income"] strong').textContent(),
      initialIncome
    );

    // Redo re-applies +20%
    await page.click('[data-testid="redo-btn"]');
    assert.equal(
      await page.locator('[data-testid="kpi-income"] strong').textContent(),
      raisedIncome
    );

    // 2. Typing decimals & clearing inside MoneyInput works smoothly without snapping, and activates Undo
    await page.click('[data-testid="toggle-numbers-btn"]');
    await page.waitForSelector('[data-testid="input-starting-cash"]');
    const cashInput = page.locator('[data-testid="input-starting-cash"]');
    await cashInput.click();
    await cashInput.fill('');
    assert.equal(await cashInput.inputValue(), '', 'Clearing MoneyInput must allow empty draft while typing');
    await cashInput.type('25000.50');
    assert.equal(await cashInput.inputValue(), '25000.50', 'Typing decimals must preserve the decimal point');
    await cashInput.blur();
    assert.equal(await page.evaluate(() => window.__CF__.getDoc().startingCashCents), 2500050);

    // Click-to-rename workspace in HeaderBar
    await page.click('[data-testid="close-numbers-btn"]');
    await page.click('[data-testid="workspace-name-pill"]');
    await page.fill('[data-testid="workspace-rename-input"]', 'Family 2027 Plan');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => window.__CF__.getDoc().name), 'Family 2027 Plan');

    // Re-open Numbers drawer and check Undo enabled
    await page.click('[data-testid="toggle-numbers-btn"]');
    const undoEnabledDuringDebounce = await page.evaluate(() => {
      const btn = document.querySelector('[data-testid="undo-btn"]');
      return Boolean(btn && !btn.hasAttribute('disabled'));
    });
    assert.equal(undoEnabledDuringDebounce, true);

    // Add a bucket & verify it persists across full reload
    const beforeBucketCount = await page.evaluate(() => window.__CF__.getDoc().buckets.length);
    await page.click('[data-testid="add-bucket-btn"]');
    const afterBucketCount = await page.evaluate(() => window.__CF__.getDoc().buckets.length);
    assert.equal(afterBucketCount, beforeBucketCount + 1);

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="sankey-chart"]');
    const reloadedBucketCount = await page.evaluate(() => window.__CF__.getDoc().buckets.length);
    assert.equal(reloadedBucketCount, afterBucketCount);

    // 3. Switch to Single preset (creates 2nd saved workspace), then delete with 2-step confirmation
    await page.click('[data-testid="open-settings-btn"]');
    await page.click('[data-testid="preset-single"]');
    await page.waitForTimeout(150);
    const singleDocId = await page.evaluate(() => window.__CF__.getDoc().id);
    assert.equal(singleDocId, 'doc_single');

    // Delete active workspace doc_single (requires 2-step confirmation)
    await page.click('[data-testid="open-settings-btn"]');
    await page.click('[data-testid="delete-workspace-doc_single"]');
    // First click only opens inline confirm - workspace must still exist!
    assert.equal(await page.evaluate(() => window.__CF__.getDoc().id), 'doc_single');
    await page.click('[data-testid="confirm-delete-workspace-doc_single"]');
    await page.waitForTimeout(150);

    // Reload and verify doc_single was NOT resurrected by autosave!
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="sankey-chart"]');
    const afterDeleteId = await page.evaluate(() => window.__CF__.getDoc().id);
    assert.notEqual(afterDeleteId, 'doc_single');

    // 4. Local CSV import flow updates buckets cleanly
    await page.click('[data-testid="open-csv-btn"]');
    await page.waitForSelector('[data-testid="csv-import-dialog"]');
    await page.click('[data-testid="csv-load-sample-btn"]');
    await page.waitForSelector('[data-testid="csv-summary-table"]');
    await page.click('[data-testid="csv-replace-btn"]');
    const afterCsvLabels = await page.evaluate(() =>
      window.__CF__.getDoc().buckets.map((b) => b.label)
    );
    assert.ok(afterCsvLabels.includes('Housing & Utilities'));
    assert.ok(afterCsvLabels.includes('Groceries & Dining'));

    assert.deepEqual(externalRequests, []);
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser.close();
    server.close();
  }
});
