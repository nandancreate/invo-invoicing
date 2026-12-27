---
name: Invoicely AI
description: Calm, GST-ready invoicing for freelancers and small agencies
colors:
  paper: "#f6f5f1"
  paper-raised: "#fffefb"
  paper-muted: "#efede7"
  paper-dark: "#0e0f0d"
  paper-raised-dark: "#151613"
  paper-muted-dark: "#1d1f1a"
  ink: "#191813"
  ink-muted: "#5d584f"
  ink-subtle: "#726c61"
  ink-dark: "#f0eee7"
  ink-muted-dark: "#a7a299"
  verdigris: "#0f766e"
  verdigris-deep: "#115e59"
  verdigris-soft: "#e3f0ed"
  verdigris-bright: "#5eead4"
  button-ink: "#1b1a15"
  button-bone: "#f0eee7"
  border: "#e3dfd6"
  border-dark: "#2a2c25"
  positive: "#15803d"
  warning: "#b45309"
  danger: "#b91c1c"
  info: "#0369a1"
typography:
  display:
    fontFamily: "Public Sans, ui-sans-serif, sans-serif"
    fontSize: "3.75rem"
    fontWeight: 600
    lineHeight: 1.02
    letterSpacing: "-0.045em"
  headline:
    fontFamily: "Public Sans, ui-sans-serif, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 600
    lineHeight: 1.12
    letterSpacing: "-0.03em"
  body:
    fontFamily: "Public Sans, ui-sans-serif, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "Public Sans, ui-sans-serif, sans-serif"
    fontSize: "11px"
    fontWeight: 500
    letterSpacing: "0.12em"
  mono:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 500
rounded:
  sm: "6px"
  md: "10px"
  lg: "14px"
  full: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.button-ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.md}"
    padding: "0 20px"
    height: "40px"
  button-primary-dark:
    backgroundColor: "{colors.button-bone}"
    textColor: "{colors.ink}"
  button-outline:
    backgroundColor: "{colors.paper-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "36px"
  input:
    backgroundColor: "{colors.paper-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "36px"
  card:
    backgroundColor: "{colors.paper-raised}"
    rounded: "{rounded.lg}"
---

# Design System: Invoicely AI

## Overview

**Creative North Star: "The Ledger on Paper"**

Invoicely AI should feel like a well-kept paper ledger: warm, quiet, and exact. The interface is built from warm paper grounds, near-black ink, hairline rules, and generous whitespace. There is no gradient chrome, no glassmorphism, and no decorative color competing with the numbers. The invoice itself is the hero artifact, so the product screens stay calm and let documents, totals, and status carry the visual weight.

The system is deliberately low-drama. Hierarchy comes from type scale, spacing, and alignment rather than from heavy shadows or filled color blocks. A single verdigris accent marks live state and money in motion — links, active navigation, verified totals, focus rings — and stays rare enough to mean something. Dark mode is the same ledger at night: charcoal paper and bone ink, not a separate brand.

Motion is restrained and physical. Pages settle in with a short upward rise, overlays pop from their anchor, and the mobile drawer slides from its edge. Everything respects reduced-motion preferences, and no animation is required to understand a state change.

**Key Characteristics:**
- Warm paper neutrals in light mode; charcoal and bone in dark mode.
- One verdigris accent used for state and financial emphasis, never as a background wash.
- Ink-black primary buttons in light mode, bone-white in dark mode.
- Public Sans for interface text; IBM Plex Mono for invoice numbers, amounts, and technical metadata.
- Hairline borders and two restrained shadows; surfaces are flat at rest.
- White invoice paper in both themes for preview and print accuracy.

## Colors

A warm neutral foundation with a single cool verdigris signal.

### Primary
- **Verdigris** (`#f6f5f1` is paper; accent is `#0f766e`): The only brand accent. Used for links, active nav icons, verified totals, small status dots, and focus rings. In dark mode it brightens to `#5eead4` so it reads against charcoal.
- **Verdigris Soft** (`#e3f0ed` light; `rgba(94,234,212,0.11)` dark): Selected states, unread notification fill, and subtle accent surfaces. Never used as a page background.

### Neutral
- **Paper** (`#f6f5f1`): Application and marketing background in light mode.
- **Raised Paper** (`#fffefb`): Cards, inputs, popovers, and the app sidebar.
- **Muted Paper** (`#efede7`): Secondary buttons, hovered rows, inactive navigation, and inset panels.
- **Ink** (`#191813`): Primary text and the default primary button fill.
- **Muted Ink** (`#5d584f`): Body copy, descriptions, and secondary labels.
- **Subtle Ink** (`#726c61`): Metadata, placeholders, and disabled text. Still meets contrast on paper.
- **Hairline** (`#e3dfd6`): Default borders and dividers.
- **Charcoal** (`#0e0f0d`): Dark-mode page background; raised surfaces are `#151613` and muted surfaces `#1d1f1a`.

### Semantic
- **Positive** (`#15803d` light / `#4ade80` dark): Paid amounts, collected revenue, success confirmations.
- **Warning** (`#b45309` light / `#fbbf24` dark): Outstanding balances, pending invoices, due-soon notices.
- **Danger** (`#b91c1c` light / `#f87171` dark): Overdue invoices, destructive actions, errors.
- **Info** (`#0369a1` light / `#38bdf8` dark): Partially paid states and neutral informational callouts.

**The One Voice Rule.** Verdigris covers less than roughly 10% of any screen. If a layout needs more color to create hierarchy, fix the spacing or type scale instead of adding accent fill.

**The Paper Rule.** Invoice previews and PDFs render on white paper in both themes. Never tint the invoice sheet with dark tokens; print truth outranks theme consistency.

## Typography

**Display Font:** Public Sans (with `ui-sans-serif`, `-apple-system`, `Segoe UI`, sans-serif)
**Body Font:** Public Sans
**Label/Mono Font:** IBM Plex Mono (with `ui-monospace`, `SFMono-Regular`, monospace)

**Character:** Public Sans gives the product a calm, civic clarity without the default-startup feel of Inter or Geist. IBM Plex Mono makes money and identifiers feel auditable: invoice numbers, amounts, percentages, keyboard hints, and GST breakdowns line up in columns and never wobble as digits change.

### Hierarchy
- **Display** (600, `2.6rem` mobile / `3.75rem` desktop, `1.02`, `-0.045em`): Landing-page hero only. Two short lines maximum.
- **Headline** (600, `1.5rem` mobile / `2.25rem` desktop, `1.12`, `-0.03em`): Marketing section titles and major empty states.
- **Title** (600, `0.875rem`–`1rem`, `1.3`): Card titles, page section headings, and invoice party names.
- **Body** (400, `14px`, `1.55`): Default reading size. Marketing paragraphs cap at roughly `46ch`–`58ch`; FAQ answers at `56ch`.
- **Label** (500, `11px`, `0.12em`–`0.16em`, uppercase): Short functional labels only — invoice field names, table eyebrow labels, and metadata. Never use it for paragraphs or navigation.
- **Mono** (400–600, `10px`–`16px`, tabular figures): Invoice numbers, currency amounts, quantities, dates in tables, and shortcut hints. Amounts always use tabular numerals.

**The Smallprint Rule.** Functional text never drops below `11px`; body copy never below `12px`. Mono labels may reach `10px` only inside the invoice artifact or keyboard hints, where they are decorative metadata rather than reading copy.

## Layout

Marketing pages use a centered `1152px` container (`max-w-6xl`) with `16px` mobile and `24px` desktop gutters. The landing page is a vertical sequence of full-width bands separated by hairline rules, with content alternating between single-column reading blocks and two-column artifact layouts.

The authenticated app uses a fixed `240px` sidebar and a fluid main column capped at `1440px`. The top bar is `56px` tall and sticky; main content padding steps from `16px` to `24px` to `32px` across breakpoints. Page sections stack into a single column below `1024px`, and dense tables collapse into card lists on small screens.

Spacing follows a 4px base. Component interiors use `8px`, `12px`, `16px`, or `20px`; section rhythm uses `64px`, `80px`, or `96px`. Related items sit closer than unrelated ones — no uniform gap applied blindly to every stack.

**The Two-Column Rule.** At most one supporting artifact (invoice preview, template grid, or demo card) sits beside a reading column. Never put two competing artifacts in the same row on desktop, and never let a secondary panel exceed the reading column's visual weight.

## Elevation & Depth

The system is flat at rest and uses borders for structure. Depth is reserved for things that genuinely float: dropdowns, popovers, modals, and the mobile drawer. Cards use a `1px` hairline border and an almost-invisible ambient shadow; interactive cards lift by `2px` and pick up the pop shadow on hover.

### Shadow Vocabulary
- **Card** (`0 1px 2px rgba(25,24,19,0.05)`): Default card and primary-button resting shadow. Barely perceptible; it separates paper from paper.
- **Pop** (`0 18px 40px -20px rgba(25,24,19,0.28), 0 2px 8px -4px rgba(25,24,19,0.12)`): Dropdowns, popovers, dialogs, the mobile drawer, and hovered interactive cards. In dark mode it deepens to near-black.

**The Flat-By-Default Rule.** A surface gets a shadow only when it can be dismissed, dragged, or hovered. Static panels use borders and tonal surfaces instead.

## Shapes

Corners are gently rounded but never pill-shaped except for status dots, avatars, and the theme switch track. Buttons and inputs use a `10px` radius; cards, dialogs, and popovers use `14px`; small chips and inline controls use `6px`. Borders are always `1px` hairlines in the border token — never two-tone, never gradient.

The invoice artifact is the exception: it keeps crisp, paper-like geometry with `8px` outer corners and square internal table rules, because it represents a printed document rather than app chrome.

**The Hairline Rule.** Structure is drawn with a single `1px` border, not with shadows or background fills. If two adjacent surfaces need separation, use a divider or a gap before reaching for a heavier border.

## Components

### Buttons
- **Shape:** Gently rounded (`10px`), height `32px` (small), `36px` (medium), `40px` (large).
- **Primary:** Ink fill (`#1b1a15`) with paper text in light mode; bone fill (`#f0eee7`) with ink text in dark mode. Padding `0 20px` at large, `0 14px` at medium. Weight `500`, size `13px`.
- **Hover / Focus:** Primary darkens one step on hover; outline buttons gain a stronger border and muted fill. Focus is a `2px` verdigris ring at `32%` alpha with a `2px` offset. Active state scales to `0.985`.
- **Secondary / Ghost:** Secondary uses muted paper with a hairline border. Ghost has no border or fill until hover, when it takes muted paper. Danger is the only filled red button and is reserved for irreversible actions.

### Cards / Containers
- **Corner Style:** `14px` radius.
- **Background:** Raised paper in light mode; raised charcoal in dark mode.
- **Shadow Strategy:** Card-level ambient shadow only; pop shadow on hover or float.
- **Border:** `1px` hairline.
- **Internal Padding:** `20px` default; `16px` for compact cards and mobile.

### Inputs / Fields
- **Style:** `36px` height, `10px` radius, hairline border, raised-paper fill, `13px` text, muted placeholder.
- **Focus:** Border shifts to verdigris plus a `2px` verdigris ring at `32%` alpha. No glow, no filled focus state.
- **Error / Disabled:** Errors use the danger token on text and border; disabled fields drop to `50%` opacity and keep the cursor blocked.

### Navigation
- **Style:** Sidebar links are `13px` medium text with `10px` radius and `8px 10px` padding. The active item gets a muted-paper fill, ink text, and a verdigris icon; inactive items are muted ink and reveal the same fill on hover.
- **Top bar:** `56px`, sticky, raised-paper fill with a hairline bottom border. Search is a compact `32px` field with a `⌘K` hint.
- **Mobile:** The sidebar becomes a `256px` drawer that slides in from the left over a dimmed scrim. The top bar exposes a menu button and keeps the theme toggle visible.

### Status Badge
- **Style:** `11px` medium label, `6px` radius, hairline border, `10%` tinted background, and a `6px` dot in the status color. Statuses map to draft (neutral), sent (teal), pending (amber), partially paid (sky), paid (emerald), overdue (red), and cancelled (muted, struck through).

### Theme Toggle
- **Style:** Two variants. The icon button is a `32px` square with a hairline border and cross-fading sun/moon glyphs. The switch variant is a `32px` pill with a sliding `24px` thumb, used beside the sidebar's "Appearance" label.
- **Behavior:** Writes `data-theme` on `<html>`, updates `color-scheme`, syncs the browser `theme-color` meta, and persists the choice in `localStorage`. A pre-paint script applies the stored or system theme before React mounts so there is no flash.

### Invoice Sheet
- **Style:** Always white (`#ffffff`) with ink text, `8px` outer corners, and square internal rules. Brand color appears only in the header band, accent rule, and total emphasis.
- **Behavior:** Mirrors the selected template, logo, signature, GST split, and UPI QR. Screen preview and PDF share the same component logic.

## Do's and Don'ts

### Do:
- **Do** keep the accent under roughly 10% of any screen; let spacing and type create hierarchy.
- **Do** use IBM Plex Mono with tabular numerals for every amount, invoice number, and percentage.
- **Do** keep invoice previews and PDFs on white paper in both themes.
- **Do** use hairline borders and tonal surfaces before adding shadows.
- **Do** give every theme-aware surface a dark counterpart through the shared CSS variables.
- **Do** respect `prefers-reduced-motion`; keep transitions between `150ms` and `500ms`.
- **Do** keep functional text at `11px` or larger and body text at `12px` or larger.

### Don't:
- **Don't** reintroduce purple, indigo, violet, or gradient accent fills.
- **Don't** use glassmorphism, neon glows, or decorative blur behind content.
- **Don't** fill large sections with the verdigris accent; it is a signal, not a surface.
- **Don't** add invented pricing, testimonials, logos, or benchmark claims; PRODUCT.md forbids fabrication.
- **Don't** use display type for body copy or letterspaced labels for sentences.
- **Don't** apply opacity modifiers to CSS-variable colors in Tailwind; they silently produce no style. Use a dedicated soft token instead.
- **Don't** animate more than one focal element at a time, and never require motion to understand state.
