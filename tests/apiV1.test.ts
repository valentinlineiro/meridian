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
    expect(await first.json()).toEqual({ game: "zip", date: "2026-12-15", seconds: 25, daily_avg_seconds: 17, number: null });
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

  it("shouldSummariseGamesHistoryRangeAndOverview", async () => {
    for (const [i, s] of [30, 20, 25].entries()) await call("POST", "/games/results", WRITE, result({ date: `2026-12-1${i}`, seconds: s }));
    const g = ((await (await call("GET", "/games", READ)).json()) as any).games[0];
    expect(g).toMatchObject({ game: "zip", plays: 3, best_seconds: 20, median_seconds: 25, last: { date: "2026-12-12", seconds: 25 } });
    const h = (await (await call("GET", "/games/zip/history?from=2026-12-11&to=2026-12-11", READ)).json()) as any;
    expect(h.series.map((p: any) => p.seconds)).toEqual([20]);
    expect((await call("GET", "/games/zip/history?from=bad", READ)).status).toBe(400);
    expect((await call("GET", "/games/queens/history", READ)).status).toBe(404);
    const o = (await (await call("GET", "/overview", READ)).json()) as any;
    expect(o.games[0].game).toBe("zip");
    expect(o.chess.elo).toBeNull();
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
