# Cashflow Sandbox

> **100% offline personal cashflow visualizer and "what-if" runway planner.** See where your money flows, drag live sliders to test life scenarios, and keep every number strictly on your own device - zero bank logins, zero cloud, zero AI reading your finances.

Crafted by **Slate & Pulse** - offline-first visual tools built for real clarity and calm workflows.

## Why Cashflow Sandbox?

- **Offline means isolated:** Nothing connects to Plaid, nothing leaves your browser, and no third-party AI ever touches your salary, rent, or savings. Your money stays inside a verifiable offline sandbox.
- **Instant visual clarity (Sankey Cashflow):** Watch monthly income flow cleanly into essentials, debt payoff, savings, and guilt-free spending in real time - no dense accounting ledgers or setup marathon.
- **Interactive 5-year "What-If" Runway:** Drag live sliders to test real life choices (*"What if I take a 4-month sabbatical?"*, *"What if rent jumps 10%?"*, *"What if I pay off this loan 8 months early?"*) and see your projected runway curve respond at 60fps.
- **Optional local CSV import:** Drag-and-drop bank/card CSV exports parsed 100% client-side in your browser to seed your monthly buckets in minutes, or start from scratch with 10 ballpark numbers in 2 minutes.
- **Single-File Interactive HTML Snapshot (Pro):** Export a self-contained offline `.html` money brief to review with a partner or family member on the couch - interactive sliders included, zero login required.

## Free vs. Pro

| Tier | Includes |
| :--- | :--- |
| **Free** | Monthly visual Sankey cashflow diagram, 1 active "What-If" runway scenario (up to 3 years), quick ballpark bucket editor, instant PNG/SVG chart export |
| **Pro ($29 one-time via Polar)** | Unlimited side-by-side "What-If" life scenarios (5-10 year runway horizon), 100% local CSV/OFX parser & custom auto-categorization rules, recurring bill & irregular annual-expense smoothing, password-encrypted `.cashflow` vault export (AES-GCM), and **Single-File Interactive HTML Money Snapshots** |

## Repository Structure

- `docs/PRODUCT_BRIEF.md` - Positioning, Free/Pro split, Single-File HTML snapshot spec, and launch channels
- `docs/ARCHITECTURE_AND_STRATEGY.md` - Zero-server PWA architecture, integer-cents deterministic `.cashflow` schema, Web Crypto vault encryption, Sankey/runway engine, and roadmap
- `AGENTS.md` - Engineering invariants, strict privacy/no-network guarantees, zero-bloat stack policy, and testing rules
- `STATE.md` - Canonical project state and active priorities

## Tech Stack (Zero-Bloat Offline PWA)

- TypeScript + Preact + `esbuild` + modern vanilla CSS
- Pure deterministic integer-cents math engine (zero floating-point drift)
- Custom lightweight SVG Sankey & interactive Runway timeline renderer
- Local `IndexedDB` persistence + Web Crypto API (`AES-256-GCM` + `PBKDF2`) encrypted local vault files
- Polar license key validation (`Slate & Pulse` storefront) + cached offline activation

## License

All rights reserved. Copyright (c) Slate & Pulse.
