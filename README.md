# Cashflow Sandbox

> **100% offline personal cashflow visualizer and "what-if" runway planner.** See where your money flows, drag live sliders to test life scenarios, and keep every number strictly on your own device - zero bank logins, zero cloud, zero AI reading your finances.

Crafted by **Slate & Pulse** - offline-first visual tools built for real clarity and calm workflows.

## Why Cashflow Sandbox?

- **Offline means isolated:** Nothing connects to Plaid, nothing leaves your browser, and no third-party AI ever touches your salary, rent, or savings. Open DevTools Network tab or switch to Airplane Mode to verify zero outbound requests.
- **Instant visual clarity (Sankey Cashflow):** Watch monthly income flow cleanly into essentials, living, debt payoff, savings, guilt-free fun, and monthly surplus or deficit in real time with exact integer-cents conservation.
- **Interactive multi-year "What-If" Runway:** Drag live sliders (`Income %`, `Spending %`, `Housing delta`, `Inflation %`, `Horizon`) and drop Life Events (*"4-Month Sabbatical"*, *"Car Down Payment"*, *"Loan Paid Off"*) to watch your projected liquid cash curve respond at 60fps.
- **100% local bank/card CSV import:** Drag-and-drop RFC-4180 bank/card CSV statements (US/EU formats, comma/semicolon/tab delimiters, single Amount or split Debit/Credit) parsed strictly client-side with editable keyword categorization rules.
- **Encrypted local vaults (Pro):** Export password-protected `.cashflow.enc` files encrypted in-browser using native Web Crypto (`PBKDF2-SHA256` 600,000 iterations + `AES-256-GCM`).
- **Single-File Interactive HTML Money Snapshot (Pro):** Export a self-contained offline `.html` file (`Content-Security-Policy: default-src 'none'`) with live Sankey, Runway, and sliders, plus a **Percentages-Only** privacy mode that strips all raw dollar amounts before serialization.

## Quick Start (Local Development)

Requires Node 22+ (`mise exec -- ...`).

```bash
npm install
npm run build
npm run dev
# Opens local static server at http://127.0.0.1:4173
```

### Verification & QA Commands

```bash
npm run build:web   # Production web bundle (strips sourcemaps)
npm run typecheck   # Strict TypeScript check (tsc --noEmit)
npm run qa:static   # Layer-1 policy checks (tokens, CSP/sinks, bundle ceilings, zero em dashes)
npm run test:unit   # Layer-2 deterministic unit tests (node:test)
npm run test:e2e    # Layer-3 Playwright E2E + zero-network & offline SW proof
npm run qa:visual   # Layer-4 Playwright screenshot capture across 3 themes & 4 viewports
```

## Free vs. Pro

| Tier | Includes |
| :--- | :--- |
| **Free** | Live SVG Sankey Cashflow diagram, 3 themes (`Midnight Slate`, `Paper Light`, `High Contrast`), 8 currencies (`USD`, `EUR`, `GBP`, `PLN`, `CAD`, `AUD`, `CHF`, `JPY`), 1 active What-If scenario (up to 3 years), up to 2 Life Events, local CSV preview & apply (first 25 rows), plain `.cashflow` JSON backup/restore, PNG/SVG chart export, watermarked HTML Snapshot preview |
| **Pro ($29 one-time via Polar)** | Unlimited side-by-side What-If scenarios (up to 10-year horizon), unlimited Life Events, lump-sum annual/quarterly bill hit simulation, unlimited local CSV rows + saved keyword rules, AES-256-GCM password-encrypted `.cashflow.enc` vaults, clean unlimited Single-File Interactive HTML Snapshots (Normal & Percentages-Only redacted mode) |

## Repository Structure

- `src/core/` - Pure integer-cents math, schema, runway simulation, CSV parser, Web Crypto vault, dual-write storage, themes, Polar + offline Ed25519 licensing, PWA install capture
- `src/charts/` - Lightweight custom SVG `SankeyChart` and `RunwayChart`
- `src/export/` - True data-stripping redaction, standalone SVG/PNG chart export, Single-File HTML Snapshot builder
- `src/snapshot/` - Dedicated minified `snapshot.js` Preact viewer bundle for offline `.html` snapshots
- `src/ui/` - Modular Preact views, shared `<dialog>` primitive, sliders, numbers editor, and Pro workflow dialogs
- `test/unit/` & `test/e2e/` - Deterministic unit tests and Playwright E2E + zero-network verification suites
- `docs/` - Product brief, architecture & strategy, and milestone audit reports

## License

All rights reserved. Copyright (c) Slate & Pulse.
