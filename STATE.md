# STATE - Cashflow Sandbox

- **Status:** v0.2.0 Live at `https://cashflowsandbox.com` with Polar Pro (`$19` one-time) wired
- **Last Updated:** 2026-12-12
- **Category:** 100% Offline Personal Cashflow Visualizer & "What-If" Runway Planner (Web PWA)
- **Umbrella Brand:** Slate & Pulse (`Slate-and-Pulse/cashflow-sandbox`)
- **Domain:** `https://cashflowsandbox.com` (live with HTTPS enforced & auto-deploy on `main`)
- **Storefront Shape:** Option A static landing page at `/` + workspace at `/app/` (`start_url: "./app/"`)
- **Pricing Model:** Free forever + Optional One-Time Pro License (`$19` USD, `CFS-` prefix)
- **Current Milestone:** v0.2.0 live with Polar Pro checkout wired - ready for `$0` smoke test

## Now (Max 2)
- [ ] Run one-time `$0` discount smoke test via live `https://cashflowsandbox.com/app/` checkout and verify `CFS_TEST_KEY="CFS-..." npm run test:polar`
- [ ] Optional: generate Ed25519 keypair (`node scripts/mint-license.mjs --keygen`) if offering zero-network `CFS1.` offline keys

## Next Human Action
- Complete a `$0` test checkout on `https://cashflowsandbox.com/app/` using a single-use 100%-off Polar discount code, archive the code, and run `CFS_TEST_KEY="CFS-..." npm run test:polar`.

## Explicitly Parked
- Bank-link aggregators (Plaid / Open Banking) - permanently excluded by design; zero-bank-login isolation is the core trust moat.
- Tax-jurisdiction filing calculators (keep focused on net take-home cashflow and scenario modeling so maintenance stays near zero).
