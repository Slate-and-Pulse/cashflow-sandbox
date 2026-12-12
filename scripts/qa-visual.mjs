/**
 * Layer-4 Visual QA capture script (Playwright headless Chromium).
 * Captures standardized PNGs in dist/qa-screenshots/ across viewports,
 * all 3 themes, key interactive views, and /privacy.html while asserting
 * zero pageerrors, zero horizontal overflow, and single-row header height.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const DIST_WEB = path.join(process.cwd(), 'dist', 'web');
const OUT_DIR = path.join(process.cwd(), 'dist', 'qa-screenshots');
fs.mkdirSync(OUT_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0] || '/';
      const safe = path.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, '');
      let file = path.join(DIST_WEB, safe === '/' ? 'index.html' : safe);
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
        file = path.join(file, 'index.html');
      }
      if (!fs.existsSync(file)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function assertLayout(page, label) {
  const metrics = await page.evaluate(() => {
    const header = document.querySelector('[data-testid="app-header"]');
    const headerRect = header ? header.getBoundingClientRect() : null;
    const headerOverflow = header ? header.scrollWidth - header.clientWidth : 0;
    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      headerHeight: headerRect ? Math.round(headerRect.height) : 0,
      headerOverflow: Math.round(headerOverflow),
    };
  });
  if (metrics.scrollWidth > metrics.innerWidth + 2) {
    throw new Error(
      `[${label}] Horizontal overflow: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`
    );
  }
  if (metrics.headerHeight > 80) {
    throw new Error(`[${label}] Header wrapped/too tall: ${metrics.headerHeight}px > 80px`);
  }
  if (metrics.headerOverflow > 2) {
    throw new Error(`[${label}] Header horizontal overflow: ${metrics.headerOverflow}px > 2px`);
  }
  return metrics;
}

async function main() {
  const { server, url } = await startServer();
  const browser = await chromium.launch({ headless: true });
  const errors = [];
  const captured = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1360, height: 860 } });
    const page = await context.newPage();
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });

    // 0. Static Landing Page at `/` (Desktop 1360 & Mobile 390)
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="landing-open-cta"]');
    {
      const file = path.join(OUT_DIR, 'landing-1360.png');
      await page.screenshot({ path: file, fullPage: true });
      captured.push(path.relative(process.cwd(), file));
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(80);
    {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 2) throw new Error(`[landing-390] Horizontal overflow: ${overflow}px`);
      const file = path.join(OUT_DIR, 'landing-390.png');
      await page.screenshot({ path: file, fullPage: true });
      captured.push(path.relative(process.cwd(), file));
    }

    // 1. Workspace `/app/` Desktop 1360x860 across all 3 themes
    await page.setViewportSize({ width: 1360, height: 860 });
    await page.goto(`${url}/app/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="sankey-chart"]');

    for (const theme of ['midnight-slate', 'paper-light', 'high-contrast']) {
      await page.evaluate((t) => {
        localStorage.setItem('cf_sandbox_theme_v1', t);
      }, theme);
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForSelector('[data-testid="sankey-chart"]');
      await assertLayout(page, `desktop-1360-${theme}`);
      const file = path.join(OUT_DIR, `desktop-1360-${theme}.png`);
      await page.screenshot({ path: file, fullPage: true });
      captured.push(path.relative(process.cwd(), file));
    }

    // Back to default theme
    await page.evaluate(() => localStorage.setItem('cf_sandbox_theme_v1', 'midnight-slate'));
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="sankey-chart"]');

    // 2. Desktop with Numbers drawer open
    await page.click('[data-testid="toggle-numbers-btn"]');
    await page.waitForSelector('[data-testid="numbers-editor"]');
    await assertLayout(page, 'desktop-1360-numbers');
    {
      const file = path.join(OUT_DIR, 'desktop-1360-numbers.png');
      await page.screenshot({ path: file, fullPage: true });
      captured.push(path.relative(process.cwd(), file));
    }
    await page.click('[data-testid="toggle-numbers-btn"]');

    // 3. Key modals if present (Export, CSV, Vault, Pro)
    const modalTriggers = [
      ['modal-export', '[data-testid="open-export-btn"]'],
      ['modal-csv', '[data-testid="open-csv-btn"]'],
      ['modal-vault', '[data-testid="open-vault-btn"]'],
      ['modal-pro', '[data-testid="open-pro-btn"]'],
    ];
    for (const [name, sel] of modalTriggers) {
      const btn = page.locator(sel);
      if (await btn.isVisible()) {
        await btn.click();
        await page.waitForSelector('dialog[open]');
        const file = path.join(OUT_DIR, `${name}.png`);
        await page.screenshot({ path: file });
        captured.push(path.relative(process.cwd(), file));
        await page.keyboard.press('Escape');
        await page.waitForTimeout(100);
      }
    }

    // 4. Laptop 1024x768 (including Numbers slide-over) & Tablet 768x1024
    for (const [label, vp] of [
      ['laptop-1024', { width: 1024, height: 768 }],
      ['tablet-768', { width: 768, height: 1024 }],
    ]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(100);
      await assertLayout(page, label);
      const file = path.join(OUT_DIR, `${label}.png`);
      await page.screenshot({ path: file, fullPage: true });
      captured.push(path.relative(process.cwd(), file));
    }

    await page.setViewportSize({ width: 1024, height: 768 });
    await page.click('[data-testid="toggle-numbers-btn"]');
    await page.waitForSelector('[data-testid="close-numbers-btn"]');
    {
      const file = path.join(OUT_DIR, 'laptop-1024-numbers.png');
      await page.screenshot({ path: file });
      captured.push(path.relative(process.cwd(), file));
    }
    await page.click('[data-testid="close-numbers-btn"]');

    // 5. Mobile 390x844 across all 3 tabs + Settings popover
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(100);
    for (const tab of ['flow', 'runway', 'numbers']) {
      await page.click(`[data-testid="mobile-tab-${tab}"]`);
      await page.waitForTimeout(80);
      await assertLayout(page, `mobile-390-${tab}`);
      const file = path.join(OUT_DIR, `mobile-390-${tab}.png`);
      await page.screenshot({ path: file, fullPage: true });
      captured.push(path.relative(process.cwd(), file));
    }

    // Mobile settings popover clamp check
    await page.click('[data-testid="open-settings-btn"]');
    await page.waitForTimeout(100);
    {
      const popBox = await page.locator('[data-testid="settings-popover"]').boundingBox();
      if (!popBox || popBox.x < 0 || popBox.x + popBox.width > 391) {
        throw new Error(`[mobile-390-popover] Popover clipped: ${JSON.stringify(popBox)}`);
      }
      const file = path.join(OUT_DIR, 'mobile-390-popover.png');
      await page.screenshot({ path: file });
      captured.push(path.relative(process.cwd(), file));
    }

    // 6. Exported Single-File Interactive HTML Snapshot rendered via file://
    {
      await page.setViewportSize({ width: 1280, height: 840 });
      await page.click('[data-testid="open-export-btn"]');
      await page.waitForSelector('[data-testid="export-html-snapshot-btn"]');
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.click('[data-testid="export-html-snapshot-btn"]'),
      ]);
      const snapHtmlPath = path.join(OUT_DIR, 'sample-snapshot-preview.html');
      await download.saveAs(snapHtmlPath);
      const snapPage = await browser.newPage({ viewport: { width: 1280, height: 840 } });
      snapPage.on('pageerror', (err) => errors.push(`snapshot pageerror: ${err.message}`));
      await snapPage.goto(`file://${snapHtmlPath}`, { waitUntil: 'load' });
      await snapPage.waitForSelector('[data-testid="snapshot-app"]');
      const file = path.join(OUT_DIR, 'snapshot-file-view.png');
      await snapPage.screenshot({ path: file, fullPage: true });
      captured.push(path.relative(process.cwd(), file));
      await snapPage.close();
      await page.keyboard.press('Escape');
    }

    // 7. Privacy page
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto(`${url}/privacy.html`, { waitUntil: 'networkidle' });
    {
      const file = path.join(OUT_DIR, 'privacy-page.png');
      await page.screenshot({ path: file, fullPage: true });
      captured.push(path.relative(process.cwd(), file));
    }

    if (errors.length > 0) {
      throw new Error(`Browser errors during visual QA:\n${errors.join('\n')}`);
    }

    console.log(`[qa-visual] Captured ${captured.length} screenshots with 0 errors:`);
    for (const f of captured) console.log(`  - ${f}`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error('[qa-visual] FAILED:', err);
  process.exit(1);
});
