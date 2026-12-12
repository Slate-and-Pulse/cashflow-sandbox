# STATE - Cashflow Sandbox

- **Status:** v0.1 / v0.2 Overnight Build Complete (all M0-M5 gates passing locally, ready for human review & launch setup)
- **Last Updated:** 2026-12-12
- **Category:** 100% Offline Personal Cashflow Sankey Visualizer & "What-If" Runway Planner (Web PWA)
- **Umbrella Brand:** Slate & Pulse (`Slate-and-Pulse/cashflow-sandbox`)
- **Planned Domain:** `https://cashflowsandbox.app` *(omit CNAME until domain registration is confirmed)*
- **Pricing Model:** Freemium + One-Time Polar Pro License (`$29` USD, `CFS-` prefix)
- **Current Milestone:** v0.2 Feature-Complete Local Build - pending domain registration, Polar checkout URL swap, and first GitHub Pages deploy

## Now (Max 2)
- [ ] Register domain (`cashflowsandbox.app`), add `CNAME`, and push local `main` commits (`M0`-`M5`) to trigger CI + GitHub Pages deploy
- [ ] Create the Polar.sh `$29` one-time Pro product (`CFS-` license keys) and wire the live checkout URL into `src/core/license.ts`

## Next Human Action
- Review `docs/audits/2026-12-12-overnight-handoff.md` and inspect `dist/qa-screenshots/`, then confirm domain registration and Polar checkout URL before pushing to `origin/main`.

## Explicitly Parked
- Bank-link aggregators (Plaid / Open Banking) - permanently excluded by design; zero-bank-login isolation is the core trust moat.
- Tax-jurisdiction filing calculators (keep focused on net take-home cashflow and scenario modeling so maintenance stays near zero).
