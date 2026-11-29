---
name: ArchEv
description: Translucent glass cartography over a deep turquoise canvas for 3D Spring Boot architecture analysis.
colors:
  lagoon-teal: "#20a8ac"
  abyssal-teal: "#17848a"
  electric-turquoise: "#06deba"
  seafoam-glow: "#04a68b"
  mist-mint: "#b4f9ed"
  ice-tint: "#f3fefc"
  foam-canvas: "#f1fcfb"
  shallow-glass: "#cff8f5"
  sea-glass-border: "#a0efeb"
  muted-aqua: "#68e0de"
  deep-slate-teal: "#175358"
  ocean-floor: "#17474a"
  trench-ink: "#051c1f"
  pure-white: "#ffffff"
typography:
  display:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "3rem"
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  title:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "0em"
  body:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.625
    letterSpacing: "0em"
  label:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.33
    letterSpacing: "0.025em"
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "16px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  2xl: "40px"
components:
  button-primary:
    backgroundColor: "{colors.lagoon-teal}"
    textColor: "{colors.pure-white}"
    typography: "{typography.title}"
    rounded: "{rounded.lg}"
    padding: "16px 24px"
  button-secondary:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.lagoon-teal}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "14px 24px"
  button-segment-active:
    backgroundColor: "{colors.abyssal-teal}"
    textColor: "{colors.pure-white}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "4px 10px"
  button-segment-idle:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.ocean-floor}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "4px 10px"
  card-glass:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.ocean-floor}"
    rounded: "{rounded.xl}"
    padding: "32px"
  input-field:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.ocean-floor}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
  chip-badge:
    backgroundColor: "{colors.shallow-glass}"
    textColor: "{colors.deep-slate-teal}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "2px 8px"
---

# Design System: ArchEv

## Overview

**Creative North Star: "The Glass Cartographer"**

ArchEv's interface is built like a set of luminous, translucent glass instruments suspended over a deep turquoise ocean. Rather than competing with the 3D WebGL architectural map, the chrome and cards float cleanly above a diagonal aqua-to-deep-teal backdrop, using frosted glass surfaces, crisp hairline borders, and ambient shadows to establish spatial hierarchy.

The system balances two registers: tactile, expressive gradients on primary entry actions (`Home`, `ProjectLoad`) that invite both engineers and students to drop in a repository without friction, paired with compact, high-precision floating controls inside `DashboardV2` where every pixel serves the 3D scene.

**Key Characteristics:**
- Monochromatic teal-and-turquoise palette (`swamp` and `bright-turquoise` ramps) that keeps the UI cohesive while reserving high-contrast semantic hues for 3D architectural layers and dependency states.
- Layered frosted-glass surfaces (`backdrop-blur`) over a full-viewport diagonal gradient canvas.
- Expressive gradient CTAs with subtle hover lift on entry flows; crisp, compact segmented controls inside the 3D viewport.
- System sans-serif typography with clear weight jumps and zero webfont overhead.

## Colors

A cohesive aquatic palette anchored by lagoon teal and electric turquoise accents, paired with teal-tinted neutrals rather than cold grays.

### Primary
- **Lagoon Teal** (`lagoon-teal`, `--color-primary`): Core brand color used for hero headlines, primary CTA gradient starts, active radio borders, form labels, and brand wordmark.
- **Abyssal Teal** (`abyssal-teal`, `--color-primary-dark`): Darker primary anchor used for active segmented controls in the 3D HUD (`LayoutModeSwitcher`) and the footer gradient anchor.

### Secondary
- **Electric Turquoise** (`electric-turquoise`, `--color-bright-turquoise-400`): Energetic highlight paired with Lagoon Teal in navbar, footer, and primary button gradients.
- **Seafoam Glow** (`seafoam-glow`, `--color-bright-turquoise-600`): Deep turquoise gradient endpoint on the top navigation bar.
- **Mist Mint** (`mist-mint`, `--color-bright-turquoise-100`): Soft luminous tint for technology pills and live-demo pulse indicators.
- **Ice Tint** (`ice-tint`, `--color-bright-turquoise-50`): Near-white turquoise wash used for the diagonal page backdrop midpoint and selected radio-card fills.

### Neutral
- **Pure White** (`pure-white`): Base surface for translucent glass cards (`90%`, `70%`, `30%` opacity), opaque 3D HUD controls (`95%` opacity), and text on teal gradients.
- **Foam Canvas** (`foam-canvas`, `--color-background-light`): Lightest tinted surface at the top-left of the global diagonal backdrop.
- **Shallow Glass** (`shallow-glass`, `--color-gray-light`): Soft tinted fill for metadata chips and hover states on segmented 3D controls.
- **Sea Glass Border** (`sea-glass-border`, `--color-gray-border`): Hairline border (`1px`) framing glass cards, HUD groups, and metric section dividers.
- **Muted Aqua** (`muted-aqua`, `--color-gray-medium`): Secondary descriptive copy and icon resting states on light glass surfaces.
- **Deep Slate Teal** (`deep-slate-teal`, `--color-gray-dark`): Section headings and chip text requiring strong readability on light mint fills.
- **Ocean Floor** (`ocean-floor`, `--color-background-dark`): Deepest backdrop anchor at the bottom-right of the global gradient, and primary ink for dense metric cards and HUD controls.
- **Trench Ink** (`trench-ink`, `--color-swamp-950`): Maximum-contrast dark teal reserved for deep ink needs.

### Named Rules
**The Aquatic Neutral Rule.** Neutrals in ArchEv are teal-tinted (`swamp-50` through `swamp-950`), not pure neutral gray. Reserve standard red/sky/emerald tints strictly for semantic status (RFC 7807 error alerts, Hexagonal role badges, Pure Domain indicators).

**The Gradient Reserve Rule.** Linear teal-to-turquoise gradients belong exclusively to structural chrome (navbar, footer) and primary call-to-action buttons. Content cards and 3D HUD panels stay calm, translucent white.

## Typography

**Display & Body Font:** Native system sans-serif stack (`ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`) via Tailwind CSS v4 defaults.

**Character:** Utilitarian, crisp, and zero-latency. Hierarchy relies on bold weight contrasts (`800` display vs. `400`–`500` body) and compact uppercase micro-labels rather than ornamental letterforms.

### Hierarchy
- **Display** (`800`, `48px` / `3rem`, line-height `1.1`): Hero page title on `Home` (`Architecture Evaluator`), rendered in Lagoon Teal with a soft drop shadow.
- **Headline** (`700`–`800`, `24px`–`30px` / `1.5rem`–`1.875rem`, line-height `1.25`): Brand wordmark (`ArchEv`), class names in `ProcessedClassInfoCard`, and form section legends.
- **Title** (`600`, `20px` / `1.25rem`, line-height `1.35`): Card headings (`InfoCard`) and large action button labels.
- **Body** (`400`–`500`, `15px`–`16px` / `0.9375rem`–`1rem`, line-height `1.625`): Explanations, form inputs, navigation links, and metric values in the inspector panel.
- **Label** (`600`, `11px`–`12px` / `0.6875rem`–`0.75rem`, tracking `0.025em`, uppercase for chips): 3D HUD group labels (`View`, `Lines`, `Module`), metric category headers, and architectural role pills.

## Layout

- **App Shell:** Full-viewport vertical flex container (`min-h-screen`) with a diagonal background gradient (`from-background-light via-bright-turquoise-50 to-background-dark`), sticky-feel top `Navbar`, flexible `main` workspace (`p-3` / `12px`), and bottom `Footer`.
- **Content Pages (`Home`, `ProjectLoad`, `Instructions`):** Centered containers (`max-w-4xl` / `896px` on Home; `max-w-screen-xl` / `1280px` in Navbar/Footer) using responsive 1-to-2 column grids (`grid-cols-1 md:grid-cols-2`, `gap-10` / `40px`).
- **3D Dashboard (`DashboardV2`):** Full-bleed interactive WebGL canvas with floating HUD overlays anchored to the viewport corners (`right-2 top-2` for `LayoutModeSwitcher`, translucent side inspector for `ProcessedClassInfoCard`) so the 3D scene remains the visual center of gravity.
- **Spacing Rhythm:** `4px` / `8px` (`gap-1`, `gap-2`) inside compact 3D HUD controls; `16px`–`24px` (`gap-4`, `gap-6`) in forms and navigation; `32px`–`40px` (`p-8`, `p-10`, `gap-10`) in glass content cards.

## Elevation & Depth

ArchEv uses **layered translucent depth**: frosted-glass cards (`backdrop-blur`, `backdrop-blur-md`, `backdrop-blur-lg`) float above the diagonal teal gradient, separated by `1px` Sea Glass Borders and soft ambient shadows. Inside the 3D dashboard, floating controls tighten to `bg-white/95` with crisp small shadows so they remain legible over any 3D geometry.

### Shadow Vocabulary
- **HUD Float** (`box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.06)`): Compact floating control bars (`LayoutModeSwitcher`) over the 3D canvas.
- **Chrome Lift** (`box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -4px rgba(0, 0, 0, 0.1)`): Top navigation bar and primary CTA buttons at rest.
- **Glass Card Ambient** (`box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)`): Primary `InfoCard` and `Home` action container.
- **Hero Hover Bloom** (`box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25)`): Elevated shadow state on `Home` action container and hovered primary CTAs.

### Named Rules
**The Frosted Hierarchy Rule.** Opacity scales with information density: decorative/entry cards use `70%`–`90%` white with blur, the 3D inspector uses `30%` white with medium blur to keep the scene perceptible, and small interactive HUD controls use `95%` white for instant scanability.

## Shapes

Generous, friendly corner radii soften the technical density of software metrics:
- **Glass Cards & Panels:** Softly rounded (`16px` / `rounded-2xl`) with `1px` Sea Glass Borders.
- **Primary CTAs & Option Cards:** Confident rounded rectangles (`12px` / `rounded-xl`).
- **Inputs, Alerts & 3D HUD Containers:** Crisp medium corners (`8px` / `rounded-lg`).
- **Segmented HUD Buttons:** Tight inner corners (`6px` / `rounded-md`) nested cleanly inside `8px` parent groups.
- **Status & Metadata Chips:** Full pill (`9999px` / `rounded-full`).

## Components

### Buttons
Tactile and expressive on primary flows; compact and disciplined inside the 3D dashboard.
- **Primary CTA:** Horizontal gradient (`lagoon-teal` → `electric-turquoise`), white bold text, `12px` radius, generous vertical padding (`16px`–`24px`), `shadow-lg`. On hover, scales up (`scale(1.05)`) with `shadow-2xl` over `200ms`; resets to `scale(1)` on active press. Disabled state switches to muted gray with `cursor: not-allowed`.
- **Secondary Outlined:** Pure white fill, Lagoon Teal `600` text, `1px` Lagoon Teal border (`40%` opacity), `12px` radius, `shadow-sm`. Transitions to Ice Tint fill on hover.
- **Segmented HUD Button (`LayoutModeSwitcher`):** Compact (`4px 10px`, `12px` text, `6px` radius). Active state uses Abyssal Teal fill with white text; idle state uses Ocean Floor text with Shallow Glass hover fill and a `2px` Lagoon Teal `focus-visible` ring.

### Cards / Containers
Luminous frosted panes that frame content without heavy opaque blocks.
- **Glass Content Card (`InfoCard`, Home Menu):** `16px` radius, `bg-white/70` to `bg-white/90` with `backdrop-blur`, `1px` Sea Glass Border, `32px`–`40px` internal padding, ambient `shadow-xl`/`shadow-2xl`.
- **3D Inspector Panel (`ProcessedClassInfoCard`):** `16px` radius, `bg-white/30` with `backdrop-blur-md`, `28px` padding, scrollable metric sections separated by `1px` Sea Glass Border dividers.
- **Radio Option Card (`OptionSelector`):** `12px` radius, `2px` border, `20px` padding. Selected state highlights with Lagoon Teal border, Ice Tint (`60%`) fill, and `shadow-lg`; unselected state uses subtle white (`60%`) with soft hover fill.

### Inputs / Fields
Clean, high-legibility form controls with explicit inline error feedback.
- **Text Input (`GitHubForm`):** White fill, `1px` neutral border, `8px` radius, `12px 16px` padding, `16px` text. Disabled state drops to `60%` opacity.
- **Inline Error Alert:** `role="alert"` banner with `8px` radius, soft red tint (`#fef2f2`), `1px` red border (`#fecaca`), and dark red text (`#b91c1c`) for RFC 7807 `ProblemDetail` diagnostics.

### Chips
Compact pill badges (`9999px` radius) for architectural metadata and runtime mode.
- **Metadata Pill:** `11px` uppercase semibold text, `2px 8px` padding, `1px` tinted border. Uses Shallow Glass + Deep Slate Teal for Java file types, sky tints for Hexagonal roles, and emerald tints for `Pure Domain`.
- **Live Demo Pill (Navbar):** Translucent white (`20%`) with `30%` white border, `backdrop-blur-sm`, and a pulsing Mist Mint dot.

### Navigation
- **Top Navbar:** Full-width horizontal gradient (`lagoon-teal` → `electric-turquoise` → `seafoam-glow`) with `shadow-lg`. Left-aligned `archev-icon.svg` + bold white `ArchEv` wordmark (`hover:scale-105`), centered in-memory navigation links (`Home`, `Instructions`, `Load`/`Run Locally`, `Dashboard`) where the active route displays a `2px` white bottom border (`text-white`) and inactive routes sit at `80%` white opacity.

## Do's and Don'ts

### Do:
- **Do** use the `swamp` and `bright-turquoise` CSS custom properties from `index.css` as the single source of truth for UI chrome and surfaces.
- **Do** keep 3D HUD overlays (`LayoutModeSwitcher`, module filters) compact, high-opacity (`bg-white/95`), and keyboard-accessible with `focus-visible:ring-2 focus-visible:ring-swamp-500`.
- **Do** preserve `archev-icon.svg` and the `ArchEv` wordmark in the top navbar and `InfoCard`.
- **Do** use inline `role="alert"` banners for RFC 7807 `ProblemDetail` errors so users see actionable diagnostics without losing form state.

### Don't:
- **Don't** apply heavy gradients or `hover:scale-105` animations to compact 3D HUD controls or dense metric tables—reserve expressive scale/gradient motion for primary entry CTAs.
- **Don't** introduce unrelated accent hues for general UI chrome; keep non-teal colors reserved for semantic badges, alerts, and 3D architectural encodings.
- **Don't** mount `Html` labels inside the Three.js canvas when a CSS overlay (`LayerLabelsOverlay`) can render crisper typography without WebGL overhead.
