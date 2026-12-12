# Cashflow Sandbox - Overnight Build Handoff (2026-12-12)

- **Plan Executed:** `docs/audits/2026-12-11-overnight-development-plan.md` (Full v0.2 scope, Milestones M0 through M5)
- **Git Branch:** `main` (clean local commits per milestone; **zero remote push** performed as instructed)
- **Runtime & Toolchain:** Node `v22.23.5`, `preact` (1 runtime dependency), `esbuild`, strict `typescript` (`5.7.3`), `playwright` (`1.51.1`)

---

## 1. Summary of Delivered Capabilities

1. **Offline-First PWA & Trust Shell (M0):**
   - `esbuild.config.mjs` with parallel web + standalone `snapshot.js` viewer builds, `--web-only` sourcemap stripping, version-stamped `index.html` and `sw.js`, `.nojekyll` emission, and zero `CNAME` (held until domain confirmation).
   - Zero-dependency `scripts/generate-icons.mjs` (`node:zlib`) generating `favicon-32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, and `icon-512-maskable.png`.
   - Service Worker (`src/web/sw.js`) using network-first + `caches.match(req, { ignoreSearch: true })` offline fallback for code/HTML/manifest, cache-first + background refresh for icons, and automatic `localhost` unregistration unless `?sw=1` is present.
   - Enterprise-filter & crawler readiness: rich static semantic fallback HTML inside `<div id="app">`, JSON-LD `SoftwareApplication`, `/privacy.html`, `/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/schema-v1.json`, and `/.well-known/security.txt`.
2. **Pure Integer-Cents Core Engine (M1):**
   - Exact minor-unit integer math across `USD`, `EUR`, `GBP`, `PLN`, `CAD`, `AUD`, `CHF`, and `JPY` (zero-decimal aware) with `navigator.language` currency auto-detection.
   - Deterministic cadence normalization (`weekly`, `biweekly`, `monthly`, `quarterly`, `annual`) and exact Sankey flow conservation (`leftSum === hub === rightSum` in both surplus and deficit bridge modes).
   - Multi-year `runwayEngine.ts`: Baseline vs. Active Scenario + Pro multi-scenario overlays, liquid vs. locked savings toggle, emergency runway excluding savings burn, monthly-compounded annual inflation, Life Events, and Pro lump-sum renewal bill hits.
   - 100% local RFC-4180 CSV parser (`csvParser.ts`: auto-delimiter `,`/`;`/`\t`, BOM strip, EU/US decimals, single Amount or split Debit/Credit, sign flip, editable keyword rules).
   - Native Web Crypto `PBKDF2-SHA256` (600,000 iterations) + `AES-256-GCM` `.cashflow.enc` vault (`vaultCrypto.ts`) with `toExactBuffer` and 32 KB chunked Base64.
   - Dual-write `localStorage` + `IndexedDB` persistence (`storage.ts`) with `updatedAt` reconciliation and active-workspace deletion guard (`suppressNextSaveRef`).
   - Polar `validate` licensing (`organization_id: "9c59b4d6-f22f-4a84-ab7b-11d1d6a61d16"`, `CFS-` prefix) + offline Ed25519 `CFS1.` key verification + strictly `localhost`/`?preview=1` local Pro preview toggle.
3. **Interactive UI, SVG Charts & Pro Workflows (M2 & M3):**
   - Single-row responsive header (`<= 58px` across `1360px` down to `390px`), 4-card KPI strip, Scenario Compare Bar, desktop Split/Flow/Runway stage + docked sliders + collapsible Numbers drawer, and mobile 3-tab (`Flow` | `Runway` | `Numbers`) layout with `16px` inputs.
   - Custom SVG `SankeyChart` (cubic Bezier ribbons + vertical label collision avoidance + click-to-edit) and `RunwayChart` (hover scrub crosshair + emergency floor + event pins).
   - Shared native `<dialog>` primitive (`ModalDialog.tsx`) following Modern Web Guidance (`showModal()`, `closedby="any"` + Safari fallback, `overscroll-behavior: contain` on dialog & `::backdrop`, inline `role="alert"` error banners).
   - Full dialog suite: `LifeEventDialog` (5 presets), `CsvImportDialog`, `VaultBackupDialog`, `ProLicenseDialog`, `LimitDialog` (zero dead disabled Free-cap buttons), `InstallAppDialog`, `GuideDialog`, and `ExportDialog`.
4. **Signature Offline Exports & True Redaction (M4):**
   - Standalone resolved-color SVG & high-DPI (2x) PNG exports for both Sankey and Runway charts.
   - Single-File Interactive HTML Money Snapshot powered by dedicated minified `dist/web/snapshot.js`, embedded strict `Content-Security-Policy: default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline';`, XSS escaping, Free watermarked preview, and Pro **Percentages-Only** true data-stripping redaction (all `*Cents` stripped before serialization; flows normalized to basis points and runway plotted in months of baseline burn).

---

## 2. Final Verification Gate Results

All 4 QA layers passed with **0 errors, 0 failures, and 0 skipped tests**:

| Gate | Command | Result | Key Metrics |
| :--- | :--- | :---: | :--- |
| Production Web Build | `npm run build:web` | PASS | `dist/web/web.js` = `135.0 KB` (`<= 240 KB`), `dist/web/snapshot.js` = `55.3 KB` (`<= 95 KB`), zero `.map` files in `dist/web/` |
| Strict TypeScript | `npm run typecheck` | PASS | 0 errors (`strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`) |
| Layer-1 Static QA | `npm run qa:static` | PASS | 10/10 checks (zero em dashes, zero unsafe DOM sinks, IME guards, network isolation, 38-token parity across 3 themes, bundle ceilings, 18 PWA/trust/SEO assets) |
| Layer-2 Unit Tests | `npm run test:unit` | PASS | 32/32 tests passing (`math-and-sankey`, `runway-engine`, `schema-and-storage`, `csv-parser`, `vault-crypto`, `license`, `themes`, `undo-history`, `html-snapshot`) |
| Layer-3 Playwright E2E | `npm run test:e2e` | PASS | 5/5 E2E suites passing (0 external requests, real SW offline reload via `/?sw=1`, Undo/Redo + debounce + reload + delete guard, Polar mock + AES-GCM vault + Redacted `file://` HTML snapshot proof, layout/a11y/trust endpoints) |
| Layer-4 Visual QA | `npm run qa:visual` | PASS | 16/16 screenshots captured & visually inspected with 0 `pageerror`, 0 console errors, 0 horizontal overflow |

### Visual Fixes Caught & Resolved During Overnight Inspection
1. **Sankey Right-Column Label Spacing (M2):** Added dynamic SVG height scaling and deterministic 28px vertical label collision avoidance in `moneyMath.ts` and `SankeyChart.tsx`, eliminating overlap between adjacent thin buckets (`Transport & Health`, `Car Loan`, `Annual Insurance`).
2. **Mobile `390x844` Header Spacing (M2):** Added ellipsis clipping on `.cf-header__brand` and compact `"Pro"` mobile button label so `"Cashflow Sandbox"` never collides with Undo/Redo buttons.
3. **Modal Button & Alignment Polish (M4):** Removed underline on `<a class="cf-btn">` CTA in `ProLicenseDialog`, constrained `.cf-seg-group` width via `align-self: flex-start`, aligned wrapped labels in `.cf-field` via `justify-content: space-between`, and hid `"Click a bucket to edit."` in read-only HTML Snapshot view.

---

## 3. Exact Human Next Steps (Morning Checklist)

1. **Inspect Screenshots (Optional):** Open `dist/qa-screenshots/` (or run `mise exec -- npm run dev` and visit `http://127.0.0.1:4173`) to click through all 3 themes, drag sliders, and test exporting an Interactive HTML Snapshot.
2. **Domain Registration:** Verify & register `cashflowsandbox.app` (or preferred domain). Once confirmed, add `src/web/CNAME` and enable copy in `esbuild.config.mjs`, or update URLs in `index.html`, `robots.txt`, `sitemap.xml`, `llms.txt`, and `security.txt` if using a different domain.
3. **Polar.sh Product & Checkout URL:** Use `/polar-prep` to create the `$29` USD one-time Pro product under Slate & Pulse (`organization_id: 9c59b4d6-f22f-4a84-ab7b-11d1d6a61d16`, `CFS-` prefix, 5 activations, no expiration), then update `POLAR_CHECKOUT_URL` in `src/core/license.ts` (and optionally add your production Ed25519 SPKI public key to `DEFAULT_OFFLINE_ED25519_SPKI_B64` for offline `CFS1.` keys).
4. **Push & Deploy to GitHub Pages:** When ready to publish, push local `main` to `origin/main` (`git push origin main`). `.github/workflows/ci.yml` and `.github/workflows/pages.yml` are already wired and ready to run.
