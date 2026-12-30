import { configureApiClient } from "@/shared/api/client";
import {
  fieldTypesOptions,
  type FieldTypesOptions,
} from "@/shared/api/generated";
import { zFieldTypesOptions } from "@/shared/api/generated/zod.gen";
import { unwrapResult } from "@/shared/api";

import { toStandardApiErrorFromResult } from "./standard-api-error";

export type { FieldTypesOptions };

export async function fetchFieldTypes(): Promise<FieldTypesOptions> {
  configureApiClient();
  const result = await fieldTypesOptions();
  return unwrapResult(
    result,
    (data) => zFieldTypesOptions.parse(data),
    toStandardApiErrorFromResult,
  );
}
