import { describe, it, expect, beforeEach, vi } from "vitest";
import worker from "./helpers/adminWorker.ts";
import { setupTestDb } from "./helpers/testDb.ts";
import type { Env } from "../src/types.ts";
import { requestSyncUseCase, getSyncStatusUseCase } from "../src/application/syncUseCases.ts";
import { NotFoundError, SyncAlreadyRunningError, SyncUnavailableError } from "../src/application/errors.ts";
import type { CollectorTriggerPort } from "../src/ports/collectorTriggerPort.ts";


// The collector binding as the Worker sees it: nothing running, and starting it creates run 42.
const collector = (over: Partial<CollectorTriggerPort> = {}): CollectorTriggerPort => ({
  activeRun: async () => null,
  start: async () => ({ runId: 42 }),
  status: async (runId) => ({ runId, status: "completed", conclusion: "success", htmlUrl: null }),
  ...over,
});

const OWNER = "valen@example.com"; // identity used by the admin test worker
const fakeTrigger = (over: Partial<CollectorTriggerPort> = {}): CollectorTriggerPort => ({
  activeRun: async () => null,
  start: async () => ({ runId: 777 }),
  status: async (runId) => ({ runId, status: "completed", conclusion: "success", htmlUrl: "https://example.test/runs/777" }),
  ...over,
});
const accounts = (id: string | null) => ({ resolveProviderUserId: async () => id });

describe("sync use cases", () => {
  it("shouldStartTheCollectorAndReturnTheRunWhenOwnerHasAnAccount", async () => {
    expect(await requestSyncUseCase({ accounts: accounts("acct-1"), trigger: fakeTrigger() }, { email: OWNER }))
      .toEqual({ providerUserId: "acct-1", runId: 777 });
  });

  it("shouldRejectWhenOwnerHasNoProviderAccount", async () => {
    const start = vi.fn();
    await expect(requestSyncUseCase({ accounts: accounts(null), trigger: fakeTrigger({ start }) }, { email: OWNER })).rejects.toThrow(NotFoundError);
    expect(start).not.toHaveBeenCalled();
  });

  it("shouldRefuseToStartWhileAnotherRunIsActive", async () => {
    const start = vi.fn();
    const trigger = fakeTrigger({ activeRun: async () => ({ runId: 555 }), start });
    const err = await requestSyncUseCase({ accounts: accounts("acct-1"), trigger }, { email: OWNER }).catch((e) => e);
    expect(err).toBeInstanceOf(SyncAlreadyRunningError);
    expect(err.runId).toBe(555);
    expect(start).not.toHaveBeenCalled();
  });

  it("shouldReportRunStatusTogetherWithTheAccount", async () => {
    expect(await getSyncStatusUseCase({ accounts: accounts("acct-1"), trigger: fakeTrigger() }, { email: OWNER, runId: 777 }))
      .toMatchObject({ providerUserId: "acct-1", runId: 777, status: "completed", conclusion: "success" });
  });
});

describe("sync endpoints", () => {
  let env: Env;
  const call = (method: string, path: string) => worker.fetch(new Request(`http://localhost${path}`, { method }), env);
  const seedOwner = (db: any) => {
    db.prepare("INSERT INTO users (id, created_at) VALUES ('u1', '2026-01-01T00:00:00Z')").run();
    db.prepare("INSERT INTO user_identities (user_id, provider, subject, created_at) VALUES ('u1', 'cloudflare_access', ?, '2026-01-01T00:00:00Z')").run(OWNER);
    db.prepare("INSERT INTO user_provider_accounts (user_id, provider, provider_user_id, created_at) VALUES ('u1', 'duolingo', 'acct-1', '2026-01-01T00:00:00Z')").run();
  };

  beforeEach(() => {
    const t = setupTestDb();
    seedOwner(t.db);
    env = { DB: t.d1, COLLECTOR: collector() } as unknown as Env;
  });

  it("shouldAnswer503WhenTheCollectorBindingIsMissing", async () => {
    env = { ...env, COLLECTOR: undefined } as Env;
    const r = await call("POST", "/api/me/sync");
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ ok: false, code: "SYNC_NOT_CONFIGURED" });
  });

  it("shouldRequireARunIdWhenAskingForStatus", async () => {
    expect((await call("GET", "/api/me/sync/status")).status).toBe(400);
  });

  it("shouldReturnAnIntegerRunIdWhenSyncStarts", async () => {
    const r = await call("POST", "/api/me/sync");
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ ok: true, providerUserId: "acct-1", runId: 42 });
  });

  it("shouldAnswer409WithTheActiveRunAndNotStartWhenACollectorIsRunning", async () => {
    const start = vi.fn();
    env = { ...env, COLLECTOR: collector({ activeRun: async () => ({ runId: 99 }), start }) } as Env;
    const r = await call("POST", "/api/me/sync");
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ ok: false, code: "SYNC_IN_PROGRESS", runId: 99 });
    expect(start).not.toHaveBeenCalled();
  });

  it("shouldMapAnUnavailableCollectorTo502", async () => {
    env = { ...env, COLLECTOR: collector({ activeRun: async () => { throw new Error("binding down"); } }) } as Env;
    const r = await call("POST", "/api/me/sync");
    expect(r.status).toBe(502);
    expect(await r.json()).toMatchObject({ ok: false, code: "SYNC_UNAVAILABLE" });
  });

  it("shouldReturnRunStatusForTheOwner", async () => {
    const r = await call("GET", "/api/me/sync/status?runId=42");
    expect(await r.json()).toMatchObject({ ok: true, status: "completed", conclusion: "success", runId: 42, providerUserId: "acct-1" });
  });
});

// The access boundary itself: the real worker (no preset identity), same shape as accessPolicy.test.ts.
describe("sync endpoints behind the real access policy", () => {
  const SECRET = "x".repeat(48);
  const ADMIN = "owner@example.com";
  const BASE = "https://stats.example.com"; // not localhost: no dev shortcuts apply
  let real: typeof import("../src/index.ts").default;
  let env: Env;
  let cookie: string;
  const hit = (method: string, path: string, headers: Record<string, string> = {}) =>
    real.fetch(new Request(BASE + path, { method, headers, redirect: "manual" }), env);

  beforeEach(async () => {
    real = (await import("../src/index.ts")).default;
    const { createHmacSessionCodec } = await import("../src/infrastructure/auth/hmacSessionCodec.ts");
    const t = setupTestDb();
    t.db.prepare("INSERT INTO users (id, created_at) VALUES ('u1', '2026-01-01T00:00:00Z')").run();
    t.db.prepare("INSERT INTO user_identities (user_id, provider, subject, created_at) VALUES ('u1', 'cloudflare_access', ?, '2026-01-01T00:00:00Z')").run(ADMIN);
    t.db.prepare("INSERT INTO user_provider_accounts (user_id, provider, provider_user_id, created_at) VALUES ('u1', 'duolingo', 'acct-1', '2026-01-01T00:00:00Z')").run();
    env = { DB: t.d1, IMPORT_TOKEN: "machine", SESSION_SECRET: SECRET, ADMIN_EMAIL: ADMIN, ADMIN_PASSWORD_HASH: "x", COLLECTOR: collector() } as unknown as Env;
    cookie = `__Host-session=${await createHmacSessionCodec(SECRET)!.sign({ sub: ADMIN, exp: Math.floor(Date.now() / 1000) + 600 })}`;
  });

  it("shouldDenyStartingASyncWithoutASession", async () => {
    expect((await hit("POST", "/api/me/sync", { "sec-fetch-site": "same-origin" })).status).toBe(401);
  });

  it("shouldDenyStartingASyncWithOnlyTheMachineImportToken", async () => {
    expect((await hit("POST", "/api/me/sync", { authorization: "Bearer machine", "sec-fetch-site": "same-origin" })).status).toBe(401);
  });

  it("shouldRefuseStartingASyncFromAnotherOrigin", async () => {
    const r = await hit("POST", "/api/me/sync", { cookie, "sec-fetch-site": "cross-site" });
    expect(r.status).toBe(403);
  });

  it("shouldStartASyncForTheSignedInOwnerFromTheSameOrigin", async () => {
    const r = await hit("POST", "/api/me/sync", { cookie, "sec-fetch-site": "same-origin" });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ ok: true, runId: 42 });
  });

  it("shouldDenyReadingSyncStatusWithoutASession", async () => {
    expect((await hit("GET", "/api/me/sync/status?runId=42")).status).toBe(401);
  });

  it("shouldNeverEchoTheGithubTokenInResponses", async () => {
    vi.stubGlobal("fetch", async () => new Response("denied", { status: 401 }));
    const r = await hit("POST", "/api/me/sync", { cookie, "sec-fetch-site": "same-origin" });
    expect(await r.text()).not.toContain("token");
  });
});
