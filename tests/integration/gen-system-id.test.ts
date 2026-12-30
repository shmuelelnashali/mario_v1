import { beforeAll, describe, expect, it } from "vitest";

import { loadWorkDatabaseUrl } from "@/core/config";
import { createSystemId } from "@/core/create-system-id";
import { getOrCreatePool } from "@/core/db/pool";

function assertSystemIdShape(id: string, prefix: string): void {
  expect(id.startsWith(`${prefix}-`)).toBe(true);
  expect(id.slice(prefix.length + 1)).toHaveLength(26);
  expect(id.slice(prefix.length + 1)).toMatch(/^[0-9A-Z]+$/);
  expect(id.slice(prefix.length + 1)).not.toMatch(/[ILOU]/);
}

describe("gen_system_id (work PG)", () => {
  let pool: ReturnType<typeof getOrCreatePool>;

  beforeAll(() => {
    pool = getOrCreatePool("workPool", loadWorkDatabaseUrl());
  });

  it("matches createSystemId PREFIX-ULID shape", async () => {
    assertSystemIdShape(createSystemId("WRK"), "WRK");

    const result = await pool.query<{ id: string }>(
      `SELECT gen_system_id('WRK') AS id`,
    );
    assertSystemIdShape(result.rows[0]?.id ?? "", "WRK");
  });
});
