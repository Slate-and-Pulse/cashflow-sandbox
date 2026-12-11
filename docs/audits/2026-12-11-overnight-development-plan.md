# Cashflow Sandbox - Lessons Learned, App Vision & Overnight Development Plan

- **Date:** 2026-12-11
- **Target Mode:** First autonomous overnight "turbo mode" build (`cashflow-sandbox`)
- **Sources Synthesized:** `semantic_canvas`, `step-guide-studio`, `slowarc`, and `slate-and-pulse` (`PLAYBOOK.md`, `BRAND.md`, `BACKLOG.md`)
- **Status:** Approved & Locked via `/grill-me` (ready for pre-flight bootstrap and overnight execution)

---

## 1. Distilled Lessons Learned (From SemCanvas, Step Guide Studio & Slowarc)

Every rule below comes directly from bugs caught, refactors forced, or QA patterns proven across the three prior Slate & Pulse products. Baking these in on Day 1 prevents repeating v0.1-to-v0.4 rework.

### 1.1 Build, Tooling & PWA Freshness
1. **Ultra-lean dependency budget (all 3 repos):** Keep runtime dependencies to `preact` only (`1` runtime dep) and devDependencies to `esbuild`, `typescript`, `playwright`, `@types/node`. Use Node 22 (`.mise.toml`) and built-in `node:test` + `node:assert/strict` (no Jest/Vitest, no charting/CSV/crypto libraries).
2. **Strict TypeScript from commit 1 (Step Guide Studio, Slowarc):** Enable `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`, `noFallthroughCasesInSwitch: true`, `isolatedModules: true`, `moduleResolution: "Bundler"`, `jsx: "react-jsx"`, `jsxImportSource: "preact"`.
3. **Separate minified viewer bundle for HTML Snapshots (SemCanvas, Step Guide Studio):** Compile a dedicated `src/snapshot/snapshotMain.tsx` -> `dist/web/snapshot.js` (`format: 'iife'`, `minify: true`, `target: 'es2022'`, zero editor code) that imports the **same** pure `moneyMath`, `runwayEngine`, `SankeyChart`, and `RunwayChart` modules. This avoids duplicating chart/slider math in hand-written inline JS while keeping exported `.html` snapshots lightweight (~50-85 KB).
4. **Automated cache-busting & sourcemap hygiene (`esbuild.config.mjs`):**
   - Inject `__APP_VERSION__` from `package.json`.
   - Stamp `?v=<version>` onto `index.html` links (`app.css`, `web.js`, `manifest.webmanifest`) and rewrite `CACHE_NAME` in `sw.js` during build.
   - Strip `dist/web/web.js.map` on `--web-only` production builds (saved 1.65 MB in Step Guide Studio).
   - Emit `.nojekyll` (and `CNAME` once domain is confirmed).
5. **Service Worker freshness + `localhost` escape hatch (all 3 repos):**
   - Never use cache-first for HTML/JS/CSS (caused stale deploys in both Step Guide Studio and Slowarc). Use **network-first with `caches.match(req, { ignoreSearch: true })` offline fallback** for HTML, JS, CSS, and `manifest.webmanifest`, and cache-first + background refresh for static icons.
   - Auto-unregister any active Service Worker on `localhost`/`127.0.0.1`/`[::1]` unless `?sw=1` is present (so local dev and Playwright never hit stale caches, while `privacy-offline.e2e.mjs` can still prove real SW offline reload via `/?sw=1`).
6. **PWA installability & corporate web filter readiness from Day 1 (Step Guide Studio v0.5.1, Slowarc):**
   - Call `initEarlyPwaCapture()` synchronously at top-level boot *before* async storage hydration so `beforeinstallprompt` is never missed.
   - Ship separate `512x512` manifest entries for `"any"` and `"maskable"`, plus zero-dependency PNG icon generation (`scripts/generate-icons.mjs` using `node:zlib`).
   - Auto-hide install chrome in `display-mode: standalone` / `navigator.standalone` and `@media print`.
   - Include rich static semantic HTML (`<h1>`, product summary, privacy guarantee, link to `/privacy.html`) inside `<div id="app">` (cleared via `rootEl.replaceChildren()` before Preact `render()`), plus JSON-LD `SoftwareApplication`, `/privacy.html`, `/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/schema-v1.json`, and `/.well-known/security.txt` so enterprise filters (Zscaler/FortiGuard) and crawlers never flag the app as an empty suspicious SPA.

### 1.2 Architecture, Persistence & State Invariants
7. **Prevent monolith sprawl early (Step Guide Studio hit 4,376 LOC in `EditorApp.tsx`; Slowarc hit 1,344 LOC in `AppShell.tsx`):**
   - Keep pure domain logic in `src/core/`, pure SVG charts in `src/charts/`, exporters in `src/export/`, shared primitives (especially a single reusable `ModalDialog.tsx`) in `src/ui/components/`, dialogs in `src/ui/dialogs/`, and views in `src/ui/views/`. Target `< 450 LOC` per UI file.
8. **Dual-write local persistence with timestamp reconciliation (Slowarc lesson):**
   - Rapid page reloads (and Playwright tests) can race async `IndexedDB` writes. Write synchronously to `localStorage` first, then persist to `IndexedDB`, and on boot load both, run both through the canonical validator, and keep the newer `updatedAt` document. Wrap all storage calls in `try/catch` for private-browsing resilience.
   - Never persist `.cashflow.enc` vault passwords to any storage.
   - Guard deleting the active saved workspace (`suppressNextSaveRef` or clean switch before autosave) so autosave never resurrects a deleted document (Step Guide Studio v0.3.2 bug).
9. **Undo/Redo discipline for sliders & typing (Step Guide Studio P0 fix):**
   - Never push undo snapshots on every `input`/`pointermove` tick (destroys history in 1 drag). Capture a pre-drag snapshot on `pointerdown` / focus, commit once on `pointerup` / 600ms debounce, and track `hasPendingEdit` so the Undo button activates immediately during the debounce window.
10. **Canonical schema + deterministic JSON (all 3 repos):**
    - Explicit `schemaVersion: 1`, integer minor units (cents) only, stable sorted IDs, zero transient UI state (hovered node, open drawer) in saved `.cashflow` files, and a pure `validateAndFix(raw)` pipeline invoked on every load/import/boot.
11. **Zero-dependency native Web Crypto vault (Step Guide Studio proven pattern):**
    - `PBKDF2-SHA256` (600,000 iterations per `ARCHITECTURE_AND_STRATEGY.md`; verify performance is ~150-350ms on desktop/mobile and make iterations configurable in the JSON envelope `{ v: 1, kdf: 'PBKDF2-SHA256', iter, salt, iv, ct }` so unit tests stay fast while production stays strong) + `AES-256-GCM` with 16-byte random salt and 12-byte random IV.
    - Use `toExactBuffer(uint8Array)` (fresh `ArrayBuffer` copy for TS 5.7+ `BufferSource` safety) and 32 KB chunked Base64 encoding to prevent `String.fromCharCode(...bytes)` stack overflows.

### 1.3 UX, Visual Readability & Mobile Craft
12. **Never ship dead `disabled` buttons at Free caps (Slowarc P0):**
    - Keep Free-capped add buttons clickable with a subtle cap indicator (e.g., `1/1`, `2/2`) and open a helpful `LimitDialog` (edit/replace an existing item or unlock Pro).
    - Ensure default starter content leaves at least 1 open Free slot (e.g., 1 Life Event in starter when Free cap is 2) so new users can immediately test adding an event before hitting a gate.
13. **Clear sample vs. personal data boundary (Step Guide Studio v0.3.1 & Slowarc v0.2):**
    - Open straight into a realistic interactive **Sample Household** so visitors experience the 10-second Sankey + slider "aha" moment immediately, paired with a calm dismissible top bar (`Sample household · Switch preset or Start blank`) so there is zero ambiguity about whether these are the user's own numbers.
14. **WCAG contrast tokens & print safety from Day 1 (Step Guide Studio P0):**
    - Define explicit `-contrast` text tokens (`--cf-accent-contrast`, `--cf-surplus-contrast`, `--cf-warn-contrast`) in all 3 themes (`midnight-slate`, `paper-light`, `high-contrast`) instead of hardcoding `#ffffff` on bright fills.
    - Enforce 100% CSS token parity across all 3 themes in `qa-static.mjs`.
    - Reset all surface/text/border/chart variables to clean light ink-safe values inside `@media print`.
    - Use `font-variant-numeric: tabular-nums` on every currency amount, percentage, and slider readout so numbers never jitter horizontally during 60fps drags.
    - Bind SVG chart colors and gradient `<stop>`s directly to CSS custom properties so theme switching updates charts instantaneously.
15. **Native `<dialog>` + Popover API + Mobile `390x844` hygiene (Slowarc P0 & Step Guide Studio):**
    - Create one shared `ModalDialog.tsx` with `showModal()`, `closedby="any"` + Safari `getBoundingClientRect()` backdrop-click fallback, `overscroll-behavior: contain`, pinned header/footer + scrollable body (`max-height: calc(100dvh - 24px)`), and inline `role="alert"` error banners *inside* the dialog.
    - Anchor all popovers to `left: 12px; right: 12px; width: calc(100vw - 24px)` below `600px` so nothing clips off-screen on 390px phones.
    - Set `font-size: 16px` on all `<input>`, `<select>`, `<textarea>` below `600px` to prevent iOS Safari auto-zoom.
    - Keep header strictly single-row (`headerHeight <= 80`, `headerOverflow <= 2`) across `1360x860`, `1024x768`, `768x1024`, and `390x844`, collapsing secondary header labels to crisp icon buttons on narrow screens.
    - Guard all global shortcuts with `Boolean(document.querySelector('dialog[open]'))` and `isEditableTarget(e.target)`, and guard every custom `Enter` handler with `if (e.isComposing || e.keyCode === 229) return;`.
16. **Zero em dashes & plain-English copy (all 3 repos):**
    - Never use `U+2014` anywhere in UI copy, tooltips, SVG labels, or docs. Use plain everyday money language (avoid accounting jargon).

### 1.4 Export Security, Privacy Proofs & Modular QA
17. **True data-stripping redaction (Step Guide Studio invariant):**
    - In **"Percentages Only / Redact Dollar Amounts"** mode for PNG/SVG/HTML Snapshot export, **strip every raw `*Cents` value before serialization** (normalize flows into basis points of monthly income `0..10000` and cash runway into months of baseline burn so interactive sliders still work without revealing salaries or balances!). Verify in unit + E2E tests that raw source dollar amounts do not exist anywhere in exported HTML text.
18. **Strict Offline CSP & zero unsafe DOM sinks (all 3 repos):**
    - Embed `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline';">` in every exported `.html` snapshot.
    - Escape `<`, `>`, `&`, `\u2028`, `\u2029` inside inline `<script type="application/json">` and escape `</script` and `</style` in inlined assets.
    - Zero `innerHTML`, `outerHTML`, `document.write`, `eval`, or `new Function` anywhere in `src/` (enforced statically).
19. **Modular tests + 4-layer QA pipeline from Milestone 1 (Step Guide Studio & Slowarc):**
    - Split tests cleanly from Day 1 into `test/unit/*.test.ts` and `test/e2e/*.e2e.mjs` (never one 114 KB monolith).
    - Layer 1: `scripts/qa-static.mjs` (`< 3s`, token parity, version parity, bundle size caps, zero em dashes, zero unsafe sinks, IME guard check, trust/SEO asset check).
    - Layer 2: `npm run test:unit` (integer-cents flow conservation, cadence math, runway engine, CSV parser edge cases, AES-GCM round-trip, redaction & XSS escaping, Polar license validation).
    - Layer 3: `npm run test:e2e` (Playwright zero-network proof on app AND `file://` exported HTML snapshot, SW offline reload, Undo/Redo, CSV import, vault encrypt/decrypt, mobile/desktop layout invariants, `<dialog>` Escape + backdrop dismiss).
    - Layer 4: `scripts/qa-visual.mjs` (standardized PNG captures across all 3 themes and `1360x860`, `1024x768`, `768x1024`, `390x844` + modals + `/privacy.html`, asserting zero horizontal overflow and zero `pageerror`, avoiding brittle pixel diffs on Ubuntu DejaVu Sans).
    - Expose a small clean test hook `window.__CF__` (SemCanvas pattern) only for deterministic inspection/state verification in Playwright when needed, alongside semantic `data-testid` / ARIA selectors.

---

## 2. Sharpened App Vision

### Positioning & Emotional Promise
**Cashflow Sandbox** is a **100% offline personal cashflow visualizer and "what-if" runway planner** by **Slate & Pulse** - zero bank logins, zero cloud accounts, zero AI touching your numbers, `$29` one-time Pro license.

It is **not** a monthly expense-tracking chore or double-entry accounting ledger. It is a **tactile financial flight simulator**:
- Within **10 seconds**, a visitor drags a live slider (*"Rent +$250"*, *"4-Month Sabbatical"*, *"Extra debt payment"*) and watches both their **Monthly Cashflow Sankey** and **Multi-Year Cash Runway** respond smoothly at 60fps.
- Within **2 minutes**, they either swap in 8-10 ballpark numbers or drop a bank/credit-card CSV locally in the browser to see their real monthly surplus, savings rate, and exact months of emergency runway.
- With **1 click (Pro)**, they export a **Single-File Interactive HTML Money Snapshot** (~65 KB, zero network requests) to review scenarios with a partner on any laptop/tablet, or toggle **Percentages-Only** to safely share their budget flow publicly without exposing salaries or balances.

### Visual & Ergonomic Design
- **Surfaces (3 full themes from Day 1):**
  - `Midnight Slate` (default): `#0f172a` canvas, `#1e293b` elevated cards, `#f8fafc` crisp text.
  - `Paper Light`: `#f8fafc` canvas, `#ffffff` elevated cards, `#0f172a` ink.
  - `High Contrast`: WCAG AAA contrast pair with strong borders and explicit contrast tokens.
- **Semantic Flow Palette (consistent across Sankey, Runway, KPI cards, and HTML Snapshots):**
  - **Income Sources:** Calm Steel / Slate Blue
  - **Essentials (Housing, Utilities, Insurance):** Deep Slate / Indigo
  - **Living (Groceries, Health, Transport):** Cool Teal-Slate
  - **Debt Payoff:** Muted Plum / Warm Slate
  - **Savings & Investing + Monthly Surplus:** Calm Emerald (`#10b981`)
  - **Guilt-Free Fun / Discretionary:** Soft Sky / Sand
  - **Interactive Sliders, Active Scenario Overlay & Milestones:** Slate & Pulse Warm Orange (`#fb923c` -> `#ea580c`)
  - **Emergency Threshold Warning / Deficit:** Soft Amber (`#f59e0b`) and Rose (`#f43f5e`) only when cash dips below emergency target or below zero.
- **Responsive Layout Strategy:**
  - **Desktop (`>= 1024px`):** Single-row top header (`<= 64px`) + calm KPI summary strip (`Monthly Net`, `Monthly Surplus/Deficit`, `Savings Rate`, `Emergency Runway`) + clean 2-pane interactive workspace:
    - **Left/Primary Stage (tabbed or split view):** **Cashflow Flow (SVG Sankey)** and **"What-If" Runway (SVG Multi-Year Curve + Baseline vs. Scenario comparison)**, with a compact **Live Scenario Sliders & Life Events** dock right beside or underneath so dragging a slider updates both charts in real time without scrolling away.
    - **Collapsible Numbers Drawer / Panel:** Quick inline editing of Income Streams, Starting Cash & Emergency Target, and Categorized Spending Buckets (with `Weekly` / `Biweekly` / `Monthly` / `Quarterly` / `Annual` cadence auto-normalized to monthly equivalents).
  - **Tablet & Mobile (`768px`, `390x844`):** Single-row compact icon header + horizontal scrollable pill bar + crisp 3-tab view (`Flow` | `Runway` | `Numbers`) so charts stay above the fold and every input uses `16px` font size.

### Key Domain Math Guarantees
1. **Exact Integer Minor Units (Cents):** All currency values stored and calculated in integer cents (`number`, safe up to `$90T`). Currency formatting via `Intl.NumberFormat` supporting `USD`, `EUR`, `GBP`, `PLN`, `CAD`, `AUD`, `CHF`, `JPY` (zero-decimal currencies handled properly via minor-unit factor!).
2. **Exact Sankey Conservation:**
   - Every cadence converts deterministically (`weekly: round(c * 52 / 12)`, `biweekly: round(c * 26 / 12)`, `monthly: c`, `quarterly: round(c / 3)`, `annual: round(c / 12)`).
   - If `totalIncome >= totalAllocated`: right side includes `Unallocated Surplus = totalIncome - totalAllocated`, so `sum(left) === sum(right)` to the exact cent.
   - If `totalAllocated > totalIncome`: left side includes a clear `Cash Drawdown (Deficit) = totalAllocated - totalIncome` node in rose/amber, so `sum(left) === sum(right)` to the exact cent and the visual immediately shows the gap.
   - Zero-income or zero-bucket states render a clean, non-NaN empty guidance graphic.
3. **Runway Engine (`runwayEngine.ts`):**
   - Month-by-month simulation (`month 0..horizonMonths`, 36 months Free / up to 120 months Pro).
   - Applies live sliders (`incomeDeltaPct`, `spendDeltaPct`, `housingDeltaCents`, `annualInflationPct` compounded monthly onto expenses), plus arbitrary **Life Events** (`startMonth`, `durationMonths`, `monthlyIncomeDeltaCents`, `monthlySpendDeltaCents`, `oneTimeDeltaCents`).
   - Computes both **Baseline** and **Active Scenario** (plus optional multi-scenario overlay in Pro), exact **Emergency Runway in Months** (if income stops today), **Lowest Cash Point**, **Emergency Buffer Breach Month**, and **Zero-Cash Month** (if ever reached).
4. **International-Ready Local CSV Parser (`csvParser.ts`):**
   - Zero-dependency RFC-4180 parser with auto-delimiter detection (`,`, `;`, `\t`), BOM stripping, quoted multiline/comma handling, US (`1,234.56`) and EU (`1.234,56`) decimal formats, single signed `Amount` OR separate `Debit`/`Credit` columns, sign flip toggle (for credit-card exports), and editable local keyword categorization rules (`TRADER JOE -> Groceries & Dining`) that summarize transactions into suggested monthly bucket averages.
5. **Single-File Interactive HTML Snapshot (`htmlSnapshot.ts` + `snapshotMain.tsx`):**
   - Standard Mode: Full interactive Sankey + Runway + Sliders + Life Events toggle + Theme switcher inside one offline `.html` file (`default-src 'none'` CSP).
   - **Percentages-Only (Redacted) Mode:** Strips all raw `*Cents` values before serialization; normalizes all flows into integer basis points of baseline monthly income (`10000 = 100.00%`) and normalizes cash/runway into **Months of Baseline Spend**. Sliders remain 100% live and interactive while raw salaries and balances are mathematically absent from the HTML file.
   - Free users can export a **Watermarked Preview** of the HTML Snapshot so they can feel the Pro wedge before buying; Pro removes the watermark and unlocks unredacted/redacted unlimited snapshots.

### Free vs. Pro Feature Boundary
**Pricing:** `$29` USD one-time purchase via Polar (`Slate & Pulse` org `9c59b4d6-f22f-4a84-ab7b-11d1d6a61d16`, `CFS-` key prefix, 5 activations, no expiration, plus offline `CFS1.` Ed25519 key support and local Pro preview toggle for QA/staging).

| Capability | Free | Pro (`$29` One-Time) |
| :--- | :--- | :--- |
| Live SVG Sankey Cashflow diagram + 3 themes (Dark/Light/High-Contrast) | Yes | Yes |
| Multi-currency & cadence-normalized bucket editor + IndexedDB library | Yes | Yes |
| "What-If" Runway sliders & Baseline vs. Scenario curve | 1 active What-If scenario (3-year horizon) | Unlimited side-by-side scenarios (up to 10-year horizon) |
| Life Events on timeline | Up to 2 events (starter uses 1 so 1 slot is open) | Unlimited events + recurring irregular smoothing |
| Local browser CSV import + keyword rules | Preview & apply first 25 rows | Unlimited rows + saved reusable keyword rules |
| Export PNG / SVG Sankey chart | Yes | Yes + Percentages-Only privacy export |
| Local backup format | Plain `.cashflow` JSON export & restore | Plain JSON + AES-256-GCM password-encrypted `.cashflow.enc` vault |
| Single-File Interactive HTML Money Snapshot | Watermarked preview export | Clean unlimited offline `.html` snapshots (Normal + Percentages-Only) |

---

## 3. Overnight "Turbo Mode" Development Plan

Designed for a single uninterrupted overnight autonomous run with **strict milestone gates**. Every milestone must leave the repo compiling cleanly with passing tests before advancing.

### Non-Negotiable Overnight Guardrails
1. **Pre-Flight Environment Verified:** `package.json` and `package-lock.json` are installed (`preact`, `esbuild`, `typescript`, `playwright`, `@types/node`). Run all Node/npm commands via `mise exec -- npm run ...` (`Node v22.23.5` + headless `Chromium 160.0.8195.19` verified working).
2. **No shortcuts on QA gates:** Never skip `typecheck`, `qa:static`, `test:unit`, `test:e2e`, or `qa:visual` to move faster.
3. **Consult `modern-web-guidance` before writing UI/CSS** (Milestone 2 start).
4. **Zero external network dependencies in app code:** Only `POST https://api.polar.sh/v1/customer-portal/license-keys/validate` inside `src/core/license.ts` (explicitly user-triggered), tested via mock `fetch` / Playwright route interception.
5. **No live deployment or git push overnight:** Keep all work committed cleanly on local git (or staged cleanly if user prefers), do not push to GitHub, do not register domains, do not mint real Polar secrets.
6. **Component size discipline:** Split UI into focused modules (`< 450 LOC` target per file); never build a single mega `App.tsx`.
7. **Mandatory visual self-inspection:** At the end of Milestones 2, 4, and 5, run `npm run qa:visual` and inspect the captured desktop (`1360x860`, `1024x768`) and mobile (`390x844`) PNGs directly with `read_file` to fix any SVG label overlap, clipping, or contrast flaws before moving on.
8. **Bundle size ceilings (enforced in `qa-static.mjs`):** `dist/web/web.js <= 240 KB`, `dist/web/snapshot.js <= 95 KB`.

---

### Milestone 0: Project Scaffold, Tooling & Static QA Skeleton
**Goal:** Establish the exact proven Slowarc/Step Guide Studio build, test, and QA foundation before writing feature code.
- Install `preact` (runtime) and `esbuild`, `typescript`, `playwright`, `@types/node` (dev) and ensure headless Chromium is available.
- Create `tsconfig.json` (strict + `noUncheckedIndexedAccess`), `esbuild.config.mjs` (parallel web app + standalone `snapshot.js` viewer + `test/unit/*.test.ts` compiler + `--web-only` sourcemap stripping + version-stamped assets).
- Create `scripts/dev-server.mjs`, `scripts/generate-icons.mjs` (Slate & Pulse + Cashflow Sandbox origami/flow icon -> `favicon-32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`), `scripts/qa-static.mjs` (all Layer-1 policy checks wired from hour 1).
- Create trust & PWA web shell files in `src/web/`: `index.html` (rich static semantic fallback + JSON-LD `SoftwareApplication`), `manifest.webmanifest`, `sw.js` (network-first code + cache-first icons + `ignoreSearch: true`), `privacy.html`, `robots.txt`, `sitemap.xml`, `llms.txt`, `schema-v1.json`, `.well-known/security.txt`.
- Create `.github/workflows/ci.yml` and `.github/workflows/pages.yml` (ready for when GitHub repo is connected).
- **Gate M0:** `npm run build && npm run typecheck && npm run qa:static` green.

### Milestone 1: Pure Core Engine & Deterministic Unit Tests (`src/core/`)
**Goal:** Build and exhaustively unit-test 100% of the financial math, schema, storage, CSV, crypto, and licensing logic with zero DOM coupling.
- `src/core/schema.ts`: `CashflowDocument` (`schemaVersion: 1`), `IncomeItem`, `BucketItem`, `Scenario`, `LifeEvent`, `CsvRule`, `validateAndFix()`, canonical serializer, and 4 realistic presets (`Sample Household`, `Single Earner`, `Freelancer`, `Start Blank`). Starter leaves 1 Free Life Event slot open.
- `src/core/currencies.ts`: Currency registry (`USD`, `EUR`, `GBP`, `PLN`, `CAD`, `AUD`, `CHF`, `JPY`) with minor-unit decimals (`2` or `0`), `formatMoney()`, `formatCompactMoney()`, `parseMoneyInputToCents()`.
- `src/core/moneyMath.ts`: Integer-cents cadence normalization, exact flow conservation (surplus or deficit bridge), Sankey layout geometry calculator (normalized columns, node heights, cubic Bezier ribbon coordinates, zero-income safety), savings rate, emergency runway calculation.
- `src/core/runwayEngine.ts`: Multi-year month-by-month simulation (Baseline vs. 1+ What-If scenarios), live slider deltas, monthly-compounded annual inflation, one-time & multi-month Life Events, key milestone extraction (min cash, emergency breach month, zero-cash month, end balance).
- `src/core/csvParser.ts`: RFC-4180 CSV parser (auto delimiter `,`/`;`/`\t`, BOM strip, EU/US numbers, single amount vs debit/credit columns, sign flip) + keyword rule matcher + monthly average aggregator.
- `src/core/vaultCrypto.ts`: Web Crypto `PBKDF2-SHA256` + `AES-256-GCM` `.cashflow.enc` encrypt/decrypt with `toExactBuffer` and chunked Base64.
- `src/core/storage.ts`: Dual-write persistence (`localStorage` sync + `IndexedDB` async, timestamp reconciliation, multi-workspace library support + `suppressNextSave` deletion safety).
- `src/core/themes.ts`: 3 complete themes (`midnight-slate`, `paper-light`, `high-contrast`) with explicit `-contrast` tokens and CSS var generator.
- `src/core/license.ts`: Polar `validate` client (`organization_id: "9c59b4d6-f22f-4a84-ab7b-11d1d6a61d16"`, `CFS-` prefix) + offline `CFS1.` Ed25519 verification + local offline cache + local QA Pro preview toggle.
- `src/core/pwaInstall.ts`: Early `beforeinstallprompt` capture + standalone detection.
- Modular unit tests in `test/unit/`:
  - `math-and-sankey.test.ts`
  - `runway-engine.test.ts`
  - `schema-and-storage.test.ts`
  - `csv-parser.test.ts`
  - `vault-crypto.test.ts`
  - `license.test.ts`
  - `themes.test.ts`
- **Gate M1:** `npm run test` (build + typecheck + all unit tests) + `npm run qa:static` green.

### Milestone 2: Core Interactive UI - Shell, Bucket Editor, SVG Sankey & Runway Charts
**Goal:** Build the tactile, responsive v0.1 interactive experience (after consulting `modern-web-guidance`).
- Shared UI primitives: `src/ui/components/ModalDialog.tsx` (native `<dialog>` + Safari light-dismiss + pinned header/footer + inline `role="alert"`), `src/ui/components/UndoHistory.ts` (debounced + pointer-capture history), `src/ui/components/KpiStrip.tsx`.
- `src/ui/styles/app.css`: Modern vanilla CSS with `--cf-*` theme tokens, `tabular-nums`, `16px` mobile inputs, single-row responsive header, `@media (prefers-reduced-motion: reduce)`, `@media print` light reset, and clean popover clamping on `390px`.
- `src/charts/SankeyChart.tsx`: Custom responsive SVG Sankey with smooth Bezier ribbons, hover/click focus highlighting (monthly, annual, `% of income`), click-to-edit category link, accessible `role="img"` + `aria-label`, edge-clamped crisp labels, and support for `redacted` (Percentages-Only) mode.
- `src/charts/RunwayChart.tsx`: Custom responsive SVG multi-year cash-balance curve showing Baseline (calm dashed slate) vs. What-If Scenario (warm pulse orange gradient area), Emergency Fund threshold line, Life Event pins along the timeline, hover scrub crosshair readout, and support for `redacted` (Months-of-Burn) mode.
- `src/ui/views/SandboxSliders.tsx`: 60fps live sliders (`Income %`, `Spending %`, `Housing delta`, `Inflation %`, `Horizon`) with `pointerdown`/`pointerup` undo batching + quick Life Event chips (add/edit/toggle/delete).
- `src/ui/views/NumbersEditor.tsx`: Clean income streams, starting cash + emergency target months, and spending buckets editor with cadence selector and IME-safe inline rename/amount entry.
- `src/ui/components/HeaderBar.tsx`, `SettingsPopover.tsx`, `AppShell.tsx` (clean coordinator `< 400 LOC`), `src/web/webMain.tsx` (early PWA capture + localhost SW cleanup + `rootEl.replaceChildren()` + `window.__CF__` inspection hook).
- **Gate M2:** `npm run test && npm run qa:static` + initial `scripts/qa-visual.mjs` run across `1360x860`, `1024x768`, `390x844` in all 3 themes, followed by direct PNG inspection via `read_file` and visual polish fixes.

### Milestone 3: Pro Workflows - Multi-Scenario, Life Events, Local CSV Importer, Encrypted Vaults & Polar Licensing
**Goal:** Complete all v0.2 functional capabilities with calm, non-blocking Free/Pro ergonomics.
- `src/ui/dialogs/LifeEventDialog.tsx`: Create/edit one-off or multi-month Life Events with instant presets (*"4-Month Sabbatical"*, *"Car Down Payment"*, *"Loan Paid Off"*, *"Parental Leave"*, *"Rent Increase"*).
- `src/ui/dialogs/ScenarioCompareBar.tsx`: Switch, duplicate, rename, and compare scenarios side-by-side (Free: Baseline + 1 What-If; Pro: unlimited scenarios up to 10-year horizon). Clickable cap pill -> `LimitDialog.tsx`.
- `src/ui/dialogs/CsvImportDialog.tsx`: Local drag-and-drop / file picker CSV importer -> live column mapper (Date, Description, Amount or Debit/Credit, sign flip) -> editable keyword rules -> live monthly bucket summary preview (Free: first 25 rows preview + apply; Pro: unlimited rows + save rules) -> 1-click merge or replace buckets.
- `src/ui/dialogs/VaultBackupDialog.tsx`: Export/Import plain `.cashflow` JSON (Free) + Password-encrypted `.cashflow.enc` AES-256-GCM vault (Pro, with passphrase strength indicator and clear "Passphrase is never stored or recoverable" notice).
- `src/ui/dialogs/ProLicenseDialog.tsx`, `LimitDialog.tsx`, `InstallAppDialog.tsx`, `GuideDialog.tsx` (keyboard shortcuts `?`, presets, privacy proof explainer).
- **Gate M3:** `npm run test && npm run qa:static` green (including unit tests for every new core helper).

### Milestone 4: Signature Exports - PNG/SVG Charts & Single-File Interactive HTML Money Snapshot
**Goal:** Ship Cashflow Sandbox's flagship Pro wedge with airtight CSP, XSS escaping, and true data-stripping redaction.
- `src/export/chartExport.ts`: Export crisp standalone SVG and high-DPI (`2x`) PNG of the Sankey (and Runway) chart with resolved theme colors, optional **Percentages-Only** privacy toggle, and zero external font/style dependencies.
- `src/export/redactPayload.ts`: Pure redaction transformer converting a `CashflowDocument` into a `RedactedSnapshotPayload` where **all raw `*Cents` fields are stripped** and replaced with basis-point income shares + months-of-burn runway ratios.
- `src/snapshot/snapshotMain.tsx`: Tiny Preact IIFE (`dist/web/snapshot.js`) rendering a standalone offline interactive Money Snapshot: Sankey + Runway + live What-If sliders + Scenario switcher + Theme switcher + Life Event toggles, supporting both Full and Percentages-Only payloads.
- `src/export/htmlSnapshot.ts`: Bundles resolved CSS + escaped JSON payload (`<`, `>`, `&`, `\u2028`, `\u2029` escaped) + inlined `snapshot.js` + strict `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline';">`. Includes Watermarked Free Preview toggle + Clean Pro export.
- `src/ui/dialogs/ExportDialog.tsx`: Unified calm Export modal (PNG, SVG, Single-File Interactive HTML Snapshot with "Percentages Only / Redact Dollar Amounts" checkbox and Free Watermarked Preview option).
- Unit tests in `test/unit/html-snapshot.test.ts` (XSS payloads like `</script><img src=x onerror=alert(1)>`, zero `http://`/`https://`, strict CSP meta, **raw dollar absence check in redacted mode**, zero em dashes).
- **Gate M4:** `npm run test && npm run qa:static` + `npm run qa:visual` + inspect rendered Export modal and exported HTML snapshot screenshots.

### Milestone 5: Comprehensive Playwright E2E, Zero-Network Proof, Visual QA & Morning Handoff
**Goal:** Lock in every privacy, offline, accessibility, mobile, and functional guarantee with deterministic Playwright tests and deliver a crystal-clear morning audit.
- Modular Playwright E2E suites in `test/e2e/`:
  - `helpers.mjs`: Ephemeral `127.0.0.1:0` static server for `dist/web/`.
  - `privacy-offline.e2e.mjs`: Assert **0 external requests** across editing, slider drags, CSV import, vault encryption, and `file://` exported HTML snapshots; verify real SW offline reload (`/?sw=1` -> `context.setOffline(true)` -> reload -> full interactivity).
  - `core-flows.e2e.mjs`: Preset switching, bucket add/edit/delete, cadence normalization, live slider updates changing Sankey & Runway, undo/redo on drags & typing (including Undo enabled during debounce), local persistence across reload, deleting active workspace without autosave resurrection, CSV import flow.
  - `pro-exports.e2e.mjs`: Free cap `LimitDialog` (no dead disabled buttons), Pro activation (local preview + mocked Polar `/validate` route + offline reload persistence), AES-256-GCM `.cashflow.enc` export/restore (and wrong-password error inside dialog), Single-File HTML Snapshot download -> **open via `file://` in Playwright -> drag sliders -> verify 0 `pageerror` & 0 external requests**, and **Redacted Percentages-Only HTML test proving exact source dollar amounts never appear in the raw HTML file**.
  - `layout-a11y.e2e.mjs`: Layout overflow & single-row header checks across `1360x860`, `1024x768`, `768x1024`, `390x844`; `<dialog>` Escape + backdrop dismiss; mobile popover bounding box inside `390px`; mobile `16px` input font size & visible modal Save button; global shortcuts blocked inside inputs/dialogs; HTTP 200 on `/privacy.html`, `/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/schema-v1.json`, `/.well-known/security.txt`.
- Full `scripts/qa-visual.mjs` pass (16+ screenshots across all 3 themes, all 4 viewports, key dialogs, CSV import, Export dialog, and `/privacy.html`) + manual agent inspection of every PNG via `read_file` to fix any remaining visual blemishes.
- Update `CHANGELOG.md`, `STATE.md`, `README.md`, and write `docs/audits/2026-12-12-overnight-handoff.md` summarizing test results, bundle sizes, screenshots verified, and exact human next steps (domain registration, GitHub org repo creation, Polar checkout URL swap).
- **Final Gate M5:** `npm run build:web && npm run typecheck && npm run qa:static && npm run test:unit && npm run test:e2e && npm run qa:visual` all 100% green with zero warnings or skipped tests.

---

## 4. Locked-In Decisions (Confirmed via `/grill-me`)

All architectural and product decisions below are finalized and binding for the overnight run:

1. **Overnight Target Scope:** Full **v0.2 scope (`M0` through `M5`)** - Live SVG Sankey + Runway + Sliders + Life Events + Local CSV Importer + AES-256-GCM `.cashflow.enc` Vault + Single-File Interactive HTML Money Snapshot + Polar & Offline Ed25519 Licensing + full Playwright E2E & Visual QA.
2. **First-Load Experience:** Open directly into an editable **Sample Household** with a calm dismissible top bar (`"Sample household: edit freely, switch preset, or Start Blank"`). Starter uses 1 Life Event so 1 Free slot remains open immediately.
3. **Workspace Layout:**
   - **Desktop (`>= 1024px`):** 2-pane stage with stacked/split **Sankey + Runway** charts on the left (plus a quick Focus toggle for Sankey-only / Runway-only / Split) + docked **What-If Sliders & Life Events** on the right, and a collapsible **Numbers** drawer.
   - **Mobile (`390x844`):** Single-row compact icon header + 3 clean tabs (`Flow` | `Runway` | `Numbers`) with `16px` inputs and clamped popovers.
4. **Savings & Emergency Runway Math:**
   - `Savings & Investing` buckets count toward projected Runway liquid balance by default, with a per-bucket **"Liquid cash"** toggle (default `true`; users can toggle `false` for locked retirement accounts).
   - **Emergency Runway Months** divides `startingCashCents` by actual monthly expenses only (excluding savings contributions, which pause if income stops).
5. **Non-Monthly Bills on Runway:**
   - Smooth quarterly/annual bills into monthly equivalents on both Sankey and Runway by default.
   - Include an optional **Pro toggle** (`"Simulate lump-sum bill hits"`) using each quarterly/annual bucket's renewal month (`renewalMonth: 1..12`) to reveal seasonal cash dips on the Runway curve.
6. **Single-File Interactive HTML Snapshot & Redaction:**
   - Compile a dedicated minified `dist/web/snapshot.js` Preact IIFE reusing the exact `moneyMath`, `runwayEngine`, `SankeyChart`, and `RunwayChart` modules (`default-src 'none'` CSP).
   - **Percentages-Only (Redacted) Mode** strips 100% of raw `*Cents` values before serialization: Sankey shows `% of income` (basis points `0..10000`) and Runway plots **Months of Baseline Burn**, keeping all What-If sliders live while guaranteeing zero raw dollar values exist in the exported `.html` source.
   - Free users can export a **Watermarked Preview** of the HTML Snapshot; Pro removes the watermark and unlocks unlimited clean & redacted snapshots.
7. **Currency & Locale:**
   - Auto-detect initial currency from `navigator.language` (`pl* -> PLN`, `en-GB -> GBP`, Eurozone locales -> `EUR`, fallback `USD`).
   - Provide a 1-click switcher supporting `USD`, `EUR`, `GBP`, `PLN`, `CAD`, `AUD`, `CHF`, `JPY` (symbol/locale formatting only, zero FX network requests).
8. **Polar Licensing & Local Staging:**
   - Wire real `POST https://api.polar.sh/v1/customer-portal/license-keys/validate` (`organization_id: "9c59b4d6-f22f-4a84-ab7b-11d1d6a61d16"`, `CFS-` prefix) + offline `CFS1.` Ed25519 verification + local offline activation cache.
   - Show a compact **"Preview Pro locally"** toggle inside `ProLicenseDialog` **only** when running on `localhost` / `127.0.0.1` or when `?preview=1` is present in the URL (zero risk of exposing a free unlock button in production).
9. **Git Commits & Domain Files:**
   - Create **1 clean local commit per milestone (`M0` through `M5`)** on `main` (zero remote push).
   - Use `https://cashflowsandbox.app` in `index.html` JSON-LD, `privacy.html`, `robots.txt`, `sitemap.xml`, and `llms.txt`, and **omit `CNAME`** until domain registration is confirmed.
