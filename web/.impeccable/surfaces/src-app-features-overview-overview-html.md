---
version: 1
slug: "src-app-features-overview-overview-html"
primary_target: "src/app/features/overview/overview.html"
related_targets: ["src/app/features/chess/chess.html","src/app/features/languages/languages.html","src/app/features/games/games.html","src/app/features/changes/changes.ts"]
---

# Surface Brief: Meridian Web App Redesign

- **Scope:** All five primary surfaces (`Hoy`, `Ajedrez`, `Idiomas`, `Games`, `Qué cambió`) and the shared app shell (`Shell`, `SideNav`, `TabBar`, `styles.css`).
- **Mode:** `operate`
- **Audience:** The owner/builder checking personal chess, language, and daily LinkedIn Games records on a phone outdoors in short sittings (Spanish UI).
- **Job:** Glance at current chess ELO and recent games, language activity, and today's Games status in one mobile viewport; log or edit today's Games in one tap; browse chess games and courses without statistical noise.
- **Constraints:** Preserve real API data, Spanish copy, WCAG 2.2 AA contrast (≥4.5:1 body, ≥3:1 borders), 44px mobile touch targets, `prefers-reduced-motion`, tabular numerals, no streaks or gamification. Cut statistical disclaimers, help boxes, weekday loss heatmaps, deep breakdown tables, epistemic verdict jargon, and nested expandable sections.

## Direction contract

- **THESIS:** Meridian is a crisp, daylight-legible personal logbook that strips away statistical disclaimers, nested drawers, and dark-navy dashboard clutter so every screen answers "where do I stand today?" in two seconds.
- **OWN-WORLD:** Jet-Age Ticket Wallet (`vernacular-ephemera-jet-age-ticket-wallet`) translated into an Operate web app: matte Stock White (`#F2F2F0`) ground, Coupon White (`#FFFFFF`) work surfaces, committed Carrier Navy (`#0D1B3D`) shell (header, desktop rail, mobile tab bar) and hairline rules, Carbon Purple (`#4B2E83`) active/recorded tabular accents, and Jet Red (`#D7262D`) reserved strictly for the primary daily action (`Registrar Games`), active nav indicator, and pending/error alerts; `Barlow` UI sans and `Barlow Condensed` display/figures with `tabular-nums`.
- **STORY:** The owner opens `Hoy` outdoors on a phone, sees Chess ELO + recent results, 7-day Idiomas XP, and today's Games at a glance with zero prose clutter, taps the Jet Red `Registrar Games` button to log today's times in one sitting, or jumps via the Carrier Navy tab bar to review chess matches, courses, or recent activity.
- **FIRST VIEWPORT:** Carrier Navy top header (`Meridian` + date), followed on Stock White by the `Hoy` title and Jet Red `Registrar Games` primary CTA, then three hairline-ruled Coupon White strips for `Ajedrez`, `Idiomas`, and `Games` (primary figure, concise secondary context, direct link), anchored by the Carrier Navy 5-tab bottom bar on mobile (or Carrier Navy left rail on desktop).
- **FORM:** Talonario (`vernacular-ephemera-jet-age-ticket-wallet`, competitive challenger chosen over assigned Estación #3), `seed:f1a74df348fc1193`.
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
