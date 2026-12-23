import { json } from "./import.ts";
import { internalErrorResponse, mapErrorToResponse } from "./errors.ts";
import { SyncUnavailableError } from "../application/errors.ts";
import type { CollectorTriggerPort } from "../ports/collectorTriggerPort.ts";
import { requestSyncUseCase, getSyncStatusUseCase } from "../application/syncUseCases.ts";
import { resolveProviderUserId } from "../db/users.ts";

export interface SyncEnv {
  db: D1Database;
  email: string | null;
  collector: CollectorTriggerPort | null; // the service binding; null = Sync not configured on this deployment
}

// The binding already speaks the port; only its failures need the stable error.
function reachable(collector: CollectorTriggerPort): CollectorTriggerPort {
  const call = async <T>(run: () => Promise<T>): Promise<T> => {
    try { return await run(); } catch { throw new SyncUnavailableError("collector unreachable"); }
  };
  return { activeRun: () => call(() => collector.activeRun()), start: () => call(() => collector.start()), status: (id) => call(() => collector.status(id)) };
}

function deps(env: SyncEnv) {
  return { trigger: reachable(env.collector as CollectorTriggerPort), accounts: { resolveProviderUserId: (email: string) => resolveProviderUserId(env.db, email, "duolingo") } };
}

function guard(env: SyncEnv): Response | null {
  if (!env.email) return json({ ok: false, error: "unauthorized", code: "UNAUTHORIZED" }, 401);
  if (!env.collector) return json({ ok: false, error: "sync is not configured", code: "SYNC_NOT_CONFIGURED" }, 503);
  return null;
}

async function respond(run: () => Promise<unknown>): Promise<Response> {
  try {
    return json({ ok: true, ...(await run() as object) });
  } catch (e) {
    return mapErrorToResponse(e) ?? internalErrorResponse(e);
  }
}

export async function handleSyncRequest(env: SyncEnv): Promise<Response> {
  return guard(env) ?? respond(() => requestSyncUseCase(deps(env), { email: env.email as string }));
}

export async function handleSyncStatus(env: SyncEnv, url: URL): Promise<Response> {
  const denied = guard(env);
  if (denied) return denied;
  const runId = Number(url.searchParams.get("runId"));
  if (!Number.isInteger(runId) || runId <= 0) return json({ ok: false, error: "runId required" }, 400);
  return respond(() => getSyncStatusUseCase(deps(env), { email: env.email as string, runId }));
}
