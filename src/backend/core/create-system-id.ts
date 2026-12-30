/**
 * System IDs: `{PREFIX}-{ULID}` via the `ulid` package.
 * Kept free of `server-only` so CLI scripts (e.g. seed-admin) can import it.
 */
import { ulid } from "ulid";

export type SystemId = string & { readonly __brand: "SystemId" };

export function createSystemId(prefix = "MAR"): SystemId {
  return `${prefix}-${ulid()}` as SystemId;
}

export function formatDisplayId(id: SystemId): string {
  return id;
}
