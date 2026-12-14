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

<!-- impeccable:design-map -->
Name: Meridian
Colors: bg #0e141c, surface #131f33, sunken #0d1b2a, hover #16263c, selected #1c2d42, selected-line #38577a, line #1e2e44, line-strong #2a3d56, line-ui #5b7699, text #e6edf3, text-2 #c8d7ea, muted #8ea0b8, accent #1f6feb (+17 more in the frontmatter)
Fonts: system-ui (display, headline, title, body, label)
Type sizes: display 26px, headline 20px, title 14px, body 13px, label 11px
Spacing: xs 6px, sm 8px, md 12px, lg 16px, xl 24px
Radius: sm 4px, md 8px, lg 12px, pill 999px
North Star: "The Lab Notebook"
Rules:
- The Verdict Vocabulary Rule. Win, loss, draw and warning each own one triple (ground, line, text).
- The Evidence Colour Rule. Colour marks a finding's verdict, not its category.
- The Tabular Figures Rule. Numbers that line up in columns or compare across rows use `font-variant-numeric: tabular-nums`.
- The Flat-At-Rest Rule. Surfaces carry no shadow at rest.
Don't:
- Don't add a light theme, web fonts or decorative gradients.
- Don't add shadows at rest or glows.
- Don't put a thick coloured left or right border on a card or note (`.loss-note`, `.hl` are legacy).
- Don't add streaks, loss framing, confetti or progress bars that exploit completion (PRODUCT.md principle 2).
- Don't introduce a new status colour outside the Verdict triples.
- Don't add inline `style="..."` attributes (none remain; only dynamic `[style.x]` bindings) or `!important` utility classes (legacy `u-*` utilities are retired in favour of named classes and token-backed non-`!important` layout/spacing/type helpers).
Do:
- Do take colours, radii and sizes from the `:root` tokens; add a token before adding a literal.
- Do keep 3:1 contrast on field and ghost-button borders and 44px targets on phones.
- Do put the observation window beside every figure and show unknown as unknown, never zero.
- Do honour `prefers-reduced-motion` and keep focus rings visible (2px Link).
- Do lead a surface with status, then evidence, then detail; show the age of data when it is not today's.
- Do use native elements (`dialog`, `details`, `button`, `a`) before custom widgets.
- Do let the verdict lead: when it says "Pocos datos" or "Estable" the figure steps back (16px, muted) so a number never outweighs its evidence.
Components (11): Buttons, Pills and chips, Navigation, Register sheet, Segmented control, Idiomas layout classes, Disclosure, Bottom sheet ("Más"), Chess board (signature), Bars and charts, Ajedrez by period
Full: .impeccable/design-full.md (read a section when you need its detail)
