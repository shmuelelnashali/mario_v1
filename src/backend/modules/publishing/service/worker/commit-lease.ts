import "server-only";

import { errorFields } from "@/core/observability/error-fields";
import { logger } from "@/core/observability/logger";

import * as repo from "../../repository";

export const LEASE_SECONDS = 120;
const RENEW_MS = (LEASE_SECONDS * 1000) / 4;

export type CommitLease = {
  hold: { id: string; holder: string };
  /** Also hold these target tables; false when someone else has one. */
  takeTables(tableIds: readonly string[]): Promise<boolean>;
  /** True once another worker may have taken over. */
  isLost(): boolean;
  /** Stop renewing and free the tables. */
  end(): Promise<void>;
};

/** Keep a claimed Commit, and its tables, while the work on it goes on. */
export function keepLease(hold: { id: string; holder: string }): CommitLease {
  let tableIds: readonly string[] = [];
  let isTaken = false;
  let renewedAt = Date.now();
  // The Commit's own claim tells its holder apart from an earlier attempt.
  const tableHolder = `${hold.holder}:${hold.id}`;

  const takeTables = (ids: readonly string[]) =>
    repo.acquireTableLeases({
      tableIds: ids,
      holder: tableHolder,
      leaseSeconds: LEASE_SECONDS,
    });

  const renew = async () => {
    const startedAt = Date.now();
    try {
      const isHeld =
        (await repo.renewCommitLease(hold, LEASE_SECONDS)) &&
        (await takeTables(tableIds));
      if (isHeld) renewedAt = startedAt;
      else isTaken = true;
    } catch (error) {
      // Tried again at the next beat; isLost() turns true if none succeeds.
      logger.warn(
        { err: errorFields(error), commit_id: hold.id },
        "Lease renewal failed",
      );
    }
  };
  const timer = setInterval(() => void renew(), RENEW_MS);

  return {
    hold,
    async takeTables(ids) {
      const isAcquired = await takeTables(ids);
      if (isAcquired) tableIds = ids;
      return isAcquired;
    },
    isLost: () => isTaken || Date.now() - renewedAt > LEASE_SECONDS * 1000,
    async end() {
      clearInterval(timer);
      await repo.releaseTableLeases(tableHolder);
    },
  };
}
