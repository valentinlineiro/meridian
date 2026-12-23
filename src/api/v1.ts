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
import { resultOf, summarize as summarizeResults } from "../domain/result.ts";
import { streaks } from "../analytics/stats.ts";
import { createD1LanguageAdapter } from "../infrastructure/d1/d1LanguageAdapter.ts";
import { getLanguages } from "../application/getLanguages.ts";
import { InvalidCommandError, NotFoundError } from "../application/errors.ts";
import { DAY_RECORD_STORE, GET_DAY, OWNER_LOOKUP, RECORD_GAME_RESULT } from "../slices/linkedin-games/module.ts";
import { summarize, type Summary } from "../slices/linkedin-games/domain/GameStats.ts";
import { GAME_KEYS, assertPlayDate, comparableAvgSeconds, comparableDays, playerToday } from "../slices/linkedin-games/domain/LinkedinGames.ts";
import { handleSyncRequest, handleSyncStatus, syncTarget } from "./sync.ts";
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

const syncedAt = async (db: D1Database) => (await db.prepare("SELECT MAX(created_at) AS t FROM snapshots").first<{ t: string | null }>().catch(() => null))?.t ?? null;
v1.get("/health", async (c) => ok(c, { ok: true, version: "1", synced_at: await syncedAt(c.env.DB) }));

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
// daily_avg_seconds is what was stored; avg_comparable is the same average only when its capture time is known (see comparableAvgSeconds)
interface Play { date: string; seconds: number; daily_avg_seconds: number | null; avg_captured_at: string | null; avg_comparable: number | null; number: number | null }
const owner = async (c: Context<V1>) => {
  const email = c.env.ADMIN_EMAIL;
  const id = email ? await c.get("container").resolve(OWNER_LOOKUP).resolveOwnerId(email) : null;
  if (!id) throw new NotFoundError("no owner account");
  return id;
};
// Pinpoint is scored by clues, not time, so it lives beside the time games and never inside their lists.
interface PinpointPlay { date: string; guesses: number; lost: boolean; daily_avg_guesses: number | null; number: number | null }
// One read of every day; per game the plays ascending by date.
const loadGames = async (c: Context<V1>) => {
  const days = await c.get("container").resolve(DAY_RECORD_STORE).all(await owner(c));
  const plays: Record<string, Play[]> = {};
  const pinpoint: PinpointPlay[] = [];
  for (const d of days) for (const [game, e] of Object.entries(d.games)) {
    const p = e as { guesses?: unknown; lost?: unknown; avg?: unknown; number?: unknown } | null;
    if (game === "pinpoint" && typeof p?.guesses === "number") pinpoint.push({ date: d.date, guesses: p.guesses, lost: p.lost === true, daily_avg_guesses: typeof p.avg === "string" ? Number(p.avg) : null, number: typeof p.number === "number" ? p.number : null });
    const g = e as { scoreSeconds?: unknown; avgSeconds?: unknown; avgCapturedAt?: unknown; number?: unknown } | null;
    if (typeof g?.scoreSeconds !== "number") continue;
    (plays[game] ??= []).push({ date: d.date, seconds: g.scoreSeconds, daily_avg_seconds: typeof g.avgSeconds === "number" ? g.avgSeconds : null, avg_captured_at: typeof g.avgCapturedAt === "string" ? g.avgCapturedAt : null, avg_comparable: comparableAvgSeconds(g), number: typeof g.number === "number" ? g.number : null });
  }
  // The trend and every Vale-facing measure use all the data; the beat rate and streak compare against the day's average,
  // so they use only averages whose capture time is known (see comparableAvgSeconds).
  const summary = summarize(days, today()) as Summary, comparable = summarize(comparableDays(days), today()) as Summary;
  for (const [g, s] of Object.entries(summary.games)) {
    s.beatAvgRate = comparable.games[g]?.beatAvgRate ?? null;
    s.beatStreak = comparable.games[g]?.beatStreak ?? { current: 0, max: 0, maxDate: null };
  }
  return { plays, summary, pinpoint };
};
const since = (p: Play[], days: number) => p.filter((x) => x.date > shift(today(), -days));
// Positive = faster than the day's average.
const vsAvgPct = (p: Play) => (p.avg_comparable ? round(((p.avg_comparable - p.seconds) / p.avg_comparable) * 100) : null);
// time / the day's published average: below 1 is faster than the day. It separates a hard puzzle from a bad day.
const ratioOf = (p: Play) => (p.avg_comparable ? round(p.seconds / p.avg_comparable, 3) : null);

const quantile = (sorted: number[], q: number) => {
  if (!sorted.length) return null;
  const i = (sorted.length - 1) * q, lo = Math.floor(i);
  return round(sorted[lo]! + (sorted[Math.ceil(i)]! - sorted[lo]!) * (i - lo), 2);
};
// Every aggregate carries its n.
const spread = (xs: number[], d = 2) => {
  const v = [...xs].sort((a, b) => a - b), m = v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  return { n: v.length, mean: m == null ? null : round(m, d), median: quantile(v, 0.5), p25: quantile(v, 0.25), p75: quantile(v, 0.75),
    std: m == null || v.length < 2 ? null : round(Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1)), d), min: v[0] ?? null, max: v[v.length - 1] ?? null };
};
const window = (p: Play[]) => ({ seconds: spread(p.map((x) => x.seconds)), ratio: spread(p.flatMap((x) => ratioOf(x) ?? [])) });

const gameBody = (game: string, p: Play[], s: Summary["games"][string] | undefined) => {
  const last = p[p.length - 1]!;
  const ratios = p.flatMap((x) => (ratioOf(x) == null ? [] : [{ date: x.date, ratio: ratioOf(x)! }]));
  const best = ratios.reduce<typeof ratios[number] | null>((b, r) => (!b || r.ratio < b.ratio ? r : b), null);
  const worst = ratios.reduce<typeof ratios[number] | null>((b, r) => (!b || r.ratio > b.ratio ? r : b), null);
  return {
    game, plays: p.length, first_date: p[0]!.date,
    beat_daily_avg_pct: pct(s?.beatAvgRate), // share of days faster than that day's published average (n = windows.all.ratio.n)
    best_seconds: Math.min(...p.map((x) => x.seconds)),
    // kept from the first v1 shape so connected clients keep working; `windows` is the richer form
    avg_seconds: { all: mean(p.map((x) => x.seconds)), last_30d: mean(since(p, 30).map((x) => x.seconds)), last_90d: mean(since(p, 90).map((x) => x.seconds)) },
    median_seconds: median(p.map((x) => x.seconds)),
    windows: { all: window(p), last_30d: window(since(p, 30)), last_90d: window(since(p, 90)) },
    best_ratio: best, worst_ratio: worst,
    beat_streak: { current: s?.beatStreak.current ?? 0, max: s?.beatStreak.max ?? 0 }, // consecutive days faster than the day's average
    trend: s?.interpretation.label ?? null,
    last: { ...last, ratio: ratioOf(last), vs_daily_avg_pct: vsAvgPct(last) },
  };
};

v1.get("/games", async (c) => {
  const { plays, summary, pinpoint } = await loadGames(c);
  return ok(c, { as_of: today(), synced_at: await syncedAt(c.env.DB), games: Object.entries(plays).map(([g, p]) => gameBody(g, p, summary.games[g])), pinpoint: pinpoint.length ? { plays: pinpoint.length, last: pinpoint[pinpoint.length - 1] } : null });
});

v1.get("/games/:game/history", async (c) => {
  const { plays, pinpoint } = await loadGames(c);
  const { from, to } = range(c);
  const inRange = (x: { date: string }) => (!from || x.date >= from) && (!to || x.date <= to);
  if (c.req.param("game") === "pinpoint" && pinpoint.length) {
    const series = pinpoint.filter(inRange);
    return ok(c, { game: "pinpoint", from: from ?? null, to: to ?? null, count: series.length, series });
  }
  const p = plays[c.req.param("game")];
  if (!p) throw new NotFoundError(`no results for game "${c.req.param("game")}"`);
  const rows = p.filter(inRange);
  return ok(c, { game: c.req.param("game"), from: from ?? null, to: to ?? null, count: rows.length, series: rows.map((x) => ({ ...x, ratio: ratioOf(x), vs_daily_avg_pct: vsAvgPct(x) })), summary: window(rows) });
});

const secondsValue = z.number().int().min(0).max(5999);
const resultBody = z.object({
  game: z.string(), date: z.string(), seconds: secondsValue.optional(), daily_avg_seconds: secondsValue.nullish(),
  guesses: z.number().int().min(1).max(5).optional(), lost: z.boolean().optional(), daily_avg_guesses: z.number().min(1).max(5).nullish(),
  number: z.number().int().positive().nullish(), tz: z.string().max(64).optional(),
}).superRefine((b, ctx) => {
  const bad = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
  if (b.game === "pinpoint") {
    if (b.guesses === undefined) bad("guesses", "required for pinpoint");
    if (b.seconds !== undefined || b.daily_avg_seconds != null) bad("seconds", "pinpoint is scored by guesses, not time");
    if (b.lost && b.guesses !== 5) bad("lost", "a lost day has guesses 5");
  } else {
    if (b.seconds === undefined) bad("seconds", "required");
    if (b.guesses !== undefined || b.lost !== undefined || b.daily_avg_guesses != null) bad("guesses", "only pinpoint is scored by guesses");
  }
});
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// Idempotent per (game, date): the same body again changes nothing (200); a new (game, date) is 201.
v1.post("/games/results", async (c) => {
  const parsed = resultBody.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) throw new InvalidCommandError(parsed.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "));
  const b = parsed.data, k = c.get("container"), ownerEmail = c.env.ADMIN_EMAIL ?? "";
  const before = (await k.resolve(GET_DAY).execute({ ownerEmail, date: b.date })).games[b.game];
  const pin = b.game === "pinpoint";
  // Not sent is kept (contract L10): a stored loss sent again as 5 guesses without `lost` stays a loss.
  const lost = b.lost ?? (b.guesses === 5 && (before as { lost?: unknown } | undefined)?.lost === true);
  const score = pin ? (lost ? "X" : String(b.guesses)) : mmss(b.seconds!);
  const avg = pin ? (b.daily_avg_guesses == null ? null : String(b.daily_avg_guesses)) : b.daily_avg_seconds == null ? null : mmss(b.daily_avg_seconds);
  const saved = await k.resolve(RECORD_GAME_RESULT).execute({ ownerEmail, game: b.game, date: b.date, score, avg, number: b.number, tz: b.tz });
  const status = before ? 200 : 201;
  if (pin) {
    const p = saved.games.pinpoint as { guesses: number; lost: boolean; avg?: string; number?: number | null };
    return ok(c, { game: b.game, date: saved.date, guesses: p.guesses, lost: p.lost, daily_avg_guesses: p.avg === undefined ? null : Number(p.avg), number: p.number ?? null }, status);
  }
  const g = saved.games[b.game] as { scoreSeconds: number; avgSeconds?: number; avgCapturedAt?: string; number?: number | null };
  return ok(c, { game: b.game, date: saved.date, seconds: g.scoreSeconds, daily_avg_seconds: g.avgSeconds ?? null, avg_captured_at: g.avgCapturedAt ?? null, number: g.number ?? null }, status);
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
  const [{ plays, summary, pinpoint }, chess, langs] = await Promise.all([loadGames(c), chessBody(c.env.DB), languagesBody(c.env.DB)]);
  const t = today();
  const cur = langs.languages.find((x) => x.course_id === langs.current_course_id) ?? null;
  return ok(c, {
    date: t,
    chess: { elo: chess.elo, elo_delta_7d: chess.elo_delta_7d, games: chess.games, win_rate_pct: chess.win_rate_pct, recent: chess.recent },
    languages: { language: cur?.language ?? null, level: cur?.level ?? null, streak: langs.streak },
    games: Object.entries(plays).map(([g, p]) => {
      const b = gameBody(g, p, summary.games[g]), todays = p.find((x) => x.date === t) ?? null;
      return { game: g, today: todays && { seconds: todays.seconds, daily_avg_seconds: todays.daily_avg_seconds, vs_daily_avg_pct: vsAvgPct(todays) }, avg_seconds: b.windows.all.seconds.mean, trend: b.trend, beat_streak: b.beat_streak.current };
    }),
    pinpoint: pinpoint.find((x) => x.date === t) ?? null,
  });
});


// ── chess games (raw), summary ──
const iso = (sec: number | null) => (sec == null ? null : new Date(sec * 1000).toISOString());
const MATCH_SQL = `SELECT m.rowid AS rid, m.match_id, m.played_at, m.user_color, m.opponent_elo, m.opponent_type, m.result, m.outcome, m.reviewed,
  md.end_condition, md.opening_family, md.opening_key, md.ply_count, md.elo_after, md.is_hard_match, md.predicted_elo_win, md.predicted_elo_loss, md.predicted_elo_draw
  FROM matches m LEFT JOIN match_details md ON m.match_id = md.match_id`;
interface MatchRow { rid: number; match_id: string; played_at: number | null; user_color: string | null; opponent_elo: number | null; opponent_type: string | null; result: string | null; outcome: string | null; reviewed: number | null; end_condition: string | null; opening_family: string | null; opening_key: string | null; ply_count: number | null; elo_after: number | null; is_hard_match: number | null; predicted_elo_win: number | null; predicted_elo_loss: number | null; predicted_elo_draw: number | null }
const matchOut = (r: MatchRow) => ({
  match_id: r.match_id, played_at: iso(r.played_at), color: r.user_color?.toLowerCase() ?? null, result: resultOf(r), opponent_elo: r.opponent_elo, opponent_type: r.opponent_type,
  end_condition: r.end_condition, opening: r.opening_family ?? r.opening_key, plies: r.ply_count, elo_after: r.elo_after,
  is_hard_match: r.is_hard_match == null ? null : r.is_hard_match === 1,
  predicted_elo: r.predicted_elo_win == null && r.predicted_elo_loss == null && r.predicted_elo_draw == null ? null : { win: r.predicted_elo_win, loss: r.predicted_elo_loss, draw: r.predicted_elo_draw },
});
// Own ELO before a game = elo_after of the game right before it, and only then: if that one has no detail, it is null (never a stale value).
const withEloBefore = (rows: MatchRow[], previousEloAfter: number | null) =>
  rows.map((r, i) => ({ ...matchOut(r), elo_before: i === 0 ? previousEloAfter : rows[i - 1]!.elo_after }));
// Not stored by the collector: time control, rated flag, own ELO before the game, platform.
const MATCH_ORDER = "ORDER BY COALESCE(m.played_at, 0) ASC, m.rowid ASC";
const epochRange = (from: string | undefined, to: string | undefined) => [from ? Date.parse(`${from}T00:00:00Z`) / 1000 : 0, to ? Date.parse(`${to}T00:00:00Z`) / 1000 + 86_400 : 9e12];

v1.get("/chess/games", async (c) => {
  const { from, to } = range(c);
  const limit = Math.min(Math.max(Number(c.req.query("limit") ?? 200) || 200, 1), 1000), cursor = c.req.query("cursor");
  const [lo, hi] = epochRange(from, to);
  const [cp, cr] = cursor ? cursor.split(":").map(Number) : [-1, -1];
  if (cursor && (cp === undefined || cr === undefined || Number.isNaN(cp) || Number.isNaN(cr))) throw new InvalidCommandError("cursor is not valid");
  const rows = ((await c.env.DB.prepare(`${MATCH_SQL} WHERE COALESCE(m.played_at, 0) >= ? AND COALESCE(m.played_at, 0) < ? AND (COALESCE(m.played_at, 0) > ? OR (COALESCE(m.played_at, 0) = ? AND m.rowid > ?)) ${MATCH_ORDER} LIMIT ?`)
    .bind(lo, hi, cp, cp, cr, limit + 1).all<MatchRow>()).results ?? []);
  const page = rows.slice(0, limit), last = page[page.length - 1], first = page[0];
  const prev = first && (await c.env.DB.prepare(`${MATCH_SQL} WHERE COALESCE(m.played_at, 0) < ? OR (COALESCE(m.played_at, 0) = ? AND m.rowid < ?) ORDER BY COALESCE(m.played_at, 0) DESC, m.rowid DESC LIMIT 1`)
    .bind(first.played_at ?? 0, first.played_at ?? 0, first.rid).first<MatchRow>());
  return ok(c, { from: from ?? null, to: to ?? null, count: page.length, next_cursor: rows.length > limit && last ? `${last.played_at ?? 0}:${last.rid}` : null, synced_at: await syncedAt(c.env.DB), games: withEloBefore(page, prev?.elo_after ?? null) });
});

const tally = (rows: MatchRow[]) => {
  const s = summarizeResults(rows);
  return { n: s.games, wins: s.wins, losses: s.losses, draws: s.draws, win_rate_pct: pct(s.winRate), score_rate_pct: pct(s.scoreRate) };
};
const groupBy = (rows: MatchRow[], key: (r: MatchRow) => string | null, minN = 1) => {
  const m = new Map<string, MatchRow[]>();
  for (const r of rows) { const k = key(r); if (k != null) (m.get(k) ?? m.set(k, []).get(k)!).push(r); }
  return [...m].filter(([, v]) => v.length >= minN).map(([k, v]) => ({ key: k, ...tally(v) })).sort((a, b) => b.n - a.n || a.key.localeCompare(b.key));
};

v1.get("/chess/summary", async (c) => {
  const db = c.env.DB;
  const [rows, latest, peak] = await Promise.all([
    db.prepare(`${MATCH_SQL} ${MATCH_ORDER}`).all<MatchRow>().then((r) => r.results ?? []),
    eloRows(db),
    db.prepare("SELECT elo, created_at FROM snapshots WHERE source = ? AND elo IS NOT NULL ORDER BY elo DESC, created_at ASC LIMIT 1").bind(CHESS).first<{ elo: number; created_at: string }>(),
  ]);
  const OPENING_MIN_N = 5, band = (e: number) => `${Math.floor(e / 100) * 100}-${Math.floor(e / 100) * 100 + 99}`;
  // Expected score by Elo needs the own rating at each game; the collector does not store it, so the CURRENT rating stands in. Read it as an approximation.
  const own = latest?.elo ?? null;
  const bands = groupBy(rows, (r) => (r.opponent_elo == null ? null : band(r.opponent_elo))).map((g) => {
    const mid = Number(g.key.split("-")[0]) + 50;
    return { ...g, expected_score_pct: own == null ? null : pct(1 / (1 + 10 ** ((mid - own) / 400))) };
  }).sort((a, b) => Number(a.key.split("-")[0]) - Number(b.key.split("-")[0]));
  const recent = rows.slice(-50), before = rows.slice(0, Math.max(rows.length - 50, 0)), st = streaks(rows.map(resultOf));
  return ok(c, {
    synced_at: await syncedAt(db), ...tally(rows),
    elo: { current: latest?.elo ?? null, peak: peak?.elo ?? null, peak_observed_at: peak?.created_at ?? null },
    recent_50: tally(recent), before_recent_50: tally(before),
    streaks: { current: { kind: st.currentKind, length: st.currentStreak }, longest_win: st.longestWin, longest_loss: st.longestLoss },
    by_color: groupBy(rows, (r) => r.user_color?.toLowerCase() ?? null),
    by_end_condition: groupBy(rows, (r) => r.end_condition),
    by_opponent_type: groupBy(rows, (r) => r.opponent_type), // bot vs pvp: the source has no time control, rated flag or platform
    by_opponent_elo_band: { expected_basis: "current_elo", bands },
    by_opening: { min_n: OPENING_MIN_N, openings: groupBy(rows, (r) => r.opening_family ?? r.opening_key, OPENING_MIN_N) },
  });
});

// ── languages daily ──
// Duolingo's xp_summaries carry a day as a Unix timestamp or a date string; the API always answers YYYY-MM-DD.
const dayOf = (d: string | number) => (typeof d === "number" || /^\d+$/.test(String(d)) ? new Date((Number(d) > 1e11 ? Number(d) : Number(d) * 1000)).toISOString().slice(0, 10) : String(d).slice(0, 10));
const languagesDaily = async (db: D1Database, from?: string, to?: string) => {
  const a = createD1LanguageAdapter(db), userId = await a.resolveUserId(null);
  const rows = userId ? await a.getXpSummaries(userId, 3650) : [];
  const days = rows.map((r) => ({ date: dayOf(r.date), xp: r.gained_xp, sessions: r.num_sessions, session_seconds: r.total_session_time, streak_extended: !!r.streak_extended, frozen: !!r.frozen, repaired: !!r.repaired }))
    .filter((d) => (!from || d.date >= from) && (!to || d.date <= to)).sort((x, y) => x.date.localeCompare(y.date));
  return days;
};
v1.get("/languages/daily", async (c) => {
  const { from, to } = range(c);
  const days = await languagesDaily(c.env.DB, from, to), active = days.filter((d) => d.xp > 0);
  // Gaps stay gaps: a date with no row is "not synced or not played", never 0 XP. Duolingo's data has no per-language split, precision, lessons or review/new mix.
  return ok(c, { from: from ?? null, to: to ?? null, synced_at: await syncedAt(c.env.DB), n_days: days.length, active_days: active.length, xp: spread(active.map((d) => d.xp), 1), days });
});


// XP gained per course (language) and day, derived from the course snapshots: this day's highest XP minus the highest of the previous
// observed day of that course. A gap in the sync makes `from_date` older than the day before: the XP of the whole gap lands on `date`.
// Unit/CEFR progress is not here: the source only carries the path of the active course.
v1.get("/languages/courses/daily", async (c) => {
  const { from, to } = range(c), t = today();
  const start = from ?? shift(t, -90);
  if (Date.parse(`${to ?? t}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`) > 366 * DAY_MS) throw new InvalidCommandError("the range cannot exceed 366 days");
  // snapshots are read through their created_at index, one day before `start` so the first day has a baseline
  const rows = ((await c.env.DB.prepare(
    `SELECT o.course_id, MAX(o.learning_language) AS language, MAX(o.title) AS title, substr(o.observed_at, 1, 10) AS day, MAX(o.xp) AS xp, COUNT(*) AS observations
     FROM snapshots s JOIN course_observations o ON o.snapshot_id = s.id
     WHERE s.source = 'duolingo-lang' AND s.created_at >= ? AND o.xp IS NOT NULL AND substr(o.observed_at, 1, 10) <= ?
     GROUP BY o.course_id, day ORDER BY o.course_id, day`).bind(shift(start, -1), to ?? "9999-99-99").all<{ course_id: string; language: string | null; title: string | null; day: string; xp: number; observations: number }>()).results ?? []);
  const out: Array<{ date: string; course_id: string; language: string | null; xp_gained: number; xp_total: number; observations: number; from_date: string }> = [];
  let prev: (typeof rows)[number] | undefined;
  for (const r of rows) {
    if (prev && prev.course_id === r.course_id && r.day >= start) out.push({ date: r.day, course_id: r.course_id, language: r.language, xp_gained: Math.max(r.xp - prev.xp, 0), xp_total: r.xp, observations: r.observations, from_date: prev.day });
    prev = r;
  }
  return ok(c, { from: start, to: to ?? null, synced_at: await syncedAt(c.env.DB), n: out.length, rows: out.sort((a, b) => a.date.localeCompare(b.date) || a.course_id.localeCompare(b.course_id)) });
});

// ── full raw dump ──
v1.get("/export", async (c) => {
  const db = c.env.DB;
  const [{ plays, pinpoint }, matches, elo, xp] = await Promise.all([
    loadGames(c),
    db.prepare(`${MATCH_SQL} ${MATCH_ORDER}`).all<MatchRow>().then((r) => r.results ?? []),
    db.prepare("SELECT created_at, elo FROM snapshots WHERE source = ? AND elo IS NOT NULL ORDER BY created_at").bind(CHESS).all<{ created_at: string; elo: number }>().then((r) => r.results ?? []),
    languagesDaily(db),
  ]);
  return ok(c, {
    exported_at: new Date().toISOString(), synced_at: await syncedAt(db),
    games: Object.fromEntries(Object.entries(plays).map(([g, p]) => [g, p.map((x) => ({ ...x, ratio: ratioOf(x) }))])),
    pinpoint,
    chess: { games: withEloBefore(matches, null), elo_series: elo.map((e) => ({ observed_at: e.created_at, elo: e.elo })) },
    languages: { daily: xp },
  });
});


// ── sync (the collector workflow on GitHub; same logic as the app's "Sync now") ──
// The legacy handlers answer { ok, error, code }; v1 re-wraps failures into { error: { code, message } }.
const syncReply = async (c: Context<V1>, res: Response) => {
  const b = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; code?: string };
  if (res.ok) { const { ok: _ok, ...rest } = b; return ok(c, rest); }
  return fail(res.status, b.code ?? "SYNC_ERROR", b.error ?? "sync failed");
};
const syncEnv = (c: Context<V1>) => ({ db: c.env.DB, email: c.env.ADMIN_EMAIL ?? null, token: c.env.GITHUB_ACTIONS_TOKEN ?? null, target: syncTarget(c.env) });
// Starts a sync run (needs the write token). 409 when one is already running, with its runId.
v1.post("/sync", async (c) => syncReply(c, await handleSyncRequest(syncEnv(c))));
v1.get("/sync/status", async (c) => syncReply(c, await handleSyncStatus(syncEnv(c), new URL(c.req.url))));


// ── freshness and pending (derived; nothing stored) ──
const ageHours = (iso: string | null) => (iso == null ? null : round((Date.now() - Date.parse(iso)) / 3_600_000));
const STALE_HOURS = 24;
// Dates in the last `days` days (today excluded: it is not over) from `start` on that have no row.
const gapDates = (have: Set<string>, start: string, today: string, days = 30) => {
  const out: string[] = [];
  for (let d = start > shift(today, -days) ? start : shift(today, -days); d < today; d = shift(d, 1)) if (!have.has(d)) out.push(d);
  return out;
};
const lastWrite = async (db: D1Database, source: string) => (await db.prepare("SELECT MAX(created_at) AS t FROM snapshots WHERE source = ?").bind(source).first<{ t: string | null }>())?.t ?? null;

v1.get("/freshness", async (c) => {
  const db = c.env.DB, t = today();
  const [{ plays, pinpoint }, chessAt, lastGame, langAt, daily, gamesAt] = await Promise.all([
    loadGames(c), lastWrite(db, CHESS), db.prepare("SELECT MAX(played_at) AS t FROM matches").first<{ t: number | null }>(),
    lastWrite(db, "duolingo-lang"), languagesDaily(db), lastWrite(db, "linkedin-games"),
  ]);
  const stale = (h: number | null) => h == null || h > STALE_HOURS;
  const chess = { last_snapshot_at: chessAt, age_hours: ageHours(chessAt), last_game_at: iso(lastGame?.t ?? null), stale: stale(ageHours(chessAt)) };
  const dayset = new Set(daily.map((d) => d.date)), lastDay = daily[daily.length - 1]?.date ?? null;
  const languages = { last_snapshot_at: langAt, age_hours: ageHours(langAt), daily_last_date: lastDay, gap_dates: lastDay ? gapDates(dayset, daily[0]!.date, t) : [], stale: stale(ageHours(langAt)) };
  const dated: [string, { date: string }[]][] = [...Object.entries(plays), ...(pinpoint.length ? [["pinpoint", pinpoint] as [string, { date: string }[]]] : [])];
  const perGame = dated.map(([game, p]) => {
    const last = p[p.length - 1]!.date;
    return { game, last_date: last, gap_dates: gapDates(new Set(p.map((x) => x.date)), p[0]!.date, t), stale: last < shift(t, -1) }; // no result for yesterday or today
  });
  const games = { last_write_at: gamesAt, age_hours: ageHours(gamesAt), per_game: perGame, stale: perGame.some((g) => g.stale) };
  return ok(c, { as_of: new Date().toISOString(), stale_after_hours: STALE_HOURS, sources: { chess, languages, games }, stale: Object.entries({ chess, languages, games }).filter(([, v]) => v.stale).map(([k]) => k) });
});

// What is still missing today, in the player's timezone (?tz=Europe/Madrid; invalid or absent = the latest date any zone can be on).
// Duolingo is only as fresh as the last sync: read languages_synced_at before trusting a "missing".
v1.get("/pending", async (c) => {
  const tz = c.req.query("tz"), now = new Date(), t = playerToday(now, tz), y = shift(t, -1);
  let hour: number | null = null;
  try { if (tz) hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(now)); } catch { /* unknown zone */ }
  const [{ plays, pinpoint }, daily, langs, langAt] = await Promise.all([loadGames(c), languagesDaily(c.env.DB), languagesBody(c.env.DB), lastWrite(c.env.DB, "duolingo-lang")]);
  const games = GAME_KEYS.map((game) => {
    const dates = new Set((game === "pinpoint" ? pinpoint : plays[game] ?? []).map((x) => x.date)), today_ = dates.has(t);
    let run = 0; // consecutive days played, ending today or yesterday
    for (let d = today_ ? t : y; dates.has(d); d = shift(d, -1)) run++;
    return { game, played_today: today_, play_streak: run, at_risk: !today_ && run > 0 };
  });
  const xpToday = daily.find((d) => d.date === t)?.xp ?? 0;
  const duolingo = { played_today: xpToday > 0, xp_today: xpToday, streak: langs.streak, at_risk: xpToday === 0 && (langs.streak ?? 0) > 0, languages_synced_at: langAt };
  const missing = [...games.filter((g) => !g.played_today).map((g) => g.game), ...(duolingo.played_today ? [] : ["duolingo"])];
  return ok(c, { date: t, tz: tz ?? null, local_hour: hour, games, duolingo, missing, at_risk: [...games.filter((g) => g.at_risk).map((g) => g.game), ...(duolingo.at_risk ? ["duolingo"] : [])] });
});

v1.all("*", () => fail(404, "NOT_FOUND", "unknown v1 route"));
