import "server-only";

import type { FieldTypesOptions } from "../schemas";
import { buildFieldTypesOptions } from "./field-types";
import { requireActor } from "./shared";

/** Authenticated catalog of data types + cast matrix for UI forms. */
export async function getFieldTypesOptions(
  request: Request,
): Promise<FieldTypesOptions> {
  await requireActor(request);
  return buildFieldTypesOptions();
}
