import "server-only";

/** Failures of the connection or of the server's state, not of what was sent. */
const TRANSIENT_CODES = new Set([
  "ORA-00054",
  "ORA-00060",
  "ORA-01033",
  "ORA-01034",
  "ORA-01089",
  "ORA-03113",
  "ORA-03114",
  "ORA-03135",
  "ORA-12170",
  "ORA-12514",
  "ORA-12516",
  "ORA-12518",
  "ORA-12519",
  "ORA-12520",
  "ORA-12528",
  "ORA-12537",
  "ORA-12541",
  "ORA-12543",
  "NJS-123",
  "NJS-500",
  "NJS-501",
  "NJS-503",
  "NJS-510",
  "NJS-511",
  "NJS-521",
  "DPI-1010",
  "DPI-1067",
  "DPI-1080",
]);

const CODE_PATTERN = /\b(?:ORA|NJS|DPI)-\d+/;

/**
 * The first Oracle or driver code in a message. Read from the text: the
 * driver leaves the numeric code of batch errors empty.
 */
export function oracleErrorCode(message: string): string | null {
  return CODE_PATTERN.exec(message)?.[0] ?? null;
}

/** First line only: later lines can repeat the row's values. */
export function oracleErrorSummary(message: string): string {
  return (message.split("\n")[0] ?? "").trim();
}

/** `OWNER.NAME` of the constraint or index an ORA-00001 names, if it does. */
export function violatedConstraint(message: string): string | null {
  return /unique constraint \(([^)]+)\)/i.exec(message)?.[1] ?? null;
}

export class OracleError extends Error {
  readonly code: string | null;
  readonly isTransient: boolean;

  constructor(cause: unknown) {
    const message = cause instanceof Error ? cause.message : String(cause);
    super(oracleErrorSummary(message), { cause });
    this.name = "OracleError";
    this.code = oracleErrorCode(message);
    this.isTransient = this.code !== null && TRANSIENT_CODES.has(this.code);
  }
}
