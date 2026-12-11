# Project Agent Instructions - Cashflow Sandbox

## Project Overview

**Cashflow Sandbox** is a 100% offline, zero-bank-login personal cashflow visualizer and "what-if" runway planner crafted by **Slate & Pulse**. It helps everyday consumers visualize monthly cashflow (Sankey diagram) and simulate major life scenarios with interactive sliders without handing bank credentials or financial data to cloud SaaS or AI servers.

Read `docs/PRODUCT_BRIEF.md` and `docs/ARCHITECTURE_AND_STRATEGY.md` before proposing architectural or product changes.

## Modern Web Guidance (Mandatory for UI Work)

When building, updating, or refactoring anything in the web app or exported HTML snapshots (HTML, CSS, DOM, accessibility, popovers/dialogs, layout, SVG charts, or client-side JS):

1. **Always consult Google's `modern-web-guidance` skill first** before implementing custom JS/CSS workarounds or adding dependencies.
2. **Zero-Bloat Frontend Policy:** Keep the frontend minimal (TypeScript + Preact + `esbuild` + modern vanilla CSS). Build clean, lightweight custom SVG renderers for Sankey and Runway charts rather than pulling massive charting libraries.
3. **Strict Financial Privacy & Isolation (Non-Negotiable):**
   - Zero bank-linking SDKs, zero backend APIs for user data, zero telemetry, zero analytics pixels, zero cloud AI calls.
   - The ONLY permitted outbound network request in the entire application is optional user-initiated Polar license key validation (`POST https://api.polar.sh/v1/customer-portal/license-keys/validate`), and even that sends only the license key and org ID (never financial data).
   - CSP-safe rendering: never use unsafe `innerHTML` for user-authored category/scenario labels or imported CSV merchant strings; escape and sanitize all exported HTML cleanly.
4. **IME & Accessibility:** Always guard custom `keydown` `Enter` submission/rename handlers with `if (e.isComposing || e.keyCode === 229) return;`.

## Engineering & Testing Conventions

- **Integer Minor-Units Math Only:** Store and calculate all monetary values in integer minor units (e.g., cents) to eliminate IEEE-754 floating-point drift. Format currency via `Intl.NumberFormat` using the user's chosen currency code (`USD`, `EUR`, `GBP`, `PLN`, etc.).
- **Deterministic Local File Format (`.cashflow`):** Keep scenario files clean, schema-versioned JSON (`schemaVersion: 1`), plus optional password-encrypted `.cashflow.enc` vaults using native Web Crypto API (`PBKDF2` + `AES-256-GCM`).
- **Single-File Interactive HTML Money Snapshots:** Exported `.html` snapshots must work 100% offline with zero external requests, inline CSS/JS, and interactive scenario sliders (with an optional "Percentages Only / Redact Dollar Amounts" privacy toggle before export).
- **Test Discipline:** Maintain strict TypeScript (`tsc --noEmit`), deterministic unit tests (integer-cents flow conservation, runway projection math, CSV parser edge cases, AES-GCM encrypt/decrypt round-trips, HTML export escaping), and headless Chromium Playwright E2E tests (including verifying zero outbound network requests during normal usage).
- **No Em Dashes:** Never use em dashes in UI copy, tooltips, SVG labels, or documentation. Use plain hyphens (`-`), colons, parentheses, or separate sentences instead.
- **Shared Project Audits & Plans:** Store cross-chat audits, roadmaps, and design notes under `docs/audits/`.
