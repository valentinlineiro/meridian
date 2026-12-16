// src/api/v1.ts — machine API for agents (Muse): stable JSON, snake_case, seconds as numbers, percentages 0-100, ISO dates.
// Auth is a bearer token, never a cookie: MERIDIAN_API_TOKEN reads, MERIDIAN_API_WRITE_TOKEN also writes (unset = read-only).
// Errors are always { error: { code, message } }. Contract: GET /api/v1/openapi.json.
import { Hono } from "hono";
import type { Context } from "hono";
import { z } from "zod";
import type { Env } from "../types.ts";
import type { Container } from "../kernel/container.ts";
import { buildContainer } from "../composition/index.ts";
import { hasBearer } from "./bearer.ts";
import { internalErrorResponse, mapErrorToResponse } from "./errors.ts";
import { allMatches, recentBody, summaryBody } from "./stats.ts";
import { median } from "../analytics/median.ts";
import { createD1LanguageAdapter } from "../infrastructure/d1/d1LanguageAdapter.ts";
import { getLanguages } from "../application/getLanguages.ts";
import { InvalidCommandError, NotFoundError } from "../application/errors.ts";
import { DAY_RECORD_STORE, GET_DAY, OWNER_LOOKUP, RECORD_GAME_RESULT } from "../slices/linkedin-games/module.ts";
import { summarize, type Summary } from "../slices/linkedin-games/domain/GameStats.ts";
import { assertPlayDate } from "../slices/linkedin-games/domain/LinkedinGames.ts";
import { OPENAPI } from "./v1.openapi.ts";

type V1 = { Bindings: Env; Variables: { container: Container } };
export const v1 = new Hono<V1>();

const DAY_MS = 86_400_000;
const CHESS = "duolingo-chess";
const fail = (status: number, code: string, message: string, headers?: Record<string, string>) =>
  new Response(JSON.stringify({ error: { code, message } }), { status, headers: { "content-type": "application/json", ...headers } });
const ok = (c: Context<V1>, body: unknown, status: 200 | 201 = 200) => c.json(body, status);
const pct = (v: number | null | undefined) => (v == null ? null : Math.round(v * 1000) / 10);
const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
const mean = (xs: number[]) => (xs.length ? round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
const today = () => new Date().toISOString().slice(0, 10);
const shift = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

const date = (v: string | undefined, name: string) => {
  if (v === undefined) return undefined;
  try { return assertPlayDate(v); } catch { throw new InvalidCommandError(`${name} must be a calendar date YYYY-MM-DD`); }
};
const range = (c: Context<V1>) => {
  const from = date(c.req.query("from"), "from"), to = date(c.req.query("to"), "to");
  if (from && to && from > to) throw new InvalidCommandError("from must not be after to");
  return { from, to };
};

// ── errors and auth ──
v1.onError(async (e) => {
  const mapped = mapErrorToResponse(e);
  const res = mapped ?? internalErrorResponse(e);
  const b = (await res.clone().json().catch(() => ({}))) as { code?: string; error?: string };
  const retry = res.headers.get("Retry-After");
  return fail(res.status, b.code ?? (res.status === 500 ? "INTERNAL" : "ERROR"), b.error ?? "error", retry ? { "Retry-After": retry } : undefined);
});

v1.get("/health", async (c) => {
  const row = await c.env.DB.prepare("SELECT MAX(created_at) AS t FROM snapshots").first<{ t: string | null }>().catch(() => null);
  return ok(c, { ok: true, version: "1", synced_at: row?.t ?? null });
});

v1.get("/openapi.json", (c) => c.json(OPENAPI)); // public: describes the contract, holds no data

v1.use("*", async (c, next) => {
  const write = c.req.method !== "GET" && c.req.method !== "HEAD", req = c.req.raw;
  // the write token also reads; the read token never writes
  const allowed = write ? await hasBearer(req, c.env.MERIDIAN_API_WRITE_TOKEN) : (await hasBearer(req, c.env.MERIDIAN_API_TOKEN)) || (await hasBearer(req, c.env.MERIDIAN_API_WRITE_TOKEN));
  if (!allowed) return fail(401, "UNAUTHORIZED", write ? "a valid write token is required" : "a valid bearer token is required", { "WWW-Authenticate": "Bearer" });
  c.set("container", buildContainer(c.env));
  await next();
});

// ── games ──
interface Play { date: string; seconds: number; daily_avg_seconds: number | null; number: number | null }
const owner = async (c: Context<V1>) => {
  const email = c.env.ADMIN_EMAIL;
  const id = email ? await c.get("container").resolve(OWNER_LOOKUP).resolveOwnerId(email) : null;
  if (!id) throw new NotFoundError("no owner account");
  return id;
};
// One read of every day; per game the plays ascending by date.
const loadGames = async (c: Context<V1>) => {
  const days = await c.get("container").resolve(DAY_RECORD_STORE).all(await owner(c));
  const plays: Record<string, Play[]> = {};
  for (const d of days) for (const [game, e] of Object.entries(d.games)) {
    const g = e as { scoreSeconds?: unknown; avgSeconds?: unknown; number?: unknown } | null;
    if (typeof g?.scoreSeconds !== "number") continue;
    (plays[game] ??= []).push({ date: d.date, seconds: g.scoreSeconds, daily_avg_seconds: typeof g.avgSeconds === "number" ? g.avgSeconds : null, number: typeof g.number === "number" ? g.number : null });
  }
  return { plays, summary: summarize(days, today()) as Summary };
};
const lastDays = (p: Play[], n: number) => p.filter((x) => x.date > shift(today(), -n)).map((x) => x.seconds);
// Positive = faster than the day's average.
const vsAvgPct = (p: Play) => (p.daily_avg_seconds ? round(((p.daily_avg_seconds - p.seconds) / p.daily_avg_seconds) * 100) : null);

const gameBody = (game: string, p: Play[], s: Summary["games"][string] | undefined) => {
  const last = p[p.length - 1]!;
  return {
    game, plays: p.length,
    beat_daily_avg_pct: pct(s?.beatAvgRate), // share of days faster than that day's published average
    best_seconds: Math.min(...p.map((x) => x.seconds)),
    avg_seconds: { all: mean(p.map((x) => x.seconds)), last_30d: mean(lastDays(p, 30)), last_90d: mean(lastDays(p, 90)) },
    median_seconds: median(p.map((x) => x.seconds)),
    beat_streak: { current: s?.beatStreak.current ?? 0, max: s?.beatStreak.max ?? 0 }, // consecutive days faster than the day's average
    trend: s?.interpretation.label ?? null,
    last: { ...last, vs_daily_avg_pct: vsAvgPct(last) },
  };
};

v1.get("/games", async (c) => {
  const { plays, summary } = await loadGames(c);
  return ok(c, { as_of: today(), games: Object.entries(plays).map(([g, p]) => gameBody(g, p, summary.games[g])) });
});

v1.get("/games/:game/history", async (c) => {
  const { plays } = await loadGames(c);
  const p = plays[c.req.param("game")];
  if (!p) throw new NotFoundError(`no results for game "${c.req.param("game")}"`);
  const { from, to } = range(c);
  const rows = p.filter((x) => (!from || x.date >= from) && (!to || x.date <= to));
  return ok(c, { game: c.req.param("game"), from: from ?? null, to: to ?? null, count: rows.length, series: rows.map((x) => ({ ...x, vs_daily_avg_pct: vsAvgPct(x) })) });
});

const resultBody = z.object({
  game: z.string(), date: z.string(), seconds: z.number().int().min(0).max(5999),
  daily_avg_seconds: z.number().int().min(0).max(5999).nullish(), number: z.number().int().positive().nullish(), tz: z.string().max(64).optional(),
});
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// Idempotent per (game, date): the same body again changes nothing (200); a new (game, date) is 201.
v1.post("/games/results", async (c) => {
  const parsed = resultBody.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) throw new InvalidCommandError(parsed.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "));
  const b = parsed.data, k = c.get("container"), ownerEmail = c.env.ADMIN_EMAIL ?? "";
  const before = (await k.resolve(GET_DAY).execute({ ownerEmail, date: b.date })).games[b.game];
  const saved = await k.resolve(RECORD_GAME_RESULT).execute({
    ownerEmail, game: b.game, date: b.date, score: mmss(b.seconds), avg: b.daily_avg_seconds == null ? null : mmss(b.daily_avg_seconds), number: b.number, tz: b.tz,
  });
  const g = saved.games[b.game] as { scoreSeconds: number; avgSeconds?: number; number?: number | null };
  return ok(c, { game: b.game, date: saved.date, seconds: g.scoreSeconds, daily_avg_seconds: g.avgSeconds ?? null, number: g.number ?? null }, before ? 200 : 201);
});

// ── chess ──
const eloRows = async (db: D1Database) =>
  ((await db.prepare("SELECT created_at, elo FROM snapshots WHERE source = ? AND elo IS NOT NULL ORDER BY created_at DESC LIMIT 1").bind(CHESS).all<{ created_at: string; elo: number }>()).results ?? [])[0] ?? null;

const chessBody = async (db: D1Database) => {
  const [rows, latest, week] = await Promise.all([
    allMatches(db, null), eloRows(db),
    db.prepare("SELECT elo FROM snapshots WHERE source = ? AND elo IS NOT NULL AND created_at <= ? ORDER BY created_at DESC LIMIT 1").bind(CHESS, new Date(Date.now() - 7 * DAY_MS).toISOString()).first<{ elo: number }>(),
  ]);
  const s = summaryBody(rows, latest ? [latest] : []), r = recentBody(rows, 20);
  return {
    elo: latest?.elo ?? null, elo_observed_at: latest?.created_at ?? null, elo_delta_7d: latest && week ? round(latest.elo - week.elo) : null,
    games: s.games, wins: s.wins, losses: s.losses, draws: s.draws, win_rate_pct: pct(s.winRate),
    current_streak: { kind: s.currentStreakKind, length: s.currentStreak },
    recent: { games: r.games, wins: r.wins, losses: r.losses, draws: r.draws, win_rate_pct: pct(r.winRate) },
  };
};
v1.get("/chess", async (c) => ok(c, await chessBody(c.env.DB)));

v1.get("/chess/history", async (c) => {
  const { from, to } = range(c);
  const limit = Math.min(Math.max(Number(c.req.query("limit") ?? 500) || 500, 1), 2000), cursor = c.req.query("cursor") ?? "";
  const rows = ((await c.env.DB.prepare(
    "SELECT created_at, elo FROM snapshots WHERE source = ? AND elo IS NOT NULL AND created_at > ? AND substr(created_at,1,10) >= ? AND substr(created_at,1,10) <= ? ORDER BY created_at ASC LIMIT ?",
  ).bind(CHESS, cursor, from ?? "0000-00-00", to ?? "9999-99-99", limit + 1).all<{ created_at: string; elo: number }>()).results ?? []);
  const page = rows.slice(0, limit);
  return ok(c, { from: from ?? null, to: to ?? null, count: page.length, next_cursor: rows.length > limit ? page[page.length - 1]!.created_at : null, series: page.map((r) => ({ observed_at: r.created_at, elo: r.elo })) });
});

// ── languages ──
const languagesBody = async (db: D1Database) => {
  const l = await getLanguages(createD1LanguageAdapter(db));
  if (!l) return { source: "duolingo", total_xp: null, streak: null, observed_at: null, current_course_id: null, languages: [] };
  // level = the CEFR of the furthest section with completed units
  const secs = (await db.prepare("SELECT course_id, cefr_level, cefr_sublevel FROM course_sections WHERE user_id = ? AND completed_units > 0 ORDER BY section_index DESC").bind(l.userId).all<{ course_id: string; cefr_level: string | null; cefr_sublevel: number | null }>()).results ?? [];
  const level = new Map<string, string>();
  for (const s of secs) if (s.cefr_level && !level.has(s.course_id)) level.set(s.course_id, s.cefr_level);
  return {
    source: "duolingo", total_xp: l.totalXp, streak: l.streak, observed_at: l.updatedAt, current_course_id: l.currentCourseId,
    languages: l.courses.map((x) => ({ course_id: x.courseId, language: x.learningLanguage, level: level.get(x.courseId) ?? null, xp: x.xp, last_reading: x.lastSeenAt })),
  };
};
v1.get("/languages", async (c) => ok(c, await languagesBody(c.env.DB)));

// ── overview ──
v1.get("/overview", async (c) => {
  const [{ plays, summary }, chess, langs] = await Promise.all([loadGames(c), chessBody(c.env.DB), languagesBody(c.env.DB)]);
  const t = today();
  const cur = langs.languages.find((x) => x.course_id === langs.current_course_id) ?? null;
  return ok(c, {
    date: t,
    chess: { elo: chess.elo, elo_delta_7d: chess.elo_delta_7d, games: chess.games, win_rate_pct: chess.win_rate_pct, recent: chess.recent },
    languages: { language: cur?.language ?? null, level: cur?.level ?? null, streak: langs.streak },
    games: Object.entries(plays).map(([g, p]) => {
      const b = gameBody(g, p, summary.games[g]), todays = p.find((x) => x.date === t) ?? null;
      return { game: g, today: todays && { seconds: todays.seconds, daily_avg_seconds: todays.daily_avg_seconds, vs_daily_avg_pct: vsAvgPct(todays) }, avg_seconds: b.avg_seconds.all, trend: b.trend, beat_streak: b.beat_streak.current };
    }),
  });
});

v1.all("*", () => fail(404, "NOT_FOUND", "unknown v1 route"));
