import "server-only";

import { subscribeRunMeasurement } from "./run-measurement";

/**
 * One lookup at a time. Further measurement ticks wait for that lookup and
 * then run once more, so a large copy cannot fill the manage connection pool.
 */
export function subscribeCoalescedMeasurement(
  runId: string,
  publish: () => Promise<void>,
): () => void {
  let inFlight = 0;
  let isQueued = false;

  const start = () => {
    if (inFlight > 0) {
      isQueued = true;
      return;
    }
    inFlight += 1;
    void publish()
      .catch(() => {
        // A failed progress read must not reject the SSE listener.
      })
      .finally(() => {
        inFlight -= 1;
        if (isQueued) {
          isQueued = false;
          start();
        }
      });
  };

  return subscribeRunMeasurement(runId, start);
}
