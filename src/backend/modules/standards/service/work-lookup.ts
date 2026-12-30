import "server-only";

import type { StandardSnapshot } from "./snapshot";
import * as repository from "../repository";
import { loadStandardSnapshot } from "./snapshot-load";

function pathKey(pathCodes: string[]): string {
  return pathCodes.join("\u0001");
}

function collectPathRows(
  catalogId: string,
  snapshot: StandardSnapshot,
  tableIdByKey: Map<string, string>,
): repository.WorkLookupPathRow[] {
  const uniquePaths = new Map<string, repository.WorkLookupPathRow>();

  for (const node of snapshot.nodes) {
    const targetTableId = tableIdByKey.get(node.table_key);
    if (!targetTableId) continue;
    const pathCodes =
      node.path_codes.length > 0 ? node.path_codes : [node.code];
    const key = `${targetTableId}|${node.field_key}|${pathKey(pathCodes)}`;
    uniquePaths.set(key, {
      catalogId,
      targetTableId,
      fieldKey: node.field_key,
      pathCodes,
      pathKey: pathKey(pathCodes),
    });
  }
  return [...uniquePaths.values()];
}

/**
 * One row per allowed (field, code, parent field, parent code). The tree can
 * hold the same pair more than once: a code that sits under two fathers with
 * the same code (LAWN under two different grandfathers) brings its children
 * twice. The lookup keeps the pair once — its primary key says so.
 */
function collectNodeRows(
  catalogId: string,
  snapshot: StandardSnapshot,
  tableIdByKey: Map<string, string>,
): repository.WorkLookupNodeRow[] {
  const uniqueNodes = new Map<string, repository.WorkLookupNodeRow>();
  for (const node of snapshot.nodes) {
    const targetTableId = tableIdByKey.get(node.table_key);
    if (!targetTableId) continue;
    const parentFieldKey = node.parent_field_key ?? "";
    const parentCode = node.parent_code ?? "";
    const key = [
      targetTableId,
      node.field_key,
      node.code,
      parentFieldKey,
      parentCode,
    ].join("\u0001");
    if (uniqueNodes.has(key)) continue;
    uniqueNodes.set(key, {
      catalogId,
      targetTableId,
      fieldKey: node.field_key,
      code: node.code,
      parentFieldKey,
      parentCode,
      isFloating: node.is_floating,
      sortOrder: node.sort_order,
    });
  }
  return [...uniqueNodes.values()];
}

/** The work-side lookup rows of a catalog's standard. Pure. */
export function toLookupRows(
  catalogId: string,
  snapshot: StandardSnapshot,
): repository.WorkLookupRows {
  const tableIdByKey = new Map(
    snapshot.tables.map((t) => [t.table_key, t.table_id] as const),
  );

  const nodeRows = collectNodeRows(catalogId, snapshot, tableIdByKey);

  const pathRows = collectPathRows(catalogId, snapshot, tableIdByKey);

  const typeRows = snapshot.fields.flatMap((field) => {
    const targetTableId = tableIdByKey.get(field.table_key);
    if (!targetTableId) return [];
    return [
      {
        catalogId,
        targetTableId,
        fieldKey: field.field_key,
        dataType: field.data_type,
        typeParams: field.type_params,
      },
    ];
  });

  return { nodeRows, pathRows, typeRows };
}

/** Rebuild the work-side lookup of a catalog from its live standard. */
export async function ensureStandardLookupLoaded(
  catalogId: string,
): Promise<void> {
  await repository.replaceStandardLookupRows(catalogId, async () =>
    toLookupRows(catalogId, await loadStandardSnapshot(catalogId)),
  );
}
