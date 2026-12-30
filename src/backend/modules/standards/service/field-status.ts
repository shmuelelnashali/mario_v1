import "server-only";

import { ConflictError, ValidationError } from "@/core/errors";

import { fieldKeySchema, type FieldDefinitionStatus } from "../schemas";

export function assertValidFieldKey(key: string): string {
  const parsed = fieldKeySchema.safeParse(key);
  if (!parsed.success) {
    throw new ValidationError("Invalid field key", [
      { path: "key", message: "Must match ^[a-z][a-z0-9_]{0,62}$" },
    ]);
  }
  return parsed.data;
}

export function assertCanChangeKey(
  status: FieldDefinitionStatus,
  nextKey: string | undefined,
  currentKey: string,
): void {
  if (nextKey === undefined || nextKey === currentKey) {
    return;
  }
  if (status === "approved" || status === "retired") {
    throw new ConflictError("Field key cannot change after approval");
  }
  assertValidFieldKey(nextKey);
}

export function assertTransition(
  from: FieldDefinitionStatus,
  to: FieldDefinitionStatus,
): void {
  const allowed: Record<FieldDefinitionStatus, FieldDefinitionStatus[]> = {
    proposed: ["approved", "rejected"],
    rejected: ["proposed"],
    approved: ["retired"],
    retired: [],
  };
  if (!allowed[from].includes(to)) {
    throw new ConflictError(`Cannot transition from ${from} to ${to}`);
  }
}
