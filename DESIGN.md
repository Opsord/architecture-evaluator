---
name: ArchEv
description: Technical blueprint cartography — crisp ink, architectural drafting grid, and surgical turquoise accents for 3D Spring Boot architecture analysis.
colors:
  trench-ink: "#051c1f"
  ocean-floor: "#17474a"
  deep-slate-teal: "#175358"
  abyssal-teal: "#17848a"
  lagoon-teal: "#20a8ac"
  electric-turquoise: "#06deba"
  seafoam-glow: "#04a68b"
  mist-mint: "#b4f9ed"
  ice-tint: "#f3fefc"
  foam-canvas: "#f1fcfb"
  shallow-glass: "#cff8f5"
  sea-glass-border: "#a0efeb"
  pure-white: "#ffffff"
typography:
  display:
    fontFamily: "'IBM Plex Sans', ui-sans-serif, system-ui, -apple-system, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  eyebrow:
    fontFamily: "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.6875rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.16em"
  title:
    fontFamily: "'IBM Plex Sans', ui-sans-serif, system-ui, -apple-system, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.3
  body:
    fontFamily: "'IBM Plex Sans', ui-sans-serif, system-ui, -apple-system, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.6
  mono-metric:
    fontFamily: "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.75rem"
    fontWeight: 600
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "16px"
  full: "9999px"
---

# Design System: ArchEv

## Overview

**Creative North Star: "The Cartographic Instrument"**

ArchEv is an engineering workbench for Spring Boot architecture — not a marketing SaaS landing page. Every screen sits on a continuous, light aqua-tinted **architectural drafting grid** (`32px × 32px` hairline grid), pairing high-contrast dark teal ink (`trench-ink` / `swamp-950`) with crisp `1px` structural hairlines, monospace telemetry, and **surgical turquoise** (`bright-turquoise-400`/`500`) reserved strictly for registration marks, active states, and interactive focus.

**Core Principles:**
- **Instrument over decoration:** No blurred ambient orbs (`blur-3xl`), no pulsing marketing badges, no gradient buzzword headlines, and no generic SaaS Bento grids or decorative icon KPI boxes.
- **Open canvas hierarchy:** Content rests directly on the blueprint grid separated by `1px` hairlines (`border-swamp-200/80`) and lightweight translucent surfaces (`bg-white/80 backdrop-blur-md`) only where tabular data or interactive controls need contrast.
- **Surgical turquoise:** Primary CTAs and active navigation states anchor in `trench-ink` (`bg-swamp-950 text-white`) accented with bright turquoise icons/indicators (`text-bright-turquoise-300` / `bg-bright-turquoise-500`), keeping turquoise crisp and unmistakable without loud multi-stop gradients.
- **Data-first surfaces:** Replace marketing copy with live workspace telemetry (saved projects, layer counts, complexity hotspots with direct jump-to-3D actions).
- **Full-bleed 3D primacy:** In `DashboardV2`, the WebGL canvas occupies 100% of the workspace with collapsible floating glass HUD controls, auto-opening class inspector drawer, `Ctrl+K` quick search, and on-demand legend/shortcuts.

## Colors

### Ink & Surfaces
- **Trench Ink (`swamp-950`, `#051c1f`):** Primary headings, primary action buttons, active navigation pills, and high-contrast tabular values in Light Blueprint; inverted as the primary backdrop canvas (`#041619` / `#051c1f`) in Dark Blueprint.
- **Deep Slate (`swamp-700` / `swamp-800`):** Secondary copy, labels, and inactive navigation text (paired with `swamp-200`/`swamp-300` in Dark Blueprint).
- **Blueprint Grid (`--blueprint-grid-color`):** `32px × 32px` subtle drafting grid (`rgba(23, 132, 138, 0.065)` over `#f1fcfb` in Light; `rgba(6, 222, 186, 0.08)` over `#041619` in Dark).
- **Translucent Drafting Surface (`bg-white/80` / `dark:bg-swamp-900/75` + `backdrop-blur-md`):** Tabular panels, floating 3D HUD controls, drawers, and dropdowns framed by `1px` `border-swamp-200/80` / `dark:border-swamp-800`.
- **Dark Blueprint Theme (`ThemeContext.tsx`):** `Light` / `Dark` / `Auto (System)` selector in `Sidebar.tsx`, persisted in `localStorage` (`archev.theme`) with a zero-FOUC inline script in `index.html` and full WebGL lighting, grid, edge, and `CanvasTexture` adaptation via `getSceneTheme(isDark)`.

### Surgical Accents
- **Electric Turquoise (`bright-turquoise-400`/`500`, `#06deba` / `#05c2a3`):** Corner registration ticks around the `archev-icon.svg` emblem, active workspace left bars, active switches, focus rings, and icon highlights inside `swamp-950` pills.
- **Abyssal Teal (`primary-dark`, `#17848a`):** Monospace eyebrows, interactive hover ink, and secondary links.
- **Semantic Status & 3D Encoding (`frontend/src/config/visualTokens.ts`):**
  - **Cyclomatic Complexity:** Emerald (`#10b981`, `0–10`), Amber (`#f59e0b`, `11–20`), Orange (`#f97316`, `21–40`), Rose (`#e11d48`, `41+`).
  - **Selection & Dependency Tracing (kept distinct from CC):** Electric Turquoise (`#06deba`, Selected), Sky (`#0ea5e9`, Outgoing dependency), Violet (`#8b5cf6`, Incoming dependent), Rose (`#e11d48`, Architectural violation).

## Typography

- **Headings & Body (`IBM Plex Sans`, self-hosted via `@fontsource/ibm-plex-sans`):** Offline-ready technical sans-serif with tight tracking (`tracking-tight`) on display titles (`font-extrabold text-swamp-950`) and shared across 3D `CanvasTexture` floor/ring/district labels.
- **Monospace Eyebrows & Telemetry (`IBM Plex Mono`, self-hosted via `@fontsource/ibm-plex-mono`):** Used for section eyebrows (`ARCHEV // TELEMETRY REPORT`), numbered guide sections (`01`, `02`), class counts, and all metric columns (`tabular-nums`).

## Layout & Navigation

- **App Shell (`Layout.tsx` + `Sidebar.tsx`):**
  - Full-height collapsible light glass sidebar (`w-60` expanded / `w-[72px]` collapsed; slide-over drawer on mobile) with 5 focused routes: **Home · Projects · Dashboard · Metrics · Guide**.
  - Full-bleed workspace (`p-0`) so both the 3D canvas (`DashboardV2`) and the `32px` architectural blueprint grid (`Home`, `Projects`, `Metrics`, `Guide`) extend edge-to-edge without awkward framing margins.
- **Pages:**
  - **Home:** Open identity header with `archev-icon.svg` framed by 4 turquoise registration ticks + two-column workbench (Saved Workspaces + Active Snapshot with hotspot jump-to-3D).
  - **Projects:** Collapsible inline `New Analysis` drafting panel (ZIP / GitHub, or `Run Locally` in demo mode) + structured saved-workspaces list persisted in IndexedDB.
  - **Dashboard (3D):** 100% full-bleed WebGL canvas with top-left Project Switcher + collapsible Layers, top-center Control Dock (View, Display popover, `Ctrl+K` Search, Reset Camera), bottom-left Legend & `?` Controls popovers, and auto-opening right Class Inspector drawer with accordions and clickable dependencies.
  - **Metrics (2D Report):** Unified horizontal telemetry strip (no separate SaaS KPI boxes), inline layer distribution filter bar, and sortable engineering data table where clicking any row opens that class in the 3D Dashboard.
  - **Guide (`Instructions`):** Clean segmented tab bar (`3D Views`, `Architecture`, `Metrics`, `Visual Legend`) with numbered technical reference blocks.

## Do's and Don'ts

### Do:
- **Do** use `bg-swamp-950 text-white` with turquoise icon accents for primary buttons and active nav/dock pills.
- **Do** use `font-mono tabular-nums` for metrics, counts, and eyebrows (`ARCHEV // ...`).
- **Do** keep panels separated by `1px` hairlines (`border-swamp-200/80`) and quiet shadows (`shadow-xs` / `shadow-sm`).
- **Do** preserve `archev-icon.svg` with clean registration-tick framing on `Home` and crisp sizing in `Sidebar`.

### Don't:
- **Don't** add blurred neon orbs (`blur-3xl`), pulsing status dots above headlines, or gradient-filled text headlines.
- **Don't** wrap every metric in its own decorative icon card — group KPIs into a unified hairline telemetry strip.
- **Don't** nest heavy `rounded-3xl shadow-xl` cards inside other cards.
- **Don't** mount `Html` labels inside the Three.js canvas when CSS HUD overlays render crisper typography without WebGL overhead.
