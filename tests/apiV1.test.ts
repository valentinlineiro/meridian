import { describe, it, expect, beforeEach } from "vitest";
import { readdirSync } from "node:fs";
import worker from "../src/index.ts";
import type { Env } from "../src/types.ts";
import { OPENAPI } from "../src/api/v1.openapi.ts";
import { createSqliteD1 } from "./helpers/sqliteD1.ts";

const ADMIN = "owner@example.com";
const READ = "read-token", WRITE = "write-token";
const migrations = readdirSync(new URL("../migrations", import.meta.url).pathname).filter((f) => f.endsWith(".sql")).sort();

describe("/api/v1 machine API", () => {
  let db: ReturnType<typeof createSqliteD1>["db"];
  let env: Env;
  beforeEach(() => {
    const s = createSqliteD1(migrations);
    db = s.db;
    env = { DB: s.d1, IMPORT_TOKEN: "import", MERIDIAN_API_TOKEN: READ, MERIDIAN_API_WRITE_TOKEN: WRITE, ADMIN_EMAIL: ADMIN, SESSION_SECRET: "x".repeat(48), ADMIN_PASSWORD_HASH: "x" } as unknown as Env;
    db.exec(`INSERT INTO users (id, created_at) VALUES ('owner', 'd');
      INSERT INTO user_identities (user_id, provider, subject, created_at) VALUES ('owner', 'cloudflare_access', '${ADMIN}', 'd');`);
  });
  const call = (method: string, path: string, token?: string, body?: unknown, e = env) =>
    worker.fetch(new Request(`https://stats.example.com/api/v1${path}`, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }), e);
  const result = (over: object = {}) => ({ game: "zip", date: "2026-12-15", seconds: 25, daily_avg_seconds: 17, ...over });

  it("shouldAnswerHealthWithoutToken", async () => {
    const res = await call("GET", "/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, version: "1", synced_at: null });
  });

  it.each(["/overview", "/games", "/games/zip/history", "/chess", "/chess/history", "/languages"])("shouldReturn401JsonWhenTokenMissingOrWrongOn %s", async (path) => {
    for (const token of [undefined, "wrong", "import"]) {
      const res = await call("GET", path, token);
      expect(res.status).toBe(401);
      expect(((await res.json()) as any).error.code).toBe("UNAUTHORIZED");
    }
  });

  it("shouldRefuseWritesWithTheReadTokenAndWhenNoWriteTokenIsConfigured", async () => {
    expect((await call("POST", "/games/results", READ, result())).status).toBe(401);
    expect((await call("POST", "/games/results", WRITE, result(), { ...env, MERIDIAN_API_WRITE_TOKEN: undefined } as Env)).status).toBe(401);
  });

  it("shouldCreateThenUpdateIdempotentlyPerGameAndDate", async () => {
    const first = await call("POST", "/games/results", WRITE, result());
    expect(first.status).toBe(201);
    expect(await first.json()).toEqual({ game: "zip", date: "2026-12-15", seconds: 25, daily_avg_seconds: 17, avg_captured_at: expect.any(String), number: null });
    expect((await call("POST", "/games/results", WRITE, result())).status).toBe(200);
    const changed = await call("POST", "/games/results", WRITE, result({ seconds: 20 }));
    expect(changed.status).toBe(200);
    expect(((await changed.json()) as any).seconds).toBe(20);
    const h = (await (await call("GET", "/games/zip/history", READ)).json()) as any;
    expect(h.count).toBe(1);
    expect(h.series[0]).toMatchObject({ date: "2026-12-15", seconds: 20, daily_avg_seconds: 17, vs_daily_avg_pct: -17.6 });
  });

  it.each([
    [{ game: "nope" }, 400], [{ date: "2026-02-30" }, 400], [{ seconds: -1 }, 400], [{ seconds: "25" }, 400], [{ date: "2999-01-01" }, 400],
  ])("shouldRejectInvalidResult %j with a JSON error", async (over, status) => {
    const res = await call("POST", "/games/results", WRITE, result(over));
    expect(res.status).toBe(status);
    expect(((await res.json()) as any).error).toEqual({ code: expect.any(String), message: expect.any(String) });
  });

  const pin = (over: object = {}) => ({ game: "pinpoint", date: "2026-12-15", guesses: 3, ...over });

  it("shouldRecordPinpointIdempotentlyAndServeItApartFromTheTimeGames", async () => {
    const first = await call("POST", "/games/results", WRITE, pin({ daily_avg_guesses: 3.4 }));
    expect(first.status).toBe(201);
    expect(await first.json()).toEqual({ game: "pinpoint", date: "2026-12-15", guesses: 3, lost: false, daily_avg_guesses: 3.4, number: null });
    expect((await call("POST", "/games/results", WRITE, pin())).status).toBe(200);
    const list = (await (await call("GET", "/games", READ)).json()) as any;
    expect(list.games).toEqual([]);
    expect(list.pinpoint).toMatchObject({ plays: 1, last: { guesses: 3, daily_avg_guesses: 3.4 } });
    const h = (await (await call("GET", "/games/pinpoint/history", READ)).json()) as any;
    expect(h.count).toBe(1);
    expect(((await (await call("GET", "/export", READ)).json()) as any).pinpoint).toHaveLength(1);
    expect((await call("GET", "/overview", READ)).status).toBe(200);
    const fresh = (await (await call("GET", "/freshness", READ)).json()) as any;
    expect(fresh.sources.games.per_game.map((g: any) => g.game)).toEqual(["pinpoint"]);
    const pending = (await (await call("GET", "/pending", READ)).json()) as any;
    expect(pending.games.map((g: any) => g.game)).toEqual(expect.arrayContaining(["crossclimb", "sumbreak", "pinpoint"]));
    expect(pending.games).toHaveLength(9);
  });

  it("shouldKeepTheLossWhenALostDayIsSentAgainWithoutLost", async () => {
    await call("POST", "/games/results", WRITE, pin({ guesses: 5, lost: true }));
    const again = await call("POST", "/games/results", WRITE, pin({ guesses: 5, daily_avg_guesses: 3.2 }));
    expect(await again.json()).toMatchObject({ lost: true, daily_avg_guesses: 3.2 });
    const fixed = await call("POST", "/games/results", WRITE, pin({ guesses: 5, lost: false }));
    expect(((await fixed.json()) as any).lost).toBe(false);
  });

  it("shouldDeclarePinpointInTheOverviewSchema", () => {
    expect((OPENAPI as any).components.schemas.Overview.properties).toHaveProperty("pinpoint");
  });

  it.each([
    [pin({ seconds: 20 })], [pin({ guesses: 6 })], [pin({ guesses: undefined })], [pin({ guesses: 3, lost: true })],
    [result({ guesses: 3 })], [result({ seconds: undefined })],
  ])("shouldWriteNothingWhenTheResultMixesTimeAndGuesses %j", async (body) => {
    expect((await call("POST", "/games/results", WRITE, body)).status).toBe(400);
    expect((await (await call("GET", "/export", READ)).json()) as any).toMatchObject({ games: {}, pinpoint: [] });
  });

  it("shouldSummariseGamesHistoryRangeAndOverview", async () => {
    for (const [i, s] of [30, 20, 25].entries()) await call("POST", "/games/results", WRITE, result({ date: `2026-12-1${i}`, seconds: s }));
    const g = ((await (await call("GET", "/games", READ)).json()) as any).games[0];
    expect(g).toMatchObject({ game: "zip", plays: 3, best_seconds: 20, median_seconds: 25, avg_seconds: { all: 25 }, windows: { all: { seconds: { n: 3, median: 25 } } }, last: { date: "2026-12-12", seconds: 25 } });
    const h = (await (await call("GET", "/games/zip/history?from=2026-12-11&to=2026-12-11", READ)).json()) as any;
    expect(h.series.map((p: any) => p.seconds)).toEqual([20]);
    expect((await call("GET", "/games/zip/history?from=bad", READ)).status).toBe(400);
    expect((await call("GET", "/games/queens/history", READ)).status).toBe(404);
    const o = (await (await call("GET", "/overview", READ)).json()) as any;
    expect(o.games[0].game).toBe("zip");
    expect(o.chess.elo).toBeNull();
  });

  it("shouldExposeRatioAndSpreadWithN", async () => {
    for (const [i, s] of [34, 17, 25].entries()) await call("POST", "/games/results", WRITE, result({ date: `2026-12-1${i}`, seconds: s }));
    const g = ((await (await call("GET", "/games", READ)).json()) as any).games[0];
    expect(g.windows.all.ratio).toMatchObject({ n: 3, median: 1.47, min: 1, max: 2 });
    expect(g.best_ratio).toEqual({ date: "2026-12-11", ratio: 1 });
    expect(g.worst_ratio).toEqual({ date: "2026-12-10", ratio: 2 });
    const h = (await (await call("GET", "/games/zip/history", READ)).json()) as any;
    expect(h.series[0].ratio).toBe(2);
    expect(h.summary.seconds.n).toBe(3);
  });

  it("shouldIgnoreAveragesWithoutACaptureTimeInRatiosBeatRateAndStreakButKeepTheTimes", async () => {
    for (const [i, s] of [34, 17, 25].entries()) await call("POST", "/games/results", WRITE, result({ date: `2026-12-1${i}`, seconds: s }));
    // 2026-12-10 predates avgCapturedAt: strip it as it would be in the stored history
    db.exec(`UPDATE snapshots SET raw_json = json_remove(raw_json, '$.games.zip.avgCapturedAt') WHERE json_extract(raw_json, '$.date') = '2026-12-10'`);
    const g = ((await (await call("GET", "/games", READ)).json()) as any).games[0];
    expect(g.windows.all.seconds.n).toBe(3); // Vale's times are all there
    expect(g.windows.all.ratio.n).toBe(2); // the average without a capture time is not comparable
    expect(g.best_ratio).toEqual({ date: "2026-12-11", ratio: 1 });
    expect(g.worst_ratio).toEqual({ date: "2026-12-12", ratio: 1.471 });
    expect(g.beat_daily_avg_pct).toBe(0); // 17 vs 17 and 25 vs 17: neither beats it; the stripped day (34 vs 17) is not counted either
    const h = (await (await call("GET", "/games/zip/history", READ)).json()) as any;
    expect(h.series[0]).toMatchObject({ date: "2026-12-10", seconds: 34, daily_avg_seconds: 17, ratio: null, vs_daily_avg_pct: null });
    expect(h.series[0].avg_captured_at).toBeNull();
    expect(h.series[1].avg_captured_at).toEqual(expect.any(String));
  });

  it("shouldServeRawChessGamesSummaryAndExport", async () => {
    const ins = db.prepare("INSERT INTO matches (match_id, user_id, snapshot_id, first_seen_at, last_seen_at, raw_json, played_at, result, user_color, opponent_elo) VALUES (?, 'u1', 's', 'd', 'd', '{}', ?, ?, ?, ?)");
    ins.run("a", 1_765_000_000, "win", "white", 850); ins.run("b", 1_765_100_000, "loss", "black", 905); ins.run("c", 1_765_200_000, "loss", "white", 910);
    db.prepare("INSERT INTO snapshots (id, created_at, source, user_id, raw_json, games_count, pages_count, checksum, size_bytes, elo) VALUES ('s0','2026-12-01T00:00:00.000Z','duolingo-chess','u1','{}',0,0,'c',2,880)").run();
    const p1 = (await (await call("GET", "/chess/games?limit=2", READ)).json()) as any;
    expect(p1.games.map((g: any) => g.match_id)).toEqual(["a", "b"]);
    const p2 = (await (await call("GET", `/chess/games?limit=2&cursor=${p1.next_cursor}`, READ)).json()) as any;
    expect(p2.games.map((g: any) => g.match_id)).toEqual(["c"]);
    expect(p2.next_cursor).toBeNull();
    expect((await call("GET", "/chess/games?cursor=junk", READ)).status).toBe(400);
    db.exec(`INSERT INTO match_details (match_id, user_id, status, move_history, move_timestamps, elo_after, is_hard_match, predicted_elo_win) VALUES ('a','u1','done','[]','[]',860,1,865), ('c','u1','done','[]','[]',840,0,NULL);`);
    const withCtx = (await (await call("GET", "/chess/games", READ)).json()) as any;
    expect(withCtx.games.map((g: any) => g.elo_before)).toEqual([null, 860, null]); // b has no detail, so c has no known ELO before
    expect(withCtx.games[0]).toMatchObject({ is_hard_match: true, predicted_elo: { win: 865, loss: null, draw: null } });
    const p3 = (await (await call("GET", `/chess/games?limit=1&cursor=${(await (await call("GET", "/chess/games?limit=1", READ)).json() as any).next_cursor}`, READ)).json()) as any;
    expect(p3.games[0]).toMatchObject({ match_id: "b", elo_before: 860 }); // the page start looks one game back
    const s = (await (await call("GET", "/chess/summary", READ)).json()) as any;
    expect(s).toMatchObject({ n: 3, wins: 1, losses: 2, elo: { current: 880, peak: 880 } });
    expect(s.by_color.find((x: any) => x.key === "white")).toMatchObject({ n: 2, wins: 1 });
    expect(s.by_opponent_elo_band.bands.map((b: any) => b.key)).toEqual(["800-899", "900-999"]);
    const e = (await (await call("GET", "/export", READ)).json()) as any;
    expect(e.chess.games).toHaveLength(3);
    expect(e.chess.elo_series).toEqual([{ observed_at: "2026-12-01T00:00:00.000Z", elo: 880 }]);
  });

  it("shouldDeriveXpGainedPerCourseAndDay", async () => {
    const snap = db.prepare("INSERT INTO snapshots (id, created_at, source, user_id, raw_json, games_count, pages_count, checksum, size_bytes) VALUES (?,?,?,?,?,0,0,?,2)");
    const obs = db.prepare("INSERT INTO course_observations (snapshot_id, course_id, user_id, observed_at, learning_language, xp, extractor_version) VALUES (?,?,?,?,?,?,1)");
    const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
    [[3, 100], [3, 120], [1, 180]].forEach(([n, xp], i) => { snap.run(`s${i}`, day(n!), "duolingo-lang", "d1", "{}", `c${i}`); obs.run(`s${i}`, "ru", "d1", day(n!), "ru", xp); obs.run(`s${i}`, "fr", "d1", day(n!), "fr", 50); });
    const r = (await (await call("GET", "/languages/courses/daily", READ)).json()) as any;
    expect(r.rows.filter((x: any) => x.course_id === "ru")).toEqual([expect.objectContaining({ date: day(1).slice(0, 10), xp_gained: 60, xp_total: 180, from_date: day(3).slice(0, 10) })]);
    expect(r.rows.find((x: any) => x.course_id === "fr").xp_gained).toBe(0);
    expect((await call("GET", "/languages/courses/daily?from=2020-01-01&to=2026-12-01", READ)).status).toBe(400);
  });

  it("shouldServeDailyLanguageActivityWithGapsAsGaps", async () => {
    db.exec(`INSERT INTO user_state (user_id, updated_at) VALUES ('d1', 'x');
      INSERT INTO xp_summaries (user_id, date, gained_xp, num_sessions, total_session_time, updated_at) VALUES ('d1', 1765000000, 120, 3, 900, 'x'), ('d1', 1765259200, 0, 0, 0, 'x');`);
    const r = (await (await call("GET", "/languages/daily", READ)).json()) as any;
    expect(r).toMatchObject({ n_days: 2, active_days: 1, xp: { n: 1, median: 120 } });
    expect(r.days[0]).toMatchObject({ date: "2025-12-06", xp: 120, sessions: 3, session_seconds: 900 });
  });

  it("shouldKeepSyncBehindTheWriteTokenAndAnswerInTheV1ErrorShape", async () => {
    expect((await call("POST", "/sync", READ)).status).toBe(401);
    const off = await call("POST", "/sync", WRITE, undefined, { ...env, GITHUB_ACTIONS_TOKEN: "t" } as Env);
    expect(off.status).toBe(503);
    expect(((await off.json()) as any).error.code).toBe("SYNC_NOT_CONFIGURED");
    const noRun = await call("GET", "/sync/status", READ, undefined, { ...env, GITHUB_ACTIONS_TOKEN: "t", SYNC_REPO: "a/b", SYNC_WORKFLOW: "w.yml", SYNC_REF: "main" } as Env);
    expect(noRun.status).toBe(400);
    expect(((await noRun.json()) as any).error.message).toMatch(/runId/);
  });

  it("shouldReportFreshnessGapsAndWhatIsPendingToday", async () => {
    const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
    for (const n of [4, 3, 1]) await call("POST", "/games/results", WRITE, result({ date: day(n) })); // zip: played yesterday, gap 2 days ago
    const f = (await (await call("GET", "/freshness", READ)).json()) as any;
    expect(f.sources.games.per_game).toEqual([{ game: "zip", last_date: day(1), gap_dates: [day(2)], stale: false }]);
    expect(f.stale).toEqual(expect.arrayContaining(["chess", "languages"])); // nothing ever synced
    expect(f.stale).not.toContain("games");
    const p = (await (await call("GET", "/pending?tz=UTC", READ)).json()) as any;
    expect(p.games.find((g: any) => g.game === "zip")).toEqual({ game: "zip", played_today: false, play_streak: 1, at_risk: true });
    expect(p.games.find((g: any) => g.game === "tango")).toMatchObject({ played_today: false, play_streak: 0, at_risk: false });
    expect(p.at_risk).toEqual(["zip"]);
    expect(p.missing).toContain("duolingo");
    await call("POST", "/games/results", WRITE, result({ date: day(0) }));
    const after = (await (await call("GET", "/pending?tz=UTC", READ)).json()) as any;
    expect(after.at_risk).toEqual([]);
    expect(after.games.find((g: any) => g.game === "zip")).toMatchObject({ played_today: true, play_streak: 2 });
  });

  it("shouldServeChessAndLanguagesWhenEmpty", async () => {
    expect(await (await call("GET", "/chess", READ)).json()).toMatchObject({ elo: null, games: 0 });
    expect(await (await call("GET", "/chess/history", READ)).json()).toMatchObject({ count: 0, next_cursor: null, series: [] });
    expect(await (await call("GET", "/languages", READ)).json()).toMatchObject({ languages: [] });
  });

  it("shouldPageChessHistoryByCursor", async () => {
    for (const [i, e] of [900, 910, 920].entries())
      db.prepare("INSERT INTO snapshots (id, created_at, source, user_id, raw_json, games_count, pages_count, checksum, size_bytes, elo) VALUES (?,?,?,?,?,?,?,?,?,?)").run(`s${i}`, `2026-12-1${i}T00:00:00.000Z`, "duolingo-chess", "u1", "{}", 0, 0, `c${i}`, 2, e);
    const p1 = (await (await call("GET", "/chess/history?limit=2", READ)).json()) as any;
    expect(p1.series.map((s: any) => s.elo)).toEqual([900, 910]);
    const p2 = (await (await call("GET", `/chess/history?limit=2&cursor=${p1.next_cursor}`, READ)).json()) as any;
    expect(p2.series.map((s: any) => s.elo)).toEqual([920]);
    expect(p2.next_cursor).toBeNull();
    expect(await (await call("GET", "/chess", READ)).json()).toMatchObject({ elo: 920 });
  });

  it("shouldAnswerUnknownRoutesWithJson404AndPublishTheContract", async () => {
    const nf = await call("GET", "/nope", READ);
    expect(nf.status).toBe(404);
    expect(((await nf.json()) as any).error.code).toBe("NOT_FOUND");
    const spec = (await (await call("GET", "/openapi.json")).json()) as any;
    expect(spec.openapi).toBe("3.1.0");
    expect(Object.keys(spec.paths)).toEqual(Object.keys(OPENAPI.paths));
  });
});
