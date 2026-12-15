---
name: Meridian
description: Personal longitudinal analytics, a single dark navy theme, Spanish, phone first.
colors:
  bg: "#0e141c"
  surface: "#131f33"
  sunken: "#0d1b2a"
  hover: "#16263c"
  selected: "#1c2d42"
  selected-line: "#38577a"
  line: "#1e2e44"
  line-strong: "#2a3d56"
  line-ui: "#5b7699"
  text: "#e6edf3"
  text-2: "#c8d7ea"
  muted: "#8ea0b8"
  accent: "#1f6feb"
  accent-hover: "#1a5fd0"
  link: "#7aa7e6"
  info: "#58a6ff"
  ok: "#2ea043"
  err: "#d15a5a"
  warn: "#e3b341"
  orange: "#d98a4a"
  neutral: "#6e7a8e"
  win-bg: "#12291e"
  win-fg: "#7ee2a0"
  loss-bg: "#2a1616"
  loss-fg: "#e89a9a"
  draw-bg: "#1e2430"
  draw-fg: "#b9c2d0"
  warn-bg: "#2b2210"
  warn-fg: "#f0c674"
  board-dark: "#4f6d8f"
typography:
  display:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "26px"
    fontWeight: 700
    lineHeight: 1.1
  headline:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "20px"
    fontWeight: 700
    lineHeight: 1.4
  title:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    letterSpacing: "0.06em"
rounded:
  sm: "4px"
  md: "8px"
  lg: "12px"
  pill: "999px"
spacing:
  xs: "6px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "#ffffff"
    rounded: "{rounded.md}"
    padding: "8px 14px"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-ghost:
    backgroundColor: "{colors.line}"
    textColor: "{colors.text-2}"
    rounded: "{rounded.md}"
    padding: "8px 14px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "16px"
  input:
    backgroundColor: "{colors.sunken}"
    textColor: "{colors.text-2}"
    rounded: "{rounded.md}"
    padding: "8px 10px"
  pill:
    textColor: "{colors.text-2}"
    rounded: "{rounded.pill}"
    padding: "2px 7px"
---

# Design System: Meridian

## Overview

**Creative North Star: "The Lab Notebook"**

A quiet dark ledger the owner reads in thirty seconds at the end of a day. Status comes first (a verdict pill, one big number, the date of the data), the evidence sits one line below it, and the detail is one tap further down. One navy theme, system fonts, flat tonal surfaces and 1px rules; colour is spent on verdicts, never on decoration.

It is read on a phone, often outdoors, in Spanish. Density is moderate: cards of 12 to 16px padding on a 1120px column, a sidebar on desktop and a bottom tab bar on phones. Nothing animates for attention and nothing pulls the owner back (no streaks or loss framing; see PRODUCT.md). When data is old or missing the card says so in a pill ("datos de hace 41 días") instead of showing a stale number as current.

**Key Characteristics:**
- One dark theme (`color-scheme: dark`); no light mode.
- Flat, tonal, restrained: depth from surface tints and borders.
- Verdict colours are a fixed vocabulary shared by chess, languages and Games.
- Status first: verdict pill, one big number, then the evidence line.
- Small uppercase labels over large plain numbers.
- Staleness is shown, never hidden: a pill carries the age of the data.
- Touch targets grow to 44px on phones; text never drops below 12px there.

## Colors

Deep navy ground with one saturated blue for the single primary action and active state.

### Primary
- **Signal Blue** (`#1f6feb`, hover `#1a5fd0`, 5.79:1 with white): reserved for the single primary action CTA (`.btn-p`) and the active mobile tab's top rule. Never used for body text, sidebar sync utilities, or segmented controls. `--accent-tint` (`color-mix` 10% Signal Blue) fills sparkline areas.

### Secondary
- **Link Periwinkle** (`#7aa7e6`): links, focus rings and secondary actions. **Info Blue** (`#58a6ff`) draws the weekly XP bars.

### Neutral
- **Night Ground** (`#0e141c`): page background. **Panel Navy** (`#131f33`): cards, header, tab bar. **Sunken Ink** (`#0d1b2a`): inputs and disclosure boxes. **Hover** (`#16263c`) and **Selected** (`#1c2d42`, line `#38577a`) mark rows and the active item.
- **Hairline** (`#1e2e44`) for card and row dividers; **Strong Hairline** (`#2a3d56`) for emphasis; **UI Edge** (`#5b7699`) for ghost-button and field borders (at least 3:1).
- **Text** `#e6edf3`, **Text 2** `#c8d7ea`, **Muted** `#8ea0b8` for labels and secondary copy.

### Verdicts
- **Win** green `#2ea043` bars, `#12291e` ground, `#7ee2a0` text. **Loss** `#d15a5a`, `#2a1616`, `#e89a9a`. **Draw** `#6e7a8e`, `#1e2430`, `#b9c2d0`. **Warning** `#e3b341`, `#2b2210`, `#f0c674`. **Error-weak** orange `#d98a4a` for engine-error bars.

### Named Rules
**The Verdict Vocabulary Rule.** Win, loss, draw and warning each own one triple (ground, line, text). Reuse the triple; never invent a new status colour.

**The Evidence Colour Rule.** Colour marks a finding's verdict, not its category. Decorative colour is out.

## Typography

**Font:** the platform stack (`system-ui, -apple-system, Segoe UI, Roboto, sans-serif`), no web fonts. Buttons inherit it through a base `button{font-family:inherit}` rule.

**Character:** neutral and instrumental. Hierarchy comes from size, weight and uppercase tracking, not from a second family.

### Hierarchy
- **Display** (700, 26px, 1.1): KPI numbers and the big figure of a game report (800). Exceptions: chess board piece glyphs scale fluidly (`clamp(20px, 6vw, 36px)` on `.sq`) and the Idiomas CEFR hero level uses `calc(var(--fs-display) * 2)` (`52px` on `.lv-big`).
- **Headline** (700, 20px, 1.2): brand and visible page `h1` (`.page-title` with 12px bottom margin) on every route.
- **Title** (600 to 700, 14 to 16px): section and card `h2` (16px), `h3` (14px), hero win rate (16px, tabular figures).
- **Body** (400, 16px base on `body`; 13px in tables, rows and prose via `--fs-md`; 1.4): prose caps at 65ch; `text-wrap: pretty` on summary paragraphs.
- **Label** (600, 11px, +0.06em, uppercase): KPI captions, table heads, group headers. Raised to 12px on phones via `:root` token override (zero `!important` rules).

### Named Rules
**The Tabular Figures Rule.** Numbers that line up in columns or compare across rows use `font-variant-numeric: tabular-nums`.

## Layout

Single column `main` up to 1120px (shell 1360px with a 190px sticky sidebar) centred with 16px gutters (kept at 16px under 480px so un-carded prose never crowds phone edges). Grids: `.kpis` 4 up, 2 up under 760px; `.grid2` to one column under 860px; `.grid3` auto-fit from 280px; desktop `Hoy` `.hcs` uses `align-items: start`. Gaps are 12px (8px on small phones). Under 760px the sidebar hides, `<header>` becomes non-sticky, and a fixed 56px bottom tab bar (four sections plus "Más" sheet) takes over, with safe-area insets honoured. Data tables become one card per row under 700px, headers kept for assistive technology.

## Elevation & Depth

Flat and tonal. Depth is a surface tint (`bg` < `sunken` < `surface` < `hover` < `selected`) plus 1px hairlines. Shadows exist only where something overlaps, tokenized in `:root`: the sticky first column of a wide table (`--shadow-sticky`), table scroll edges (`--shadow-scroll`), the sticky mobile chess board (`--shadow-stage`), and the modal scrim (`--scrim`).

### Named Rules
**The Flat-At-Rest Rule.** Surfaces carry no shadow at rest. Overlap is shown with a scrim or an edge, not a glow.

## Shapes

Gentle, consistent rounding: 4px for small marks and bar tops, 8px for buttons, nav pills and fields, 12px for cards and panels, full pill for status chips and progress bars. Borders are always 1px; a 3px top rule marks the active mobile tab (desktop active nav items use a full 8px-radius Selected pill with 1px Selected Line border—no one-sided accent bars). The last move on the chess board is a 3px inset frame in warning yellow, not only a tint.

## Components

### Buttons
- **Shape:** 8px radius, 8px 14px padding, 13px semibold; 44px minimum on phones.
- **Primary:** Signal Blue ground, white text, lighter blue on hover, 50% opacity when disabled.
- **Ghost:** Hairline ground, Text 2 label, 1px UI Edge border (3:1).
- **Pressed toggle:** `aria-pressed=true` uses Selected ground (`--selected`), 1px Selected Line border (`--selected-line`) and Text (`--text`) so segmented selections never compete with primary CTAs.
- **Small:** `.btn-sm`, 11px, 28px high on desktop (44px on phones).

### Cards / Containers
12px radius, Panel Navy, 1px Hairline, 16px padding (12px under 480px). Card `h2` is 16px (`--fs-xl`); `h3` is 14px (`--fs-lg`). Stretched-link cards (`.hc`) highlight on both `:hover` and `:focus-within`.

### Inputs / Fields
Sunken Ink ground, Text 2, 1px board-blue border, 8px radius. Focus: 2px Link outline, 1px offset. Phones: 16px text so Safari does not zoom, 44px high.

### Pills and chips
Pill radius, 11px, 1px border; verdict variants use the Verdict triples. Filter chips are buttons of 32px (44px on phones).

### Navigation
Desktop: sticky sidebar with full 8px-radius Selected pill on the active item, ghost `Sincronizar` utility button, and hairline separator above `Salir`. Phone: fixed tab bar, 24px stroke icons (1.8px), 11px labels, 3px top rule and Selected ground on the active tab; a bottom sheet holds secondary links with background `inert` + scroll-lock. A cross-route `#shellSyncBanner` (`role="status"`) surfaces sync progress and an explicit `"Actualizar"` button on completion.

### Status block (Hoy cards)
A card per surface: bold 16px title, a verdict pill and a staleness pill on the same line, the big number with its unit, then one evidence sentence. Stale data turns the staleness pill warning-yellow.

### Game row (Games, today first)
A ruled ledger line, 48px high, game name left (600) and the time right (tabular, 20px bold) or "Registrar" in the link colour when empty; a drawn chevron on every row; two columns from 761px. The whole row opens the register sheet on that game, titled "Zip · hoy" with its row marked. The sheet asks for the optional average per row ("+ Media").

### Register sheet
A native `<dialog>`: bottom sheet on phones (full width, 90vh max, 12px top corners), 380px side panel on desktop. Rows are name plus two 44px centred numeric fields; an invalid field takes a loss-coloured border and a 12px message under the row; a full-width 48px primary save button closes it.

### Segmented control
Sunken-ground buttons (`--sunken`, 1px Hairline) in a row with `aria-pressed` and `ArrowLeft`/`ArrowRight`/`Home`/`End` keyboard movement; the active option takes Selected ground and Selected Line border. Four periods and a caption fit one row at 390px.

### Idiomas layout classes
Named `lg-*` classes in place of utility stacks: `lg-split` (label left, value right, baseline; `lg-center`, `lg-start`, `lg-gap`, `lg-wrap` modify it), `lg-inline` (flag plus title), `lg-actions` (right-aligned button group), `lg-label` (11px uppercase muted, 0.05em; 13px on phones), `lg-note` (11px muted, 13px on phones), `lg-dim-title`, `lg-card` (12px below), `lg-grow`. At 360px and below the weekday text wraps in 92px so the bar keeps about 75px.

### Disclosure
Two converged patterns: (1) page-level ruled rows (`details.card:not(.evcard)`, `.cgroup` / `app-section`, and `.methodology-disclosure`) with hairline top/bottom borders, 44px touch height, and a right-aligned drawn chevron rotating on `[open]` (`Section` supports `[level]="2 | 3"` so nested headings step down cleanly); (2) inline `<app-help>` footnote disclosures (`inline-flex` link-coloured summary with a matching drawn chevron). Evaluation cards (`.evcard`) keep "Ver criterio ▾" / "Ocultar ▴".

### Notes and errors
- **Note:** sunken box, 1px strong hairline, 8px radius. **Loss note:** warning ground with a 1px warning border. Highlights ("Qué destaca") carry their kind in the coloured label word, with no side rule.
- **Error box:** loss ground and line, message left, retry button right; it spans the grid. Every section either loads or shows this with a retry. When only some of a page's requests fail (Idiomas), its blocks say "No disponible" and one error box at the top offers Reintentar for all of them.

### Bottom sheet ("Más")
Fixed above the tab bar, 12px top corners, 48px rows at 16px, group labels in 11px uppercase, current page in Text on Selected.

### Chess board (signature)
8x8 grid, light squares Text 2, dark `#4f6d8f`, pieces in ink `#0b1220` (3.49:1 on dark squares), file and rank coordinates in 11px bold inside the corner squares (`#0b1220` on light, `#e6edf3` on dark at 4.54:1), last move framed.

### Bars and charts
8 to 10px pill bars on a Hairline track; weekly bars with a dashed outline when a week is incomplete. SVG text uses the system stack.

### Ajedrez by period
`/chess` opens on one period selector (30 días, 90 días, 1 año, Todo; segmented control) over four blocks fed by a single weekly request: ELO with its change and a line (one reading is a sentence, not a chart), strengths and weaknesses, colour with openings and long games, and the player profile (collapsed). Strengths and weaknesses are divergent bars around the period's own average: the bar repeats what the text already says (+7 pts · 70 % · 30 partidas), so the list is its own data table. A point is called strong or weak only when its 95 % Wilson interval sits wholly on one side of the period average; the rest stay in their block unlabelled. Rows under 8 games are dimmed and say "pocas partidas" and are never ranked. Win/loss fills are the existing Verdict tokens. The games list, filters, viewer, review banner and CSV live in `/chess/partidas`.

## Do's and Don'ts

### Do:
- **Do** take colours, radii and sizes from the `:root` tokens; add a token before adding a literal.
- **Do** keep 3:1 contrast on field and ghost-button borders and 44px targets on phones.
- **Do** put the observation window beside every figure and show unknown as unknown, never zero.
- **Do** honour `prefers-reduced-motion` and keep focus rings visible (2px Link).
- **Do** lead a surface with status, then evidence, then detail; show the age of data when it is not today's.
- **Do** use native elements (`dialog`, `details`, `button`, `a`) before custom widgets.
- **Do** let the verdict lead: when it says "Pocos datos" or "Estable" the figure steps back (16px, muted) so a number never outweighs its evidence.

### Don't:
- **Don't** add a light theme, web fonts or decorative gradients.
- **Don't** add shadows at rest or glows.
- **Don't** put a thick coloured left or right border on a card or note (`.loss-note`, `.hl` are legacy).
- **Don't** add streaks, loss framing, confetti or progress bars that exploit completion (PRODUCT.md principle 2).
- **Don't** introduce a new status colour outside the Verdict triples.
- **Don't** add inline `style="..."` attributes (none remain; only dynamic `[style.x]` bindings) or `!important` rules (zero remain; layout, spacing, and mobile type floor use `:root` tokens and normal-specificity selectors).
