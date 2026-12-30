import "server-only";

import { DomainError } from "@/core/errors";

export class SystemNotReadyError extends DomainError {
  constructor(detail: string) {
    super("system_not_ready", detail, {
      status: 503,
      title: "System not ready",
      type: "https://mario.local/problems/system-not-ready",
      // Clients get a stable message; internals go to logs only.
      exposeDetail: true,
    });
    this.name = "SystemNotReadyError";
  }
}
