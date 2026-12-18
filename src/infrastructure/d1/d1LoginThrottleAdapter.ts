import type { LoginThrottle } from "../../ports/authPort.ts";

export const MAX_FAILURES = 10; // per client
export const MAX_FAILURES_ALL = 200; // backstop against many clients
export const WINDOW_MS = 15 * 60 * 1000;

export function createD1LoginThrottle(db: D1Database): LoginThrottle {
  return {
    async tryAcquire(nowMs, client) {
      const since = nowMs - WINDOW_MS;
      await db.prepare("DELETE FROM login_failures WHERE at <= ?").bind(since).run();
      // one statement = atomic: insert only while both counts inside the window are under their limit
      const res = await db
        .prepare(
          `INSERT INTO login_failures (at, client) SELECT ?, ?
           WHERE (SELECT COUNT(*) FROM login_failures WHERE at > ? AND client = ?) < ?
             AND (SELECT COUNT(*) FROM login_failures WHERE at > ?) < ?`,
        )
        .bind(nowMs, client, since, client, MAX_FAILURES, since, MAX_FAILURES_ALL)
        .run();
      return Number(res.meta.changes) === 1;
    },
    async reset(client) {
      await db.prepare("DELETE FROM login_failures WHERE client = ?").bind(client).run();
    },
  };
}
