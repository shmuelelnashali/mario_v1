import "server-only";

import pino, { type Logger } from "pino";

import { loadLogLevel } from "../config";
import { getRequestContext } from "./context";
import { redactRecord } from "./redact";

function buildLogger(): Logger {
  return pino({
    level: loadLogLevel(),
    base: { service: "mario" },
    timestamp: pino.stdTimeFunctions.isoTime,
    mixin() {
      const ctx = getRequestContext();
      if (!ctx) {
        return {};
      }
      return {
        trace_id: ctx.trace_id,
        method: ctx.method,
        path: ctx.path,
        ...(ctx.user_id ? { user_id: ctx.user_id } : {}),
      };
    },
    formatters: {
      level(label) {
        return { level: label };
      },
    },
    hooks: {
      logMethod(inputArgs, method) {
        if (
          inputArgs.length > 0 &&
          typeof inputArgs[0] === "object" &&
          inputArgs[0] !== null &&
          !(inputArgs[0] instanceof Error)
        ) {
          const [obj, ...rest] = inputArgs;
          return method.apply(this, [
            redactRecord(obj as Record<string, unknown>),
            ...rest,
          ]);
        }
        return method.apply(this, inputArgs);
      },
    },
  });
}

/** Process-wide structured logger. Request fields come from ALS mixin. */
export const logger: Logger = buildLogger();
