import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const DIST_WEB = path.join(ROOT, 'dist', 'web');
const DIST_TEST = path.join(ROOT, 'dist', 'test', 'unit');
const SRC_WEB = path.join(ROOT, 'src', 'web');
const ICONS_DIR = path.join(SRC_WEB, 'icons');

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const APP_VERSION = pkg.version;

const args = new Set(process.argv.slice(2));
const WEB_ONLY = args.has('--web-only');
const WATCH = args.has('--watch');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copyFile(src, dest) {
  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
}

function ensureIcons() {
  const required = [
    'favicon-32.png',
    'apple-touch-icon.png',
    'icon-192.png',
    'icon-512.png',
    'icon-512-maskable.png',
  ];
  const missing = required.some((f) => !fs.existsSync(path.join(ICONS_DIR, f)));
  if (missing) {
    execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'generate-icons.mjs')], {
      stdio: 'inherit',
    });
  }
  for (const file of required) {
    copyFile(path.join(ICONS_DIR, file), path.join(DIST_WEB, file));
  }
}

function copyStaticWebFiles() {
  ensureDir(DIST_WEB);

  // Version-stamped landing index.html
  const indexHtml = fs
    .readFileSync(path.join(SRC_WEB, 'index.html'), 'utf8')
    .replaceAll('__APP_VERSION__', APP_VERSION);
  fs.writeFileSync(path.join(DIST_WEB, 'index.html'), indexHtml);

  // Version-stamped workspace app/index.html
  const appIndexHtml = fs
    .readFileSync(path.join(SRC_WEB, 'app', 'index.html'), 'utf8')
    .replaceAll('__APP_VERSION__', APP_VERSION);
  ensureDir(path.join(DIST_WEB, 'app'));
  fs.writeFileSync(path.join(DIST_WEB, 'app', 'index.html'), appIndexHtml);

  // Version-stamped sw.js
  const swJs = fs
    .readFileSync(path.join(SRC_WEB, 'sw.js'), 'utf8')
    .replaceAll('__APP_VERSION__', APP_VERSION);
  fs.writeFileSync(path.join(DIST_WEB, 'sw.js'), swJs);

  // Direct copies
  const staticFiles = [
    'CNAME',
    'landing.css',
    'landingInstall.js',
    'manifest.webmanifest',
    'privacy.html',
    'robots.txt',
    'sitemap.xml',
    'llms.txt',
    'schema-v1.json',
    path.join('.well-known', 'security.txt'),
  ];
  for (const rel of staticFiles) {
    const src = path.join(SRC_WEB, rel);
    if (fs.existsSync(src)) {
      copyFile(src, path.join(DIST_WEB, rel));
    }
  }

  // Copy CSS
  const cssSrc = path.join(ROOT, 'src', 'ui', 'styles', 'app.css');
  if (fs.existsSync(cssSrc)) {
    copyFile(cssSrc, path.join(DIST_WEB, 'app.css'));
  }

  // .nojekyll for GitHub Pages
  fs.writeFileSync(path.join(DIST_WEB, '.nojekyll'), '');

  ensureIcons();
}

function findUnitTests() {
  const dir = path.join(ROOT, 'test', 'unit');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.test.ts'))
    .sort()
    .map((f) => path.join(dir, f));
}

function stripWebSourcemaps() {
  if (!fs.existsSync(DIST_WEB)) return;
  for (const name of fs.readdirSync(DIST_WEB)) {
    if (name.endsWith('.map')) {
      fs.unlinkSync(path.join(DIST_WEB, name));
    }
  }
}

const commonDefine = {
  __APP_VERSION__: JSON.stringify(APP_VERSION),
};

const webBuildOptions = {
  entryPoints: [path.join(SRC_WEB, 'webMain.tsx')],
  outfile: path.join(DIST_WEB, 'web.js'),
  bundle: true,
  format: 'iife',
  target: 'es2022',
  minify: true,
  sourcemap: !WEB_ONLY,
  jsx: 'automatic',
  jsxImportSource: 'preact',
  define: commonDefine,
  logLevel: 'info',
};

const snapshotBuildOptions = {
  entryPoints: [path.join(ROOT, 'src', 'snapshot', 'snapshotMain.tsx')],
  outfile: path.join(DIST_WEB, 'snapshot.js'),
  bundle: true,
  format: 'iife',
  target: 'es2022',
  minify: true,
  sourcemap: false,
  jsx: 'automatic',
  jsxImportSource: 'preact',
  define: commonDefine,
  logLevel: 'info',
};

async function buildUnitTests() {
  if (WEB_ONLY) return;
  const tests = findUnitTests();
  if (tests.length === 0) return;
  ensureDir(DIST_TEST);
  await esbuild.build({
    entryPoints: tests,
    outdir: DIST_TEST,
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node22',
    sourcemap: true,
    jsx: 'automatic',
    jsxImportSource: 'preact',
    define: commonDefine,
    logLevel: 'info',
  });
}

async function main() {
  copyStaticWebFiles();

  if (WATCH) {
    const webCtx = await esbuild.context(webBuildOptions);
    const snapCtx = await esbuild.context(snapshotBuildOptions);
    await Promise.all([webCtx.watch(), snapCtx.watch()]);
    console.log(`[esbuild] Watching web & snapshot bundles (v${APP_VERSION})...`);
    return;
  }

  await Promise.all([
    esbuild.build(webBuildOptions),
    esbuild.build(snapshotBuildOptions),
    buildUnitTests(),
  ]);

  if (WEB_ONLY) {
    stripWebSourcemaps();
  }

  console.log(`[esbuild] Built Cashflow Sandbox v${APP_VERSION}${WEB_ONLY ? ' (web-only)' : ''}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
