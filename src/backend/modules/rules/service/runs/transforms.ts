import "server-only";

import { ZodError } from "zod";

import {
  getTransformItem,
  isRunnableTransform,
  parseTransformParams,
  type TransformKey,
} from "@/modules/processing/public";

import { asText } from "@/core/text";

type TransformOk = { ok: true; value: string };
type TransformFail = { ok: false; reason: string };

function runSimple(
  key: string,
  sourceValue: string,
): TransformOk | TransformFail | null {
  if (key === "trim_text") return { ok: true, value: sourceValue.trim() };
  if (key === "to_upper") return { ok: true, value: sourceValue.toUpperCase() };
  if (key === "guid_generator") return { ok: true, value: crypto.randomUUID() };
  if (key === "is_number") {
    const n = Number(sourceValue.trim());
    const isNumber = Number.isFinite(n) && sourceValue.trim() !== "";
    return { ok: true, value: isNumber ? "true" : "false" };
  }
  if (key === "is_wkt") {
    const isWkt = /^(POINT|LINESTRING|POLYGON|MULTI)/i.test(sourceValue.trim());
    return { ok: true, value: isWkt ? "true" : "false" };
  }
  return null;
}

function runJoin(
  params: Record<string, unknown>,
  row: Record<string, string>,
): TransformOk {
  const columns = Array.isArray(params.columns)
    ? params.columns.map((c) => asText(c))
    : [];
  const sep = asText(params.separator) || " ";
  return { ok: true, value: columns.map((c) => asText(row[c])).join(sep) };
}

function runGeo(input: {
  key: string;
  params: Record<string, unknown>;
  sourceValue: string;
  row: Record<string, string>;
}): TransformOk | TransformFail {
  if (input.key === "xy_to_wkt") {
    const x = asText(input.row[asText(input.params.x_column)]).trim();
    const y = asText(input.row[asText(input.params.y_column)]).trim();
    if (!x || !y) return { ok: false, reason: "xy_missing" };
    return { ok: true, value: `POINT(${x} ${y})` };
  }
  const match = input.sourceValue.match(
    /(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\)?\s*$/,
  );
  if (!match) return { ok: false, reason: "not_a_line" };
  return { ok: true, value: `POINT(${match[1]} ${match[2]})` };
}

/**
 * Params that stopped fitting the transform (a library rule's defaults were
 * edited after the field rule was saved) skip the fill instead of failing the run.
 */
function safeParseParams(
  key: string,
  raw: Record<string, unknown>,
): Record<string, unknown> | null {
  try {
    return parseTransformParams(key as TransformKey, raw);
  } catch (error) {
    if (error instanceof ZodError) return null;
    throw error;
  }
}

/** Closed runnable transforms for suggestion value/bool sources. */
export function runTransform(input: {
  key: string;
  params: Record<string, unknown>;
  sourceValue: string;
  row: Record<string, string>;
}): TransformOk | TransformFail {
  if (!isRunnableTransform(input.key)) {
    return { ok: false, reason: "transform_not_runnable" };
  }
  if (!getTransformItem(input.key)) {
    return { ok: false, reason: "unknown_transform" };
  }
  const parsed = safeParseParams(input.key, input.params);
  if (!parsed) return { ok: false, reason: "invalid_params" };
  const params = parsed;
  const simple = runSimple(input.key, input.sourceValue);
  if (simple) return simple;
  if (input.key === "join_generic_columns") {
    return runJoin(params, input.row);
  }
  if (input.key === "xy_to_wkt" || input.key === "wkt_last_point") {
    return runGeo({
      key: input.key,
      params,
      sourceValue: input.sourceValue,
      row: input.row,
    });
  }
  return { ok: false, reason: "unsupported_transform" };
}
