import "server-only";

import type { ManageDb } from "./manage";
import { getManageDb } from "./manage";
import type { WorkDb } from "./work";
import { getWorkDb } from "./work";

export type ManageTx = Parameters<Parameters<ManageDb["transaction"]>[0]>[0];
export type WorkTx = Parameters<Parameters<WorkDb["transaction"]>[0]>[0];

export type DbClient = ManageTx;

export function withManageUow<T>(fn: (tx: ManageTx) => Promise<T>): Promise<T> {
  return getManageDb().transaction((tx) => fn(tx));
}

export function withWorkUow<T>(fn: (tx: WorkTx) => Promise<T>): Promise<T> {
  return getWorkDb().transaction((tx) => fn(tx));
}
