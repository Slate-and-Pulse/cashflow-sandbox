# STATE - Cashflow Sandbox

- **Status:** v0.2.0 Human Usability & Option A Storefront Complete (all 4 QA gates passing locally)
- **Last Updated:** 2026-12-12
- **Category:** 100% Offline Personal Cashflow Visualizer & "What-If" Runway Planner (Web PWA)
- **Umbrella Brand:** Slate & Pulse (`Slate-and-Pulse/cashflow-sandbox`)
- **Domain:** `https://cashflowsandbox.com` (`src/web/CNAME` wired)
- **Storefront Shape:** Option A static landing page at `/` + workspace at `/app/` (`start_url: "./app/"`)
- **Pricing Model:** Free forever + Optional One-Time Pro License (`$29` USD, `CFS-` prefix)
- **Current Milestone:** v0.2.0 pushed to GitHub (`cashflowsandbox.com` wired) - next: DNS + GitHub Pages activation & Polar checkout URL swap

## Now (Max 2)
- [ ] Point `cashflowsandbox.com` DNS to GitHub Pages, enable GitHub Actions Pages source, and run `Deploy GitHub Pages` workflow
- [ ] Create the Polar.sh `$29` one-time Pro product (`CFS` prefix), wire checkout URL into `src/core/license.ts`, and verify with `npm run test:polar`

## Next Human Action
- Configure DNS for `cashflowsandbox.com` -> GitHub Pages, enable Pages in repo Settings, and create the Polar checkout link.

## Explicitly Parked
- Bank-link aggregators (Plaid / Open Banking) - permanently excluded by design; zero-bank-login isolation is the core trust moat.
- Tax-jurisdiction filing calculators (keep focused on net take-home cashflow and scenario modeling so maintenance stays near zero).
