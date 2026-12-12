import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import {
  launchTestBrowser,
  startStaticServer,
  trackNetworkAndErrors,
} from './helpers.mjs';

test('Zero outbound network requests across normal financial workflows and file:// HTML snapshot', async () => {
  const { server, url, origin } = await startStaticServer();
  const browser = await launchTestBrowser();
  try {
    const context = await browser.newContext({ acceptDownloads: true });
    const page = await context.newPage();
    const { externalRequests, pageErrors } = trackNetworkAndErrors(page, origin);

    // Verify static landing page at `/` navigates cleanly to `/app/` with 0 external calls
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="landing-open-cta"]');
    await page.click('[data-testid="landing-open-cta"]');
    await page.waitForSelector('[data-testid="sankey-chart"]');

    // Drag slider
    await page.locator('[data-testid="slider-income"]').fill('15');
    await page.locator('[data-testid="slider-income"]').dispatchEvent('input');

    // Edit numbers
    await page.click('[data-testid="toggle-numbers-btn"]');
    await page.locator('[data-testid="input-starting-cash"]').fill('22000');

    // Import sample CSV locally
    await page.click('[data-testid="numbers-import-csv-btn"]');
    await page.waitForSelector('[data-testid="csv-import-dialog"]');
    await page.click('[data-testid="csv-load-sample-btn"]');
    await page.waitForSelector('[data-testid="csv-summary-table"]');
    await page.click('[data-testid="csv-merge-btn"]');

    // Export Free HTML Snapshot & verify 0 external requests when opened via file://
    await page.click('[data-testid="open-export-btn"]');
    await page.waitForSelector('[data-testid="export-html-snapshot-btn"]');
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      page.click('[data-testid="export-html-snapshot-btn"]'),
    ]);
    const snapPath = path.join(os.tmpdir(), `cf-zero-net-${Date.now()}.html`);
    await dl.saveAs(snapPath);

    const snapPage = await context.newPage();
    const snapTracker = trackNetworkAndErrors(snapPage, null);
    await snapPage.goto(`file://${snapPath}`, { waitUntil: 'load' });
    await snapPage.waitForSelector('[data-testid="snapshot-app"]');
    await snapPage.locator('[data-testid="snap-slider-spend"]').fill('-15');
    await snapPage.locator('[data-testid="snap-slider-spend"]').dispatchEvent('input');

    assert.deepEqual(externalRequests, []);
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(snapTracker.externalRequests, []);
    assert.deepEqual(snapTracker.pageErrors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('Real Service Worker offline reload via /?sw=1 works when browser goes offline', async () => {
  const { server, url, origin } = await startStaticServer();
  const browser = await launchTestBrowser();
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    const { externalRequests, pageErrors } = trackNetworkAndErrors(page, origin);

    await page.goto(`${url}/app/?sw=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="sankey-chart"]');

    // Wait for SW registration & activation
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      if (!reg.active) throw new Error('SW did not activate');
    });

    // Reload once online so page is controlled by the active SW
    await page.reload({ waitUntil: 'networkidle' });
    const controlled = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
    assert.equal(controlled, true);

    // Go completely offline and reload!
    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="sankey-chart"]');

    // Verify sliders remain fully interactive offline
    await page.locator('[data-testid="slider-spend"]').fill('-20');
    await page.locator('[data-testid="slider-spend"]').dispatchEvent('input');
    const txt = await page.locator('[data-testid="val-spend-delta"]').textContent();
    assert.equal(txt?.trim(), '-20%');

    assert.deepEqual(externalRequests, []);
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser.close();
    server.close();
  }
});
