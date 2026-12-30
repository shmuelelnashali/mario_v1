/**
 * The publish worker: writes approved rows to the external target database.
 * A process of its own, so that a web restart never cuts a publish short.
 * SIGTERM/SIGINT: finishes the batch it is writing, then exits.
 *
 * Usage: pnpm publish-worker
 */
import { closeManagePool } from "@/core/db/manage";
import { closeWorkPool } from "@/core/db/work";
import { errorFields } from "@/core/observability/error-fields";
import { logger } from "@/core/observability/logger";
import { runPublishWorker } from "@/modules/publishing/service/worker/run-worker";

const controller = new AbortController();
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => controller.abort());
}

async function main(): Promise<void> {
  try {
    await runPublishWorker(controller.signal);
  } catch (error) {
    logger.fatal({ err: errorFields(error) }, "Publish worker failed to run");
    process.exitCode = 1;
  } finally {
    await Promise.all([closeManagePool(), closeWorkPool()]);
  }
}

void main();
