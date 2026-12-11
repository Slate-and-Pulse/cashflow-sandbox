# STATE - Cashflow Sandbox

- **Status:** Kickoff / Pre-MVP (repository initialized, product brief & architecture drafted)
- **Last Updated:** 2026-12-11
- **Category:** 100% Offline Personal Cashflow Sankey Visualizer & "What-If" Runway Planner (Web PWA)
- **Umbrella Brand:** Slate & Pulse (`Slate-and-Pulse/cashflow-sandbox`)
- **Planned Domain:** `https://cashflowsandbox.app` *(verify availability before DNS setup)*
- **Pricing Model:** Freemium + One-Time Polar Pro License (`$29` USD, `CFS-` prefix)
- **Current Milestone:** v0.1 MVP - Live SVG Sankey Cashflow diagram, interactive "What-If" slider panel, and 3-year runway curve

## Now (Max 2)
- [ ] Verify and register domain (`cashflowsandbox.app` or `cashflowsandbox.com`) and create `Slate-and-Pulse/cashflow-sandbox` GitHub repo
- [ ] Scaffold Preact + TypeScript + `esbuild` PWA shell and build the v0.1 integer-cents Cashflow Engine + live SVG Sankey & Runway view

## Next Human Action
- Review `docs/PRODUCT_BRIEF.md` and `docs/ARCHITECTURE_AND_STRATEGY.md`, then confirm the target domain and initial currency presets (`USD`, `EUR`, `GBP`, `PLN`, etc.).

## Explicitly Parked
- Bank-link aggregators (Plaid / Open Banking) - permanently excluded by design; zero-bank-login isolation is the core trust moat.
- Tax-jurisdiction filing calculators (keep focused on net take-home cashflow and scenario modeling so maintenance stays near zero).
