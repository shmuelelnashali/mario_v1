import "server-only";

import { drizzle } from "drizzle-orm/node-postgres";

import { loadWorkDatabaseUrl } from "../config";
import { endPool, getOrCreatePool } from "./pool";
import * as workSchema from "./schema/work";

export type WorkDb = ReturnType<typeof createWorkDb>;

type GlobalWork = {
  workDb?: WorkDb;
};

function createWorkDb() {
  const pool = getOrCreatePool("workPool", loadWorkDatabaseUrl());
  return drizzle({ client: pool, schema: workSchema });
}

export function getWorkDb(): WorkDb {
  const globalState = globalThis as typeof globalThis & GlobalWork;
  globalState.workDb ??= createWorkDb();
  return globalState.workDb;
}

export async function closeWorkPool(): Promise<void> {
  const globalState = globalThis as typeof globalThis & GlobalWork;
  globalState.workDb = undefined;
  await endPool("workPool");
}
