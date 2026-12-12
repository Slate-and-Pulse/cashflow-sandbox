import test from 'node:test';
import assert from 'node:assert/strict';
import {
  launchTestBrowser,
  startStaticServer,
  trackNetworkAndErrors,
} from './helpers.mjs';

test('Layout invariants, single-row header, mobile 16px inputs, popover clamp, dialog dismiss, shortcut guards & trust endpoints', async () => {
  const { server, url, origin } = await startStaticServer();
  const browser = await launchTestBrowser();
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    const { externalRequests, pageErrors } = trackNetworkAndErrors(page, origin);

    // 1. HTTP 200 on all trust, SEO, storefront & PWA endpoints
    const endpoints = [
      '/',
      '/app/',
      '/privacy.html',
      '/robots.txt',
      '/sitemap.xml',
      '/llms.txt',
      '/schema-v1.json',
      '/.well-known/security.txt',
      '/manifest.webmanifest',
    ];
    for (const ep of endpoints) {
      const res = await fetch(`${url}${ep}`);
      assert.equal(res.status, 200, `Expected HTTP 200 for ${ep}, got ${res.status}`);
    }

    // 2. Layout overflow & single-row header across all 4 viewports on /app/
    const viewports = [
      { width: 1360, height: 860 },
      { width: 1024, height: 768 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ];
    await page.goto(`${url}/app/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="sankey-chart"]');

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(80);
      const m = await page.evaluate(() => {
        const hdr = document.querySelector('[data-testid="app-header"]');
        return {
          scrollW: document.documentElement.scrollWidth,
          innerW: window.innerWidth,
          headerH: hdr ? hdr.getBoundingClientRect().height : 0,
          headerOverflow: hdr ? hdr.scrollWidth - hdr.clientWidth : 0,
        };
      });
      assert.ok(m.scrollW <= m.innerW + 2, `Overflow at ${vp.width}x${vp.height}: ${m.scrollW} > ${m.innerW}`);
      assert.ok(m.headerH <= 80, `Header too tall at ${vp.width}x${vp.height}: ${m.headerH}`);
      assert.ok(m.headerOverflow <= 2, `Header overflow at ${vp.width}x${vp.height}: ${m.headerOverflow}`);
    }

    // 3. Mobile 390px: Readable mobile flow breakdown + Settings popover clamp + 16px inputs + modal Save button
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(80);
    assert.equal(await page.locator('[data-testid="mobile-flow-breakdown"]').isVisible(), true);
    await page.click('[data-testid="open-settings-btn"]');
    await page.waitForTimeout(80);
    const popBox = await page.locator('[data-testid="settings-popover"]').boundingBox();
    assert.ok(popBox && popBox.x >= 0 && popBox.x + popBox.width <= 391, `Popover clipped: ${JSON.stringify(popBox)}`);
    await page.keyboard.press('Escape');

    await page.click('[data-testid="mobile-tab-numbers"]');
    const inputFontSize = await page.evaluate(() => {
      const inp = document.querySelector('[data-testid="input-starting-cash"]');
      return inp ? parseFloat(getComputedStyle(inp).fontSize) : 0;
    });
    assert.ok(inputFontSize >= 16, `Mobile input font-size ${inputFontSize}px < 16px (triggers iOS zoom)`);

    // Visible Save button in Life Event modal on 390px phone
    await page.click('[data-testid="mobile-tab-flow"]');
    await page.click('[data-testid="add-life-event-btn"]');
    await page.waitForSelector('[data-testid="life-event-dialog"]');
    const saveBox = await page.locator('[data-testid="save-life-event-btn"]').boundingBox();
    assert.ok(saveBox && saveBox.y + saveBox.height <= 844, 'Save button must be visible inside 390x844 viewport');

    // Escape closes dialog
    await page.keyboard.press('Escape');
    await page.waitForSelector('[data-testid="life-event-dialog"]', { state: 'detached' });

    // 4. Laptop 1024x768: clicking Numbers opens slide-over sheet visibly above the fold
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.click('[data-testid="toggle-numbers-btn"]');
    await page.waitForSelector('[data-testid="numbers-drawer"]');
    const drawerBox = await page.locator('[data-testid="numbers-drawer"]').boundingBox();
    assert.ok(
      drawerBox && drawerBox.y >= 0 && drawerBox.y < 120 && drawerBox.width >= 300,
      `Numbers drawer must appear above the fold on 1024x768 laptop, got ${JSON.stringify(drawerBox)}`
    );
    await page.click('[data-testid="close-numbers-btn"]');

    // 5. Desktop: backdrop click closes dialog + global '?' shortcut blocked inside inputs & dialogs
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.click('[data-testid="open-pro-btn"]');
    await page.waitForSelector('[data-testid="pro-license-dialog"]');
    // Pressing '?' while a dialog is open must NOT switch/open GuideDialog
    await page.keyboard.press('?');
    assert.equal(await page.locator('[data-testid="guide-dialog"]').count(), 0);

    // Click backdrop outside dialog (top-left corner 10, 10)
    await page.mouse.click(10, 10);
    await page.waitForSelector('[data-testid="pro-license-dialog"]', { state: 'detached' });

    // Pressing '?' on body opens GuideDialog
    await page.keyboard.press('?');
    await page.waitForSelector('[data-testid="guide-dialog"]');
    await page.keyboard.press('Escape');

    // Pressing '?' while focused in an input does NOT open GuideDialog
    await page.click('[data-testid="toggle-numbers-btn"]');
    await page.focus('[data-testid="input-starting-cash"]');
    await page.keyboard.press('?');
    assert.equal(await page.locator('[data-testid="guide-dialog"]').count(), 0);

    assert.deepEqual(externalRequests, []);
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser.close();
    server.close();
  }
});
