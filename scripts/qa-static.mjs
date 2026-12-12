/**
 * Layer-1 Static QA checks (< 3s):
 * - Zero em dashes (U+2014) across src/, docs/, README.md, STATE.md
 * - Zero unsafe DOM sinks (innerHTML, outerHTML, document.write, eval, new Function) in src/
 * - IME composition guard on custom Enter handlers in src/
 * - 100% CSS token parity across all 3 themes (midnight-slate, paper-light, high-contrast)
 * - Version parity across package.json, dist/web/index.html, dist/web/sw.js
 * - Bundle size ceilings: dist/web/web.js <= 240 KB, dist/web/snapshot.js <= 95 KB
 * - Trust, PWA & SEO asset presence in dist/web/
 * - Network isolation check: only allowed outbound URL in src/ is Polar validate endpoint
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIST_WEB = path.join(ROOT, 'dist', 'web');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

const failures = [];
const checks = [];

function pass(name, detail = '') {
  checks.push({ ok: true, name, detail });
}

function fail(name, detail) {
  failures.push(`${name}: ${detail}`);
  checks.push({ ok: false, name, detail });
}

function walkFiles(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
      out.push(...walkFiles(full, exts));
    } else if (exts.some((e) => entry.name.endsWith(e))) {
      out.push(full);
    }
  }
  return out;
}

// 1. Zero em dashes (U+2014) in src/, docs/, README.md, STATE.md
{
  const files = [
    ...walkFiles(path.join(ROOT, 'src'), ['.ts', '.tsx', '.css', '.html', '.txt', '.json', '.xml', '.js']),
    ...walkFiles(path.join(ROOT, 'docs'), ['.md']),
    path.join(ROOT, 'README.md'),
    path.join(ROOT, 'STATE.md'),
  ].filter((f) => fs.existsSync(f));

  const hits = [];
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    if (text.includes('\u2014')) {
      hits.push(path.relative(ROOT, file));
    }
  }
  if (hits.length === 0) {
    pass('Zero em dashes', `Checked ${files.length} files`);
  } else {
    fail('Zero em dashes', `Found U+2014 in: ${hits.join(', ')}`);
  }
}

// 2. Zero unsafe DOM sinks in src/
{
  const srcFiles = walkFiles(path.join(ROOT, 'src'), ['.ts', '.tsx', '.js']);
  const patterns = [
    { name: 'innerHTML', re: /\.innerHTML\s*=/ },
    { name: 'outerHTML', re: /\.outerHTML\s*=/ },
    { name: 'document.write', re: /document\.write\s*\(/ },
    { name: 'eval(', re: /\beval\s*\(/ },
    { name: 'new Function', re: /\bnew\s+Function\s*\(/ },
    { name: 'dangerouslySetInnerHTML', re: /dangerouslySetInnerHTML/ },
  ];
  const hits = [];
  for (const file of srcFiles) {
    const text = fs.readFileSync(file, 'utf8');
    for (const p of patterns) {
      if (p.re.test(text)) {
        hits.push(`${path.relative(ROOT, file)} (${p.name})`);
      }
    }
  }
  if (hits.length === 0) {
    pass('Zero unsafe DOM sinks', `Scanned ${srcFiles.length} source files`);
  } else {
    fail('Zero unsafe DOM sinks', hits.join(', '));
  }
}

// 3. IME composition guard on Enter key handlers
{
  const srcFiles = walkFiles(path.join(ROOT, 'src'), ['.ts', '.tsx']);
  const missing = [];
  for (const file of srcFiles) {
    const text = fs.readFileSync(file, 'utf8');
    if (/\.key\s*===\s*['"]Enter['"]/.test(text)) {
      if (!text.includes('isComposing') || !text.includes('229')) {
        missing.push(path.relative(ROOT, file));
      }
    }
  }
  if (missing.length === 0) {
    pass('IME Enter guards', 'All custom Enter handlers guard isComposing / keyCode 229');
  } else {
    fail('IME Enter guards', `Missing IME guard in: ${missing.join(', ')}`);
  }
}

// 4. Outbound network call audit in src/
{
  const srcFiles = walkFiles(path.join(ROOT, 'src'), ['.ts', '.tsx']);
  const badFetch = [];
  for (const file of srcFiles) {
    const rel = path.relative(ROOT, file);
    const text = fs.readFileSync(file, 'utf8');
    const matches = text.match(/\bfetch\s*\(/g);
    if (!matches) continue;
    // Only license.ts (Polar validate) and htmlSnapshot.ts / snapshotLoader (same-origin ./snapshot.js) may call fetch
    const allowed =
      rel === 'src/core/license.ts' ||
      rel === 'src/export/htmlSnapshot.ts' ||
      rel === 'src/ui/dialogs/ExportDialog.tsx';
    if (!allowed) {
      badFetch.push(rel);
    }
  }
  if (badFetch.length === 0) {
    pass('Network isolation audit', 'No unauthorized fetch() calls in src/');
  } else {
    fail('Network isolation audit', `Unexpected fetch() in: ${badFetch.join(', ')}`);
  }
}

// 5. CSS token parity across all 3 themes
{
  const themesFile = path.join(ROOT, 'src', 'core', 'themes.ts');
  if (!fs.existsSync(themesFile)) {
    fail('Theme token parity', 'src/core/themes.ts missing');
  } else {
    const text = fs.readFileSync(themesFile, 'utf8');
    const themeNames = ['midnight-slate', 'paper-light', 'high-contrast'];
    const tokenSets = {};
    for (const name of themeNames) {
      const idx = text.indexOf(`'${name}'`);
      if (idx === -1) {
        fail('Theme token parity', `Theme '${name}' not found`);
        continue;
      }
      const nextBlock = text.slice(idx);
      const tokensMatch = nextBlock.match(/tokens:\s*\{([\s\S]*?)\}/);
      if (!tokensMatch) {
        fail('Theme token parity', `Theme '${name}' tokens block not found`);
        continue;
      }
      const keys = [...tokensMatch[1].matchAll(/['"](--cf-[a-z0-9-]+)['"]\s*:/g)].map((m) => m[1]).sort();
      tokenSets[name] = keys;
    }
    const base = tokenSets['midnight-slate'] || [];
    if (base.length < 15) {
      fail('Theme token parity', `Expected >= 15 --cf-* tokens, got ${base.length}`);
    } else {
      let ok = true;
      for (const name of themeNames.slice(1)) {
        const cur = tokenSets[name] || [];
        if (JSON.stringify(cur) !== JSON.stringify(base)) {
          ok = false;
          fail('Theme token parity', `Mismatch between midnight-slate (${base.length}) and ${name} (${cur.length})`);
        }
      }
      const requiredContrast = ['--cf-accent-contrast', '--cf-surplus-contrast', '--cf-warn-contrast'];
      for (const reqTok of requiredContrast) {
        if (!base.includes(reqTok)) {
          ok = false;
          fail('Theme token parity', `Missing required contrast token ${reqTok}`);
        }
      }
      if (ok) {
        pass('Theme token parity', `${base.length} tokens identical across all 3 themes`);
      }
    }
  }
}

// 6. Dist artifacts, version parity & bundle size ceilings
{
  const webJsPath = path.join(DIST_WEB, 'web.js');
  const snapJsPath = path.join(DIST_WEB, 'snapshot.js');
  const indexPath = path.join(DIST_WEB, 'index.html');
  const appIndexPath = path.join(DIST_WEB, 'app', 'index.html');
  const swPath = path.join(DIST_WEB, 'sw.js');

  if (!fs.existsSync(webJsPath) || !fs.existsSync(snapJsPath)) {
    fail('Bundle build artifacts', 'dist/web/web.js or dist/web/snapshot.js missing (run npm run build first)');
  } else {
    const webSize = fs.statSync(webJsPath).size;
    const snapSize = fs.statSync(snapJsPath).size;
    const webKb = (webSize / 1024).toFixed(1);
    const snapKb = (snapSize / 1024).toFixed(1);
    if (webSize <= 240 * 1024) {
      pass('Bundle size web.js', `${webKb} KB <= 240 KB`);
    } else {
      fail('Bundle size web.js', `${webKb} KB exceeds 240 KB ceiling`);
    }
    if (snapSize <= 95 * 1024) {
      pass('Bundle size snapshot.js', `${snapKb} KB <= 95 KB`);
    } else {
      fail('Bundle size snapshot.js', `${snapKb} KB exceeds 95 KB ceiling`);
    }
  }

  if (fs.existsSync(indexPath) && fs.existsSync(appIndexPath) && fs.existsSync(swPath)) {
    const idxHtml = fs.readFileSync(indexPath, 'utf8');
    const appHtml = fs.readFileSync(appIndexPath, 'utf8');
    const swJs = fs.readFileSync(swPath, 'utf8');
    const vStr = `?v=${pkg.version}`;
    if (
      idxHtml.includes(`landing.css${vStr}`) &&
      appHtml.includes(`app.css${vStr}`) &&
      appHtml.includes(`web.js${vStr}`) &&
      swJs.includes(pkg.version)
    ) {
      pass('Version parity', `v${pkg.version} stamped in index.html, app/index.html & sw.js`);
    } else {
      fail('Version parity', `Version ${pkg.version} not stamped in dist/web/ HTML or sw.js`);
    }
    // Raw-HTML AI discovery check: landing page must contain visible pricing & offline guarantee without JS
    if (
      idxHtml.includes('$19') &&
      idxHtml.includes('100% Offline') &&
      idxHtml.includes('./app/') &&
      !idxHtml.includes('via Polar')
    ) {
      pass('Landing raw-HTML copy gate', 'Plain-HTML outcomes, privacy & pricing verified without vendor jargon');
    } else {
      fail('Landing raw-HTML copy gate', 'dist/web/index.html missing plain-HTML outcomes/pricing or contains vendor jargon');
    }
  } else {
    fail('Version parity', 'dist/web/index.html, app/index.html, or sw.js missing');
  }

  const requiredAssets = [
    'index.html',
    'landing.css',
    'landingInstall.js',
    path.join('app', 'index.html'),
    'app.css',
    'web.js',
    'snapshot.js',
    'sw.js',
    'manifest.webmanifest',
    'privacy.html',
    'robots.txt',
    'sitemap.xml',
    'llms.txt',
    'schema-v1.json',
    '.nojekyll',
    'favicon-32.png',
    'apple-touch-icon.png',
    'icon-192.png',
    'icon-512.png',
    'icon-512-maskable.png',
    path.join('.well-known', 'security.txt'),
  ];
  const missingAssets = requiredAssets.filter((f) => !fs.existsSync(path.join(DIST_WEB, f)));
  if (missingAssets.length === 0) {
    pass('Trust, PWA & SEO assets', `All ${requiredAssets.length} required files present in dist/web/`);
  } else {
    fail('Trust, PWA & SEO assets', `Missing: ${missingAssets.join(', ')}`);
  }

  // Ensure CNAME is emitted with confirmed custom domain
  const cnamePath = path.join(DIST_WEB, 'CNAME');
  if (!fs.existsSync(cnamePath)) {
    fail('Domain CNAME guard', 'dist/web/CNAME is missing');
  } else {
    const cnameVal = fs.readFileSync(cnamePath, 'utf8').trim();
    if (cnameVal === 'cashflowsandbox.com') {
      pass('Domain CNAME guard', `CNAME set to ${cnameVal}`);
    } else {
      fail('Domain CNAME guard', `Expected cashflowsandbox.com in CNAME, got "${cnameVal}"`);
    }
  }
}

for (const c of checks) {
  console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.detail ? ` - ${c.detail}` : ''}`);
}

if (failures.length > 0) {
  console.error(`\n[qa-static] ${failures.length} check(s) failed.`);
  process.exit(1);
}
console.log(`\n[qa-static] All ${checks.length} static checks passed.`);
