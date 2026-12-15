---
name: Meridian
description: Personal longitudinal analytics in the Talonario jet-age ticket wallet system, Spanish, phone first.
world: "vernacular-ephemera-jet-age-ticket-wallet"
colors:
  stock-white: "#f2f2f0"
  coupon-white: "#ffffff"
  paper-sunken: "#eaeae6"
  coupon-hover: "#f5f7fb"
  coupon-selected: "#e8eef8"
  carrier-navy: "#0d1b3d"
  carrier-navy-lift: "#162954"
  carrier-navy-rule: "#243b6e"
  carrier-slate: "#b7c4dc"
  ink-secondary: "#243452"
  ink-muted: "#4b5b76"
  ink-muted-bright: "#3b4b66"
  hairline: "#d2d8e2"
  border-ui: "#5a6d8c"
  jet-red: "#d7262d"
  jet-red-deep: "#b61d23"
  jet-red-tint: "#fdebec"
  carbon-purple: "#4b2e83"
  route-blue: "#22407a"
  verdict-win: "#157347"
  verdict-win-bg: "#e6f6ee"
  verdict-win-line: "#7bc99f"
  verdict-win-fg: "#0f5132"
  verdict-loss: "#c82333"
  verdict-loss-line: "#eda3a9"
  verdict-loss-fg: "#9f1b26"
  verdict-draw: "#64748b"
  verdict-draw-bg: "#eef1f6"
  verdict-draw-line: "#c2ccda"
  verdict-draw-fg: "#334155"
  verdict-warn: "#9a5b00"
  verdict-warn-bg: "#fef6e4"
  verdict-warn-line: "#e2ba60"
  verdict-warn-fg: "#7a4700"
  verdict-orange: "#b85c00"
  board-dark: "#5d7aa0"
typography:
  display:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "36px"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "tnum"
  headline:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "32px"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "0.01em"
  title:
    fontFamily: "Barlow, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "15px"
    fontWeight: 700
    lineHeight: 1.45
  body:
    fontFamily: "Barlow, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Barlow, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "11px"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "0.07em"
rounded:
  sm: "2px"
  md: "2px"
  lg: "2px"
  pill: "2px"
spacing:
  xs: "6px"
  sm: "8px"
  md: "14px"
  lg: "18px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.jet-red}"
    textColor: "{colors.coupon-white}"
    rounded: "{rounded.md}"
    padding: "9px 16px"
  button-primary-hover:
    backgroundColor: "{colors.jet-red-deep}"
  button-ghost:
    backgroundColor: "{colors.coupon-white}"
    textColor: "{colors.carrier-navy}"
    rounded: "{rounded.md}"
    padding: "9px 16px"
  button-ghost-hover:
    backgroundColor: "{colors.coupon-hover}"
  card:
    backgroundColor: "{colors.coupon-white}"
    textColor: "{colors.carrier-navy}"
    rounded: "{rounded.lg}"
    padding: "18px"
  input:
    backgroundColor: "{colors.coupon-white}"
    textColor: "{colors.carrier-navy}"
    rounded: "{rounded.md}"
    padding: "8px 10px"
  pill:
    backgroundColor: "{colors.paper-sunken}"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
  shell-nav:
    backgroundColor: "{colors.carrier-navy}"
    textColor: "{colors.coupon-white}"
    rounded: "{rounded.lg}"
    padding: "14px 10px"
---

# Design System: Meridian

## Overview

**Creative North Star: "Talonario"**

Meridian is built as a Jet-Age Ticket Wallet (`vernacular-ephemera-jet-age-ticket-wallet`): a daylight-legible personal logbook that reads like a stack of printed flight coupons bound in a dark navy carrier jacket. Every surface is designed to answer "where do I stand today?" in two seconds on a phone outdoors, replacing dark dashboard chrome, nested drawers, and statistical prose with crisp hairline-ruled paper coupons, stamped verdict tags, and tabular numerals.

The system rejects soft SaaS gradients, ambient drop shadows, rounded pill badges, and decorative gamification. Structure comes from ink contrast, 2px Carrier Navy top rules, dashed perforation footer dividers, `///` Jet Red triple-slash section prefixes, and 45-degree chamfered primary actions.

**Key Characteristics:**
- Matte Stock White (`#f2f2f0`) ground with crisp Coupon White (`#ffffff`) work surfaces and a committed Carrier Navy (`#0d1b3d`) shell.
- Carbon Purple (`#4b2e83`) for recorded tabular figures, active inputs, text selection, and keyboard focus rings.
- Jet Red (`#d7262d`) reserved strictly for the primary daily action, active navigation indicators, `///` section prefixes, and pending/error cues.
- Self-hosted `Barlow` UI sans paired with `Barlow Condensed` uppercase display headers and `tabular-nums` figures.
- Flat-at-rest 2px squared coupon geometry with 45-degree chamfered primary CTAs and dashed perforation dividers.

## Colors

High-contrast daylight paper-and-ink palette anchored by a dark Carrier Navy shell, Carbon Purple numeric ink, and disciplined Jet Red action accents.

### Primary
- **Carrier Navy** (`#0d1b3d`, `--shell-bg`, `--text`, `--line-strong`): Persistent shell chrome (sticky header, desktop rail, mobile tab bar), primary body ink, 2px structural top rules, and active segmented controls.
- **Carrier Navy Lift** (`#162954`, `--shell-surface`): Hover and active background inside the Carrier Navy shell and tab bar.
- **Carrier Navy Rule** (`#243b6e`, `--shell-line`): Hairline dividers and ghost button borders inside the Carrier Navy shell.
- **Carrier Slate** (`#b7c4dc`, `--shell-muted`): Secondary labels, dates, and inactive navigation items on Carrier Navy.

### Secondary
- **Carbon Purple** (`#4b2e83`, `--carbon`): Recorded numeric readouts (KPIs, `Hoy` hero figures, Games times, Idiomas level), text selection background, and 2px keyboard focus rings.
- **Route Blue** (`#22407a`, `--link`): Inline links, coupon footer navigation links (`.hc-go`), and expandable disclosure triggers.

### Tertiary
- **Jet Red** (`#d7262d`, `--accent`): Primary CTA fill (`.btn-p`), header carrier stripe (3px bottom border), skewed brand mark, active rail item fill, active mobile tab top bar, `///` section prefixes, and pending Games cues (`.gt-todo`).
- **Jet Red Deep** (`#b61d23`, `--accent-hover`): Hover state for primary CTA buttons.
- **Jet Red Tint** (`#fdebec`, `--accent-bg`, `--loss-bg`): Soft red tint for loss stamps and error banners.

### Neutral
- **Stock White** (`#f2f2f0`, `--bg`): Matte page canvas (`body`) behind all coupons and stub page headers.
- **Coupon White** (`#ffffff`, `--surface`, `--shell-text`, `--on-accent`): Primary card, table, dialog, and input background; also ink on Carrier Navy and Jet Red.
- **Paper Sunken** (`#eaeae6`, `--sunken`): Track fills for bars, skeletons, default pill fills, and secondary inset containers (`.lgreg-date`, `.observed-dim`).
- **Coupon Hover** (`#f5f7fb`, `--hover`): Interactive row, card, and ghost-button hover fill.
- **Coupon Selected** (`#e8eef8`, `--selected`): Selected table rows, active filter focus, and post-save row highlight.
- **Ink Secondary** (`#243452`, `--text-2`): Secondary headings, summary text, and table row headers.
- **Ink Muted** (`#4b5b76`, `--muted`) and **Ink Muted Bright** (`#3b4b66`, `--muted-bright`): Metadata, captions, and table column headers (`--muted-bright` raises contrast on `app-chess` and `app-overview`).
- **Hairline** (`#d2d8e2`, `--line`): 1px coupon borders, row dividers, and dashed perforation footers.
- **Border UI** (`#5a6d8c`, `--line-ui`): 3:1+ contrast borders for text inputs, ghost buttons, empty-state dashed frames, and scrollbars.
- **Verdict Triples & Board**: Win (`#e6f6ee` / `#7bc99f` / `#0f5132`, bar `#157347`), Loss (`#fdebec` / `#eda3a9` / `#9f1b26`, bar `#c82333`), Draw (`#eef1f6` / `#c2ccda` / `#334155`, bar `#64748b`), Warning (`#fef6e4` / `#e2ba60` / `#7a4700`, bar `#9a5b00`), Orange (`#b85c00`, error/slow bars), and Chess Board Dark (`#5d7aa0`, paired with `#eef1f6` light squares and `#0d1b3d` pieces).

### Named Rules
- **The Verdict Vocabulary Rule.** Win, loss, draw, and warning each own one ground/line/text triple; never invent ad-hoc status colors outside these triples.
- **The Carbon Ink Rule.** Recorded figures and keyboard focus rings belong to Carbon Purple (`#4b2e83`), separating measured data from structural Carrier Navy ink and Jet Red actions.
- **The Jet Red Discipline Rule.** Reserve Jet Red (`#d7262d`) strictly for the primary action, active navigation indicator, `///` section prefixes, and pending/error cues so it never dilutes into decoration.

## Typography

**Display & Numeric Font:** Self-hosted `Barlow Condensed` (400, 700; fallback `Barlow, system-ui, sans-serif`) for uppercase page titles, brand wordmark, header date, and large tabular metrics.

**Body & UI Font:** Self-hosted `Barlow` (400, 700; fallback `system-ui, -apple-system, Segoe UI, Roboto, sans-serif`) for legible daylight reading, dense tables, forms, and uppercase tracked section labels.

### Hierarchy
- **Display** (`Barlow Condensed`, 700, 36px `--fs-display`, line-height 1, `tabular-nums`; 40px on `.hc-big` and `.gr-fig`, 56px on `.lv-big`): Primary numeric readouts on KPIs, `Hoy` strips, Games reports, and Idiomas level.
- **Headline** (`Barlow Condensed`, 700, 32px, line-height 1.05, tracking 0.01em, uppercase): Page titles (`.content h1`, `.page-title`); brand mark uses 22px with 0.12em tracking.
- **Title** (`Barlow`, 700, 15px `--fs-lg`, line-height 1.45): Card subheadings (`.card h3`), course rows, and mobile game rivals.
- **Body** (`Barlow`, 400, 14px `--fs-md`, line-height 1.45; `max-width: 65ch` on prose): Default copy, table cells, inputs (17px `--fs-xl` on mobile `<=760px` to prevent zoom), and ledger rows.
- **Label** (`Barlow`, 700, 11px `--fs-xs`, bumped to 12px on `<=760px`, tracking 0.06em–0.1em, uppercase): Card `h2` section headers (`12px`, `0.08em`), KPI labels, table headers, side-rail group headers, and stamped pills.

### Named Rules
- **The Tabular Figures Rule.** Every number that aligns in columns, compares across rows, or anchors a coupon readout uses `font-variant-numeric: tabular-nums`.

## Layout

Desktop uses a sticky Carrier Navy header (`padding: 12px 20px`) over a centered 1280px `.shell` grid (`212px minmax(0, 1fr)`, `28px` gap, `padding: 24px 20px 48px`) with a sticky left Carrier Navy rail (`.side`, `top: 76px`). Standalone routes use a centered `1120px` `main`.

- **Grids:** `Hoy` strips (`.hcs`) stack on mobile and expand to 3 equal columns at `>=1000px` (`14px` gap). KPI strips (`.kpis`) use 4 columns on desktop and 2 columns at `<=760px` (`12px` gap, `8px` at `<=480px`). Split panels (`.grid2`) collapse to 1 column at `<=860px`. Games cards (`.gcs`) and Games ledger rows (`.gt`) switch to 2 columns at `>=761px`.
- **Mobile (`<=760px`):** The side rail hides, header unsticks (`position: static`), bottom padding reserves `calc(84px + env(safe-area-inset-bottom))` for the fixed 5-tab Carrier Navy bottom bar, and interactive controls enforce a `44px` minimum touch target. Tables (`.tbl`, `.gstack`) collapse into stacked Coupon White cards at `<=700px` and `<=760px`.
- **Spacing Rhythm:** Built on `6px` (`xs`), `8px` (`sm`), `14px` (`md`), `18px` (card padding), and `24px` (shell top padding), with safe-area insets on `body`, `header`, `.side`, and `.tabbar`.

## Elevation & Depth

Surfaces are **flat at rest**—depth is communicated through tonal separation (Stock White `#f2f2f0` ground vs. Coupon White `#ffffff` surfaces vs. Carrier Navy `#0d1b3d` shell) and crisp 1px/2px ink rules rather than drop shadows.

**Shadow Vocabulary:**
- **Modal & Sheet Scrim (`--scrim`):** `rgba(13, 27, 61, 0.55)` backdrop behind the Games register dialog, mobile "Más" sheet, and chess viewer modal.
- **Sticky Column Edge (`--shadow-sticky`):** `2px 0 4px rgba(13, 27, 61, 0.1)` on the pinned first column of horizontally scrollable `.gtable` tables.
- **Scroll Overflow Fade (`--shadow-scroll`):** `rgba(13, 27, 61, 0.18)` 14px local-vs-scroll edge gradients on `.tblwrap` indicating horizontal overflow.
- **Sticky Chess Stage (`--shadow-stage`):** `0 8px 8px -8px rgba(13, 27, 61, 0.16)` under the sticky mobile chess board in the game viewer.

### Named Rules
- **The Flat-At-Rest Rule.** Cards, buttons, pills, and navigation rails carry zero drop shadow at rest; only scroll edges, sticky overlays, and modal scrims use navy-tinted depth cues.

## Shapes

Squared ticket-wallet geometry across every primitive—all radius tokens (`--r-sm`, `--r-md`, `--r-lg`, `--r-pill`) resolve to `2px`, with circles reserved strictly for status dots (`.dot`, `.lg-dot`).

- **45-Degree Chamfered Primary CTA:** `.btn-p` clips all four corners by `6px` using `clip-path: polygon(6px 0, calc(100% - 6px) 0, 100% 6px, 100% calc(100% - 6px), calc(100% - 6px) 100%, 6px 100%, 0 calc(100% - 6px), 0 6px)`.
- **2px Carrier Navy Top Rules:** Hero strips (`.hero-card`), `Hoy` coupon cards (`.hc`), table headers (`.tbl th`, `.gtable th`), and stub page headers (`.stub-head`) anchor their visual hierarchy with a decisive `2px solid #0d1b3d` rule (top corners square `0 0 2px 2px` on top-ruled cards).
- **Dashed Perforation Dividers:** Coupon footer links (`.hc-go`), sync bars (`.sync-bar`), and empty states (`.empty`) use `1px dashed` rules evoking tear-off ticket stubs.
- **Triple-Slash Prefixes & Skewed Brand Mark:** Major section headings (`.hc-h h2`, `.rate-title`, `#changesGamesHeading`) carry a Jet Red `///` prefix (`::before`), and the header brand mark is a `10px × 10px` Jet Red parallelogram (`skewX(-14deg)`).

## Components

### Buttons
Crisp uppercase controls (`12px`, weight 700, `0.05em` tracking, `9px 16px` padding, `2px` radius, `0.15s ease-out` color transitions).
- **Primary (`.btn-p`):** Jet Red (`#d7262d`) fill, Coupon White text, 6px 45-degree chamfered corners; hover shifts to Jet Red Deep (`#b61d23`); disabled drops to `opacity: 0.5`; focus-visible shows a `2px solid` Carbon Purple outline (`2px` offset).
- **Ghost (`.btn-g`):** Coupon White fill, Carrier Navy text, `1px solid` Border UI (`#5a6d8c`); hover fills Coupon Hover (`#f5f7fb`) with Carrier Navy border; inside `.side`, switches to Carrier Navy Lift (`#162954`) with Carrier Navy Rule border.
- **Pressed / Segmented (`.seg .btn`):** Compact `6px 10px` (`11px`) Coupon White tabs; `aria-pressed="true"` inverts to Carrier Navy fill with Coupon White text.

### Coupon Cards & Hero Strips
Flat Coupon White surfaces (`18px` padding, `14px` at `<=480px`) bounded by `1px solid` Hairline (`#d2d8e2`) and `2px` corners.
- **Hoy Strips (`.hc`) & Hero Cards (`.hero-card`):** Add a `2px solid` Carrier Navy top border (`border-radius: 0 0 2px 2px`). `Hoy` strips lead with a `///` Jet Red prefix on the uppercase `h2`, display a `40px` Carbon Purple `Barlow Condensed` figure (stepping back to `28px` muted in `.hc-weak`), and close with a dashed perforation `.hc-go` footer link. Hover fills Coupon Hover; focus-within highlights the border in Carbon Purple.

### Stamped Pills & Chips
Squared `2px` ticket stamps (`11px`, weight 700, `0.04em` tracking, `2px 8px` padding; interactive `button.pill` uses `4px 12px`, `min-height: 32px` on desktop and `44px` on mobile).
- Default uses Paper Sunken ground and Ink Secondary text; semantic states use the Verdict triples (`.pill-win`, `.pill-loss`, `.pill-draw`, `.pill-warn`), `.pill-selected` (Coupon Selected + Carrier Navy border), and `.pill-scope` (uppercase `0.06em` tracked metadata).

### Inputs & Register Dialog
Coupon White fields with `1px solid` Border UI (`#5a6d8c`, >=3:1 contrast), `2px` radius, `8px 10px` padding, and `14px` text (`17px` and `44px` min-height on mobile).
- Focus-visible applies a `2px solid` Carbon Purple outline and border; `aria-invalid="true"` switches the border to Verdict Loss (`#c82333`) with `.field-error` in `#9f1b26`.
- **Games Register (`.lgreg`):** Native `<dialog>` framed in `2px solid` Carrier Navy (`390px` right drawer on desktop, bottom sheet on mobile) with Carbon Purple `17px` bold numeric inputs, sticky action footer, and a `2.5s` Coupon Selected flash (`.gt-flash`, static under `prefers-reduced-motion`) on save.

### Carrier Navy Navigation Shell
- **Header (`header`):** Sticky Carrier Navy bar with a `3px solid` Jet Red bottom carrier stripe, skewed Jet Red `.brand-mark`, `22px` `Barlow Condensed` wordmark, and `14px` tabular Carrier Slate date.
- **Desktop Rail (`.side`):** Sticky `212px` Carrier Navy panel (`14px 10px` padding, `2px` radius); items hover to Carrier Navy Lift and activate in Jet Red fill with Coupon White text (`outline-color: var(--accent)` on focus-visible).
- **Mobile Tab Bar (`.tabbar`):** Fixed Carrier Navy 5-tab bottom bar (`58px` min-height plus safe area); active tab elevates to Carrier Navy Lift with a `3px solid` Jet Red top bar and Coupon White ink. Secondary routes open in a Coupon White bottom `.sheet` topped by a `2px solid` Carrier Navy rule.

### Chess Board Viewer (Signature)
Modal (`max-width: 760px`) pairing an 8×8 grid (`2px solid` Carrier Navy border, `#eef1f6` light squares, `#5d7aa0` dark squares, `#0d1b3d` pieces) with algebraic coordinates (`.co`), an inset `3px` Jet Red last-move frame (`.sq.mv`), and a scrollable move list where the active ply highlights in Carrier Navy and errors underline in `2px` Verdict Loss.

## Do's and Don'ts

### Do:
- **Do** pull every color, font size, and radius from `:root` tokens in `web/src/styles.css` before introducing any literal value.
- **Do** apply `font-variant-numeric: tabular-nums` to all KPIs, tables, timestamps, ELO ratings, and game durations.
- **Do** preserve `>=3:1` contrast on input and ghost-button borders (`--line-ui` `#5a6d8c`) and `44px` minimum touch targets at `<=760px`.
- **Do** keep recorded figures and focus rings in Carbon Purple (`#4b2e83`) and reserve Jet Red (`#d7262d`) for primary actions, active nav, `///` prefixes, and pending/error cues.
- **Do** honor `prefers-reduced-motion: reduce` by removing transitions and replacing animated flashes with static selection fills.
- **Do** use native HTML elements (`<dialog>`, `<details>`, `<button>`, `<a>`) with visible focus-visible outlines before custom widgets.

### Don't:
- **Don't** add ambient drop shadows, glows, or decorative gradients to cards, buttons, or navigation surfaces at rest.
- **Don't** use rounded pill radii (`999px`) or soft `12px` corners—every surface and stamp uses `2px` squared coupon geometry (or 6px 45-degree chamfers on `.btn-p`).
- **Don't** introduce status colors outside the four Verdict triples (win, loss, draw, warning) or revert to the retired dark-canvas theme.
- **Don't** add streak counters, loss-framing copy, confetti, or completion-exploiting progress bars.
- **Don't** use inline `style="..."` attributes or `!important` overrides where `:root` tokens and standard selectors apply.
