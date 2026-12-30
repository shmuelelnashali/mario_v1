/**
 * A work row's failed check, as stored on the row (`validation_issues`).
 * The API copy is `datasets/schemas/validation.ts`; keep the two in step.
 */
import "server-only";

export type ValidationCheckType =
  /** System checks, always on: the value fits the field's type / list. */
  | "type"
  | "allowed"
  /** The catalog's table routes would put the row in another table. */
  | "route"
  | "required"
  | "range"
  | "regex"
  | "transform"
  | "length"
  | "forbidden"
  | "unique";

export type ValidationIssue = {
  /** Work column (field key) that failed. */
  field: string;
  /** The library rule; none for the system checks and the route warning. */
  rule_id?: string;
  check: ValidationCheckType;
  severity: "error" | "warning";
  reason:
    | "empty"
    | "not_number"
    | "too_small"
    | "too_big"
    | "too_short"
    | "too_long"
    | "no_match"
    | "forbidden"
    | "duplicate"
    | "bad_type"
    | "bad_geometry"
    | "not_allowed"
    | "route_mismatch";
  /** The value checked, trimmed; for route_mismatch, the route's name. */
  value?: string;
  /**
   * The bound that was crossed, the pattern's hint, the field's data type, or
   * (route_mismatch) the name of the table the route points to.
   */
  limit?: number | string;
  /** Duplicate: how many rows hold the value. */
  count?: number;
  /** The field rule's own message, if set. */
  message?: string;
};
