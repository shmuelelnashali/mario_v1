import "server-only";

function rootCause(error: Error): Error {
  let current = error;
  while (current.cause instanceof Error) current = current.cause;
  return current;
}

/**
 * An error as plain fields for a log record, which keeps nothing of an Error
 * object. The message is the root cause's: a failed query's own message
 * repeats its parameters, and those are the rows' values.
 */
export function errorFields(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) return { type: typeof error };
  const root = rootCause(error);
  const frames = (error.stack ?? "")
    .split("\n")
    .filter((line) => /^\s+at /.test(line));
  return {
    type: error.name,
    message: root.message.split("\n")[0],
    ...("code" in root ? { code: root.code } : {}),
    stack: frames.join("\n"),
  };
}
