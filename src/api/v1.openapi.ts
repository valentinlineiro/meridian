// OpenAPI 3.1 contract of /api/v1 (served at GET /api/v1/openapi.json). Keep in step with v1.ts; tests/apiV1.test.ts checks every path exists.
const ref = (n: string) => ({ $ref: `#/components/schemas/${n}` });
const json = (schema: object, description = "OK") => ({ description, content: { "application/json": { schema } } });
const err = (description: string) => ({ description, content: { "application/json": { schema: ref("Error") } } });
const dateParam = (name: string) => ({ name, in: "query", required: false, schema: { type: "string", format: "date" } });
const nullable = (type: string) => ({ type: [type, "null"] });
const obj = (properties: Record<string, object>, required = Object.keys(properties)) => ({ type: "object", properties, required });
const errors = { "400": err("Invalid input"), "401": err("Missing or wrong token"), "404": err("Not found"), "500": err("Internal error") };

export const OPENAPI = {
  openapi: "3.1.0",
  info: { title: "Meridian API", version: "1", description: "Machine API. Seconds are numbers, percentages 0-100, dates ISO 8601. beat_daily_avg_pct and vs_daily_avg_pct: positive = faster than that day's published average." },
  servers: [{ url: "/api/v1" }],
  security: [{ bearer: [] }],
  paths: {
    "/health": { get: { summary: "Liveness; no auth", security: [], responses: { "200": json(obj({ ok: { type: "boolean" }, version: { type: "string" }, synced_at: nullable("string") })) } } },
    "/openapi.json": { get: { summary: "This document; no auth", security: [], responses: { "200": { description: "OpenAPI 3.1" } } } },
    "/overview": { get: { summary: "Snapshot of the day: chess, languages, games", responses: { "200": json(ref("Overview")), ...errors } } },
    "/games": { get: { summary: "Per-game summary", responses: { "200": json(obj({ as_of: { type: "string", format: "date" }, games: { type: "array", items: ref("GameSummary") } })), ...errors } } },
    "/games/{game}/history": {
      get: {
        summary: "Daily series of one game", parameters: [{ name: "game", in: "path", required: true, schema: { type: "string", enum: ["wend", "tango", "zip", "patches", "mini_sudoku", "queens"] } }, dateParam("from"), dateParam("to")],
        responses: { "200": json(obj({ game: { type: "string" }, from: nullable("string"), to: nullable("string"), count: { type: "integer" }, series: { type: "array", items: ref("Play") } })), ...errors },
      },
    },
    "/games/results": {
      post: {
        summary: "Record a result. Idempotent per (game, date): repeating updates, never duplicates. 201 first time, 200 after.", security: [{ bearerWrite: [] }],
        requestBody: { required: true, content: { "application/json": { schema: obj({ game: { type: "string" }, date: { type: "string", format: "date" }, seconds: { type: "integer", minimum: 0, maximum: 5999 }, daily_avg_seconds: nullable("integer"), number: nullable("integer"), tz: { type: "string" } }, ["game", "date", "seconds"]) } } },
        responses: { "200": json(ref("Play"), "Already recorded or updated"), "201": json(ref("Play"), "Created"), ...errors },
      },
    },
    "/chess": { get: { summary: "Current ELO and results", responses: { "200": json(ref("Chess")), ...errors } } },
    "/chess/history": {
      get: {
        summary: "ELO series, oldest first, paged by cursor", parameters: [dateParam("from"), dateParam("to"), { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 2000, default: 500 } }, { name: "cursor", in: "query", schema: { type: "string" } }],
        responses: { "200": json(obj({ from: nullable("string"), to: nullable("string"), count: { type: "integer" }, next_cursor: nullable("string"), series: { type: "array", items: obj({ observed_at: { type: "string" }, elo: { type: "number" } }) } })), ...errors },
      },
    },
    "/languages": { get: { summary: "Courses with level and last reading", responses: { "200": json(ref("Languages")), ...errors } } },
  },
  components: {
    securitySchemes: { bearer: { type: "http", scheme: "bearer", description: "MERIDIAN_API_TOKEN (or the write token)" }, bearerWrite: { type: "http", scheme: "bearer", description: "MERIDIAN_API_WRITE_TOKEN" } },
    schemas: {
      Error: obj({ error: obj({ code: { type: "string" }, message: { type: "string" } }) }),
      Play: obj({ game: { type: "string" }, date: { type: "string", format: "date" }, seconds: { type: "number" }, daily_avg_seconds: nullable("number"), number: nullable("integer"), vs_daily_avg_pct: nullable("number") }, ["date", "seconds", "daily_avg_seconds", "number"]),
      GameSummary: obj({
        game: { type: "string" }, plays: { type: "integer" }, beat_daily_avg_pct: nullable("number"), best_seconds: { type: "number" },
        avg_seconds: obj({ all: nullable("number"), last_30d: nullable("number"), last_90d: nullable("number") }), median_seconds: { type: "number" },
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
      }),
    },
  },
} as const;
