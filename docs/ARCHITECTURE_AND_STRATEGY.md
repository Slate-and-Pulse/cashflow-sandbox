# Cashflow Sandbox - Architecture & Technical Strategy (v0.1)

## 1. Architecture Principles

- **Verifiably Offline PWA:** Hosted as static files (GitHub Pages + Service Worker). Normal operation makes **zero network requests** - users can open DevTools Network tab or switch to Airplane Mode to verify isolation.
- **Zero-Bloat Stack:** TypeScript (strict) + Preact + `esbuild` + modern vanilla CSS. Custom lightweight SVG renderers for both the Sankey diagram and Runway curve keep the bundle small (~50-90 KB gzipped) and responsive at 60fps during slider drags.
- **Exact Integer-Cents Math:** All monetary quantities are stored and computed in integer minor units (cents) with deterministic rounding rules so Sankey inflows and outflows always conserve to the exact cent.

## 2. Deterministic Local Data Schema (`.cashflow` v1)

```json
{
  "schemaVersion": 1,
  "currency": "USD",
  "locale": "en-US",
  "startingCashCents": 1800000,
  "emergencyTargetMonths": 6,
  "incomes": [
    { "id": "inc_1", "label": "Primary Net Pay", "monthlyCents": 560000 },
    { "id": "inc_2", "label": "Freelance Avg", "monthlyCents": 80000 }
  ],
  "buckets": [
    { "id": "bkt_rent", "label": "Housing & Utilities", "group": "essentials", "cadence": "monthly", "amountCents": 195000 },
    { "id": "bkt_food", "label": "Groceries & Dining", "group": "living", "cadence": "monthly", "amountCents": 75000 },
    { "id": "bkt_ins", "label": "Annual Insurance", "group": "essentials", "cadence": "annual", "amountCents": 144000 },
    { "id": "bkt_debt", "label": "Car Loan", "group": "debt", "cadence": "monthly", "amountCents": 38000 },
    { "id": "bkt_save", "label": "Index Savings", "group": "savings", "cadence": "monthly", "amountCents": 120000 }
  ],
  "scenarios": [
    {
      "id": "scn_sabbatical",
      "name": "4-Month Sabbatical",
      "horizonMonths": 60,
      "incomeDeltaPct": 0,
      "spendDeltaPct": -10,
      "annualInflationPct": 3,
      "events": [
        {
          "id": "evt_1",
          "label": "Career Break",
          "startMonth": 9,
          "durationMonths": 4,
          "monthlyIncomeDeltaCents": -560000,
          "monthlySpendDeltaCents": -40000,
          "oneTimeDeltaCents": 0
        }
      ]
    }
  ]
}
```

## 3. Core Modules (`src/`)

- `src/core/schema.ts` - Strict TypeScript types, schema validator, and realistic sample presets (Single, Dual-Income Household, Freelancer).
- `src/core/moneyMath.ts` - Pure integer-cents calculations: cadence normalization (`weekly`, `biweekly`, `monthly`, `quarterly`, `annual` -> monthly equivalent), Sankey node/link flow layout, savings rate, and emergency runway months.
- `src/core/runwayEngine.ts` - Pure month-by-month cash projection engine supporting live slider deltas, inflation compounding, one-time lump sums, and multi-month life events across Baseline vs. Scenario overlays.
- `src/core/csvParser.ts` - 100% local RFC-4180 CSV parser (handles quoted commas, negative/credit sign formats, EU/US decimal separators) + local keyword categorization rules.
- `src/core/vaultCrypto.ts` - Native Web Crypto API (`PBKDF2-SHA256` 600,000 iterations + `AES-256-GCM` with random salt & IV) for password-encrypted `.cashflow.enc` backup files.
- `src/core/storage.ts` - Local `IndexedDB` persistence + plain JSON / encrypted vault import & export.
- `src/core/license.ts` - Polar license key validator (`POST https://api.polar.sh/v1/customer-portal/license-keys/validate` with `organization_id: "9c59b4d6-f22f-4a84-ab7b-11d1d6a61d16"`) + local activation cache + offline Ed25519 key support.
- `src/export/htmlSnapshot.ts` - Single-File Interactive HTML Money Snapshot generator (CSP-safe escaped JSON payload, embedded SVG Sankey + Runway slider sandbox, optional **Percentages-Only** redaction mode).
- `src/ui/` - Preact components:
  - `SankeyChart.tsx` - Responsive custom SVG Sankey with smooth cubic Bezier ribbons and hover tooltips.
  - `RunwayChart.tsx` - Side-by-side Baseline vs. What-If SVG timeline chart with emergency-fund line and event markers.
  - `SandboxSliders.tsx` - Tactile 60fps scenario controls and life-event builder.
  - `CsvImportDialog.tsx` - Local drag-and-drop CSV mapper and rule preview.

## 4. Visual System (Aligned with Slate & Pulse)

- **Surfaces:** Midnight Slate (`#0f172a`), Card Slate (`#1e293b`), Clean Light Paper (`#f8fafc`).
- **Semantic Flow Palette:** Calm Slate/Indigo for fixed essentials, Emerald/Teal (`#10b981`) for positive savings & surplus, Warm Pulse Orange (`#fb923c` -> `#ea580c`) for interactive sliders, scenario highlights, and key runway milestones, Soft Amber/Rose only when cash drops below emergency threshold or into deficit.
- **Typography:** Crisp sans-serif + `font-variant-numeric: tabular-nums` on every currency figure and slider readout.

## 5. Testing & Quality Gates

1. **Type Safety:** `npm run typecheck` (`tsc --noEmit`).
2. **Unit Tests:** Pure deterministic tests for flow conservation (inflow == outflow + surplus to the exact cent), multi-year runway math, CSV edge cases, AES-GCM encryption/decryption round-trips, and Percentages-Only redaction guarantees.
3. **Playwright E2E + Zero-Network Audit:** Verify interactive Sankey & slider updates, assert **zero outbound HTTP requests** during all normal financial flows, export a Single-File HTML snapshot, and verify it runs interactively via `file://` in headless Chromium.

## 6. Milestone Roadmap

- **v0.1 (MVP Core):** Bucket editor, live SVG Sankey diagram, interactive "What-If" sliders, 3-year Runway chart, local `IndexedDB` persistence, multi-currency formatting.
- **v0.2 (Pro & Portability):** Multi-scenario comparison, Life Events timeline, local CSV importer + rules, AES-256-GCM encrypted `.cashflow.enc` vault export, Single-File Interactive HTML Money Snapshot (with Percentages-Only privacy mode), Polar license activation.
- **v0.3 (Launch Readiness):** Offline Service Worker + PWA manifest, SEO pages, privacy guarantee verification badge, Playwright zero-network + visual QA gates, GitHub Pages custom domain deploy.
