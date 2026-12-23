import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { buildProductionConfig } from "../scripts/makeProductionConfig.ts";

const PLACEHOLDER = "00000000-0000-0000-0000-000000000000";
const REAL = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const base = () => ({ name: "meridian", d1_databases: [{ binding: "DB", database_name: "meridian", database_id: PLACEHOLDER, migrations_dir: "./migrations" }] });
const env = (over: Record<string, string | undefined> = {}) => ({ D1_DATABASE_ID: REAL, COLLECTOR_SERVICE: "my-collector", ...over });

describe("buildProductionConfig", () => {
  it("shouldPutTheRealDatabaseIdAndTheCollectorBindingIntoTheConfig", () => {
    const cfg = buildProductionConfig(base(), env()) as any;
    expect(cfg.d1_databases[0].database_id).toBe(REAL);
    expect(cfg.services).toEqual([{ binding: "COLLECTOR", service: "my-collector" }]);
    expect(cfg.name).toBe("meridian");
  });

  it("shouldNotMutateTheTrackedConfig", () => {
    const b = base();
    buildProductionConfig(b, env());
    expect(b.d1_databases[0]!.database_id).toBe(PLACEHOLDER);
  });

  it.each([[undefined], [""], [PLACEHOLDER], ["not-a-uuid"], [REAL.toUpperCase()]])("shouldRefuseWhenTheDatabaseIdIs %s", (id) => {
    expect(() => buildProductionConfig(base(), env({ D1_DATABASE_ID: id }))).toThrow(/D1_DATABASE_ID/);
  });

  it("shouldRefuseToBuildFromAConfigThatIsNotThePublicPlaceholder", () => {
    const b = base();
    b.d1_databases[0]!.database_id = REAL;
    expect(() => buildProductionConfig(b, env())).toThrow(/placeholder/);
  });

  it("shouldRefuseWhenThereIsNoDbBinding", () => {
    expect(() => buildProductionConfig({ name: "meridian", d1_databases: [] }, env())).toThrow(/placeholder/);
  });

  it("shouldRefuseWhenTheCollectorServiceIsMissing", () => {
    expect(() => buildProductionConfig(base(), env({ COLLECTOR_SERVICE: "" }))).toThrow(/COLLECTOR_SERVICE/);
  });

  it("shouldKeepTheAssetsBindingWhenTheTrackedConfigHasIt", () => {
    const tracked = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url).pathname, "utf8"));
    const cfg = buildProductionConfig(tracked, env()) as any;
    expect(cfg.assets).toEqual({ directory: "./web/dist/browser", binding: "ASSETS", run_worker_first: true });
  });

  it("shouldAcceptTheTrackedWranglerConfigAsItsBase", () => {
    const tracked = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url).pathname, "utf8"));
    expect(() => buildProductionConfig(tracked, env())).not.toThrow();
  });
});
