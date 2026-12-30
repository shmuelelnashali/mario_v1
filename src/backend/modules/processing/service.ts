import "server-only";

import { z } from "zod";

import { requireUserFromRequest } from "@/modules/identity/public";

import type { TransformItem, TransformKey, TransformList } from "./schemas";

const emptyParams = z.object({});

const joinParams = z.object({
  separator: z.string().max(20).default(" "),
  columns: z.array(z.string().min(1)).min(1).max(20),
});

const xyParams = z.object({
  x_column: z.string().min(1),
  y_column: z.string().min(1),
  srid: z.number().int().optional(),
});

const paramSchemas: Record<TransformKey, z.ZodType<Record<string, unknown>>> = {
  trim_text: emptyParams,
  to_upper: emptyParams,
  join_generic_columns: joinParams,
  xy_to_wkt: xyParams,
  wkt_last_point: emptyParams,
  guid_generator: emptyParams,
  is_number: emptyParams,
  is_wkt: emptyParams,
  geocoder: emptyParams,
  translator: emptyParams,
};

const items: TransformItem[] = [
  {
    key: "trim_text",
    label: "Trim text",
    runs: true,
    input_types: ["text"],
    output_type: "text",
    params_keys: [],
  },
  {
    key: "to_upper",
    label: "Uppercase",
    runs: true,
    input_types: ["text"],
    output_type: "text",
    params_keys: [],
  },
  {
    key: "join_generic_columns",
    label: "Join columns",
    runs: true,
    input_types: ["text"],
    output_type: "text",
    params_keys: ["separator", "columns"],
  },
  {
    key: "xy_to_wkt",
    label: "XY to WKT",
    runs: true,
    input_types: ["text", "double"],
    output_type: "wkt",
    params_keys: ["x_column", "y_column", "srid"],
  },
  {
    key: "wkt_last_point",
    label: "WKT last point",
    runs: true,
    input_types: ["wkt", "text"],
    output_type: "wkt",
    params_keys: [],
  },
  {
    key: "guid_generator",
    label: "Generate GUID",
    runs: true,
    input_types: ["text", "guid"],
    output_type: "guid",
    params_keys: [],
  },
  {
    key: "is_number",
    label: "Is number",
    runs: true,
    input_types: ["text"],
    output_type: "bool",
    params_keys: [],
  },
  {
    key: "is_wkt",
    label: "Is WKT",
    runs: true,
    input_types: ["text", "wkt"],
    output_type: "bool",
    params_keys: [],
  },
  {
    key: "geocoder",
    label: "Geocoder",
    runs: false,
    input_types: ["text"],
    output_type: "wkt",
    params_keys: [],
  },
  {
    key: "translator",
    label: "Translator",
    runs: false,
    input_types: ["text"],
    output_type: "text",
    params_keys: [],
  },
];

// nosemgrep: mario.service-must-mention-authz -- pure catalog lookup, no actor or data access
export function listTransformItems(): TransformItem[] {
  return items;
}

// nosemgrep: mario.service-must-mention-authz -- pure catalog lookup, no actor or data access
export function getTransformItem(key: string): TransformItem | undefined {
  return items.find((item) => item.key === key);
}

// nosemgrep: mario.service-must-mention-authz -- pure catalog lookup, no actor or data access
export function parseTransformParams(
  key: TransformKey,
  raw: unknown,
): Record<string, unknown> {
  return paramSchemas[key].parse(raw ?? {});
}

// nosemgrep: mario.service-must-mention-authz -- pure catalog lookup, no actor or data access
export function isRunnableTransform(key: string): boolean {
  return getTransformItem(key)?.runs === true;
}

export async function getTransformList(
  request: Request,
): Promise<TransformList> {
  await requireUserFromRequest(request);
  return { items: listTransformItems() };
}
