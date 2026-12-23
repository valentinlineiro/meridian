// OpenAPI 3.1 contract of /api/v1 (served at GET /api/v1/openapi.json). Keep in step with v1.ts; tests/apiV1.test.ts checks every path exists.
import { GAME_KEYS } from "../slices/linkedin-games/domain/LinkedinGames.ts";
const ref = (n: string) => ({ $ref: `#/components/schemas/${n}` });
const json = (schema: object, description = "OK") => ({ description, content: { "application/json": { schema } } });
const err = (description: string) => ({ description, content: { "application/json": { schema: ref("Error") } } });
const dateParam = (name: string) => ({ name, in: "query", required: false, schema: { type: "string", format: "date" } });
const nullable = (type: string) => ({ type: [type, "null"] });
const obj = (properties: Record<string, object>, required = Object.keys(properties)) => ({ type: "object", properties, required });
const errors = { "400": err("Invalid input"), "401": err("Missing or wrong token"), "404": err("Not found"), "500": err("Internal error") };

export const OPENAPI = {
  openapi: "3.1.0",
  info: { title: "Meridian API", version: "1", description: "Machine API. Seconds are numbers, percentages 0-100, dates ISO 8601. ratio = seconds / the day's published average (below 1 = faster than the day); it separates a hard puzzle from a bad day. beat_daily_avg_pct and vs_daily_avg_pct: positive = faster than that day's published average." },
  servers: [{ url: "/api/v1" }],
  security: [{ bearer: [] }],
  paths: {
    "/health": { get: { summary: "Liveness; no auth", security: [], responses: { "200": json(obj({ ok: { type: "boolean" }, version: { type: "string" }, synced_at: nullable("string") })) } } },
    "/openapi.json": { get: { summary: "This document; no auth", security: [], responses: { "200": { description: "OpenAPI 3.1" } } } },
    "/overview": { get: { summary: "Snapshot of the day: chess, languages, games, and pinpoint (today's, or null)", responses: { "200": json(ref("Overview")), ...errors } } },
    "/games": { get: { summary: "Per-game summary. Time games are in games; pinpoint (scored by guesses) is apart, null until first recorded", responses: { "200": json(obj({ as_of: { type: "string", format: "date" }, games: { type: "array", items: ref("GameSummary") }, pinpoint: { type: ["object", "null"], properties: { plays: { type: "integer" }, last: ref("PinpointPlay") } } })), ...errors } } },
    "/games/{game}/history": {
      get: {
        summary: "Daily series of one game. For pinpoint the series holds PinpointPlay and there is no summary.", parameters: [{ name: "game", in: "path", required: true, schema: { type: "string", enum: [...GAME_KEYS] } }, dateParam("from"), dateParam("to")],
        responses: { "200": json(obj({ game: { type: "string" }, from: nullable("string"), to: nullable("string"), count: { type: "integer" }, series: { type: "array", items: { anyOf: [ref("Play"), ref("PinpointPlay")] } } })), ...errors },
      },
    },
    "/games/results": {
      post: {
        summary: "Record a result. Time games send seconds; pinpoint sends guesses (1-5) and lost (needs guesses 5; omitted with guesses 5 keeps a stored loss), never seconds. Idempotent per (game, date): repeating updates, never duplicates. 201 first time, 200 after.", security: [{ bearerWrite: [] }],
        requestBody: { required: true, content: { "application/json": { schema: obj({ game: { type: "string", enum: [...GAME_KEYS] }, date: { type: "string", format: "date" }, seconds: { type: "integer", minimum: 0, maximum: 5999 }, daily_avg_seconds: nullable("integer"), guesses: { type: "integer", minimum: 1, maximum: 5 }, lost: { type: "boolean" }, daily_avg_guesses: nullable("number"), number: nullable("integer"), tz: { type: "string" } }, ["game", "date"]) } } },
        responses: { "200": json({ anyOf: [ref("Play"), ref("PinpointPlay")] }, "Already recorded or updated"), "201": json({ anyOf: [ref("Play"), ref("PinpointPlay")] }, "Created"), ...errors },
      },
    },
    "/chess": { get: { summary: "Current ELO and results", responses: { "200": json(ref("Chess")), ...errors } } },
    "/chess/history": {
      get: {
        summary: "ELO series, oldest first, paged by cursor", parameters: [dateParam("from"), dateParam("to"), { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 2000, default: 500 } }, { name: "cursor", in: "query", schema: { type: "string" } }],
        responses: { "200": json(obj({ from: nullable("string"), to: nullable("string"), count: { type: "integer" }, next_cursor: nullable("string"), series: { type: "array", items: obj({ observed_at: { type: "string" }, elo: { type: "number" } }) } })), ...errors },
      },
    },
    "/chess/games": {
      get: {
        summary: "Raw games, oldest first, paged by cursor. Duolingo's chess has no time control, rated flag or platform (pvpMatchType is always normal); most opponents are bots. elo_after, elo_before, is_hard_match and predicted_elo have no source today: the collector's hydrated details never carry eloAfter, match flags or predictedEloAfterResult, so they are always null (checked in production, 2026-12-16). Do not build on them.",
        parameters: [dateParam("from"), dateParam("to"), { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 1000, default: 200 } }, { name: "cursor", in: "query", schema: { type: "string" } }],
        responses: { "200": json(obj({ from: nullable("string"), to: nullable("string"), count: { type: "integer" }, next_cursor: nullable("string"), synced_at: nullable("string"), games: { type: "array", items: ref("ChessGame") } })), ...errors },
      },
    },
    "/languages/courses/daily": { get: { summary: "XP gained per course (language) and day, derived from snapshots (default last 90 days, max 366). xp_gained of a day after a sync gap holds the whole gap: see from_date. No unit or CEFR progress here.", parameters: [dateParam("from"), dateParam("to")], responses: { "200": json({ type: "object" }), ...errors } } },
    "/chess/summary": { get: { summary: "Breakdowns by colour, end condition, opponent ELO band (expected vs real, using the CURRENT ELO as the own rating) and opening (min n). Every group carries n.", responses: { "200": json({ type: "object" }), ...errors } } },
    "/languages/daily": {
      get: {
        summary: "Daily Duolingo activity (XP, sessions, seconds, streak flags). Missing dates are gaps, not zeros. No per-language split, precision or review/new mix is stored.",
        parameters: [dateParam("from"), dateParam("to")], responses: { "200": json({ type: "object" }), ...errors },
      },
    },
    "/sync": { post: { summary: "Start a Duolingo sync run (the private collector). Write token. 409 if one is already running; poll /sync/status?runId and /health synced_at.", security: [{ bearerWrite: [] }], responses: { "200": json({ type: "object" }, "Run started: contains runId"), "409": err("Already running"), "502": err("Collector unreachable"), "503": err("Sync not configured"), ...errors } } },
    "/sync/status": { get: { summary: "Status of a sync run", parameters: [{ name: "runId", in: "query", required: true, schema: { type: "integer" } }], responses: { "200": json({ type: "object" }), "503": err("Sync not configured"), ...errors } } },
    "/freshness": { get: { summary: "Last sync per source (chess, languages, games), gap dates in the last 30 days, and which sources are stale (> 24 h; games: no result for yesterday or today)", responses: { "200": json({ type: "object" }), ...errors } } },
    "/pending": {
      get: {
        summary: "What is missing today in the player's timezone and which streaks are at risk. A game is at risk when it was played yesterday but not today. Duolingo is only as fresh as languages_synced_at. All nine tracked games are listed.",
        parameters: [{ name: "tz", in: "query", schema: { type: "string", examples: ["Europe/Madrid"] } }], responses: { "200": json({ type: "object" }), ...errors },
      },
    },
    "/export": { get: { summary: "Full raw dump: every game play (time games in games, pinpoint apart), chess game, ELO snapshot and Duolingo day", responses: { "200": json({ type: "object" }), ...errors } } },
    "/languages": { get: { summary: "Courses with level and last reading", responses: { "200": json(ref("Languages")), ...errors } } },
  },
  components: {
    securitySchemes: { bearer: { type: "http", scheme: "bearer", description: "MERIDIAN_API_TOKEN (or the write token)" }, bearerWrite: { type: "http", scheme: "bearer", description: "MERIDIAN_API_WRITE_TOKEN" } },
    schemas: {
      Error: obj({ error: obj({ code: { type: "string" }, message: { type: "string" } }) }),
      PinpointPlay: obj({ game: { type: "string" }, date: { type: "string", format: "date" }, guesses: { type: "integer" }, lost: { type: "boolean" }, daily_avg_guesses: nullable("number"), number: nullable("integer") }, ["date", "guesses", "lost", "daily_avg_guesses", "number"]),
      Play: obj({ game: { type: "string" }, date: { type: "string", format: "date" }, seconds: { type: "number" }, daily_avg_seconds: nullable("number"), avg_captured_at: nullable("string"), avg_comparable: nullable("number"), number: nullable("integer"), ratio: nullable("number"), vs_daily_avg_pct: nullable("number") }, ["date", "seconds", "daily_avg_seconds", "number"]),
      Spread: obj({ n: { type: "integer" }, mean: nullable("number"), median: nullable("number"), p25: nullable("number"), p75: nullable("number"), std: nullable("number"), min: nullable("number"), max: nullable("number") }),
      Window: obj({ seconds: ref("Spread"), ratio: ref("Spread") }),
      ChessGame: obj({ match_id: { type: "string" }, played_at: nullable("string"), color: nullable("string"), result: { type: "string", enum: ["win", "loss", "draw", "unknown"] }, opponent_elo: nullable("integer"), opponent_type: nullable("string"), end_condition: nullable("string"), opening: nullable("string"), plies: nullable("integer"), elo_after: nullable("integer"), elo_before: nullable("integer"), is_hard_match: nullable("boolean"), predicted_elo: { type: ["object", "null"] } }),
      GameSummary: obj({
        game: { type: "string" }, plays: { type: "integer" }, first_date: { type: "string", format: "date" }, beat_daily_avg_pct: nullable("number"), best_seconds: { type: "number" },
        avg_seconds: obj({ all: nullable("number"), last_30d: nullable("number"), last_90d: nullable("number") }), median_seconds: { type: "number" },
        windows: obj({ all: ref("Window"), last_30d: ref("Window"), last_90d: ref("Window") }),
        best_ratio: { type: ["object", "null"] }, worst_ratio: { type: ["object", "null"] },
        beat_streak: obj({ current: { type: "integer" }, max: { type: "integer" } }), trend: nullable("string"), last: ref("Play"),
      }),
      Chess: obj({
        elo: nullable("number"), elo_observed_at: nullable("string"), elo_delta_7d: nullable("number"), games: { type: "integer" }, wins: { type: "integer" }, losses: { type: "integer" }, draws: { type: "integer" }, win_rate_pct: nullable("number"),
        current_streak: obj({ kind: nullable("string"), length: { type: "integer" } }), recent: obj({ games: { type: "integer" }, wins: { type: "integer" }, losses: { type: "integer" }, draws: { type: "integer" }, win_rate_pct: nullable("number") }),
      }),
      Languages: obj({
        source: { type: "string" }, total_xp: nullable("integer"), streak: nullable("integer"), observed_at: nullable("string"), current_course_id: nullable("string"),
        languages: { type: "array", items: obj({ course_id: { type: "string" }, language: nullable("string"), level: nullable("string"), xp: nullable("integer"), last_reading: { type: "string" } }) },
      }),
      Overview: obj({
        date: { type: "string", format: "date" },
        chess: obj({ elo: nullable("number"), elo_delta_7d: nullable("number"), games: { type: "integer" }, win_rate_pct: nullable("number"), recent: { type: "object" } }),
        languages: obj({ language: nullable("string"), level: nullable("string"), streak: nullable("integer") }),
        games: { type: "array", items: obj({ game: { type: "string" }, today: { type: ["object", "null"] }, avg_seconds: nullable("number"), trend: nullable("string"), beat_streak: { type: "integer" } }) },
        pinpoint: { anyOf: [ref("PinpointPlay"), { type: "null" }] },
      }),
    },
  },
} as const;
