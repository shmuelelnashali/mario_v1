import { configureApiClient } from "@/shared/api/client";
import { transformsList, type TransformList } from "@/shared/api/generated";
import { zTransformList } from "@/shared/api/generated/zod.gen";
import { unwrapResult } from "@/shared/api";

import { toStandardApiErrorFromResult } from "./standard-api-error";

export type { TransformList };
export type TransformItem = TransformList["items"][number];

export async function fetchTransforms(): Promise<TransformList> {
  configureApiClient();
  const result = await transformsList();
  return unwrapResult(
    result,
    (data) => zTransformList.parse(data),
    toStandardApiErrorFromResult,
  );
}
