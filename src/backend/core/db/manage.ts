import "server-only";

import { drizzle } from "drizzle-orm/node-postgres";

import { loadManageDatabaseUrl } from "../config";
import { endPool, getOrCreatePool } from "./pool";
import * as manageSchema from "./schema/manage";

export type ManageDb = ReturnType<typeof createManageDb>;

type GlobalManage = {
  manageDb?: ManageDb;
};

function createManageDb() {
  const pool = getOrCreatePool("managePool", loadManageDatabaseUrl());
  return drizzle({ client: pool, schema: manageSchema });
}

export function getManageDb(): ManageDb {
  const globalState = globalThis as typeof globalThis & GlobalManage;
  globalState.manageDb ??= createManageDb();
  return globalState.manageDb;
}

export async function closeManagePool(): Promise<void> {
  const globalState = globalThis as typeof globalThis & GlobalManage;
  globalState.manageDb = undefined;
  await endPool("managePool");
}
