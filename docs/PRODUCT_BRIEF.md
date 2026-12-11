# Cashflow Sandbox - Product Brief (v0.1)

## 1. One-Line Positioning

**Cashflow Sandbox** is a 100% offline personal cashflow visualizer and "what-if" runway planner - zero bank logins, zero cloud accounts, zero AI reading your numbers, one-time purchase.

## 2. Strategic Moat (Slate & Pulse AI-Era Filter)

Cashflow Sandbox combines **both** durable AI-era moats simultaneously:
1. **Private Local State (Offline = No Cloud / No AI):** Consumers are increasingly unwilling to hand bank credentials to Plaid or paste salaries, debts, and net worth into cloud AI chats. Verifiable airplane-mode isolation is the #1 selling point.
2. **Live, Tactile, Real-Time Execution:** A text chat window is terrible at dragging live sliders (*"Rent +$250"*, *"Sabbatical: 4 months"*, *"Extra debt payment +$300/mo"*) and watching a Sankey cashflow diagram and 5-year net-cash runway animate smoothly at 60fps.

## 3. Target Audience & Demand Signals

- **Primary:** Privacy-conscious everyday earners, households, freelancers, and YNAB/Monarch refugees frustrated by $100+/yr subscriptions and mandatory bank-linking.
- **Secondary:** People facing a major life transition (moving cities, buying a car/home, parental leave, going freelance, career break / sabbatical) who want answers in 5 minutes without wrestling with broken Excel formulas.
- **Platform Advantage:** Personal money planning happens overwhelmingly on **laptops, desktops, and tablets** - the exact sweet spot for instant try-in-browser Web PWAs and $29 one-time Polar checkout.

## 4. Core User Experience (2-Minute Time to Clarity)

### Fast Start (No Account, No Bank Sync)
- Opens directly into an editable realistic sample household sandbox (with 1-click **"Clear & Enter My Numbers"** or **"Load Freelancer / Single / Family Preset"**).
- **Zero-accounting input:** Enter 1-3 monthly net income streams, starting cash buffer, and 6-12 monthly/annual spending buckets (annual bills like insurance or travel auto-divide into monthly equivalents).

### View 1: Live Cashflow Flow (SVG Sankey)
- Clean left-to-right visual flow: **Income Sources -> Total Net Monthly Inflow -> Core Categories (Housing, Living, Debt, Savings/Investing, Guilt-Free Fun) -> Monthly Surplus / Deficit**.
- Click or hover any stream to highlight exact monthly total, annual total, and `% of net income`.
- Instant visual feedback when a slider pushes monthly flow from surplus (calm pulse/teal) into deficit (amber warning).

### View 2: Interactive "What-If" Runway Sandbox
- **Live Scenario Sliders & Life Events:**
  - Adjust income (`-50%` to `+100%`), housing, discretionary spend, or inflation rate via instant sliders.
  - Drop one-off or temporary **Life Events** onto the timeline: e.g., *"Car down payment (-$8,000 in Month 4)"*, *"3-month sabbatical (Income $0, Months 9-11)"*, *"Loan paid off (Month 18, +$420/mo freed)"*.
- **Runway Output:** Smooth multi-year cash-balance curve, exact **Runway in Months** if income stopped today, emergency-fund threshold line, and side-by-side comparison of **Baseline vs. What-If Scenario**.

### Optional Local CSV Importer (Pro)
- Drop any bank/credit-card CSV locally in the browser -> map Date/Description/Amount columns -> apply simple local keyword rules (`"TRADER JOE" -> Groceries`) -> summarize into monthly bucket averages with zero network upload.

## 5. Free vs. Pro Feature Split

**Pricing:** `$29` USD one-time purchase via Polar (`Slate & Pulse` storefront, `CFS-` license key prefix, 5 activations, no expiration). Anchored against YNAB (`$109/yr`) and Monarch (`$100/yr`), `$29` once is an easy impulse decision.

| Capability | Free | Pro (One-Time `$29`) |
| :--- | :---: | :---: |
| Live SVG Sankey Cashflow diagram | Yes | Yes |
| Quick monthly bucket editor + currency selector | Yes | Yes |
| "What-If" Runway scenarios | 1 scenario (3-year horizon) | Unlimited side-by-side scenarios (up to 10-year horizon) |
| Life Events on timeline (sabbatical, car, payoff) | Up to 2 events | Unlimited events + recurring annual expense smoothing |
| Local browser CSV/OFX import & category rules | Preview (first 25 rows) | Unlimited local CSV imports + saved keyword rules |
| Export PNG/SVG Sankey chart | Yes | Yes (plus **Percentages-Only** privacy mode) |
| Password-encrypted `.cashflow.enc` vault backup | Plain JSON export only | AES-256-GCM encrypted vault export & restore |
| **Single-File Interactive HTML Money Snapshot** | Disabled | Unlimited offline `.html` snapshots (with optional redacted-amounts mode) |

## 6. Signature Pro Wedge: Single-File Interactive HTML Money Snapshot

Export your current cashflow + scenarios into a single self-contained `.html` file (~40-80 KB, zero external requests):
- Send it to your partner via AirDrop, Signal, or USB so you can both slide "What if we move?" or "What if we drop to one income?" together on any laptop or tablet.
- Includes a **"Percentages Only" export toggle** so users can safely share their Sankey budget breakdown on r/personalfinance or with a financial coach without revealing exact dollar salaries.

## 7. Launch & Discovery Channels

- **Communities:** r/personalfinance, r/YNAB (explicitly highlighting one-time payment & zero bank login), r/privacy, r/fican / r/Fire, Hacker News (Show HN: verifiable zero-network financial sandbox).
- **SEO Tool-Led Pages:** `personal cashflow sankey maker offline`, `what if budget runway calculator`, `offline budget planner no bank link`, `ynab alternative one time payment`.
