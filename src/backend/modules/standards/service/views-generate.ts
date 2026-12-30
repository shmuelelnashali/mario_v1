import "server-only";

import { NotFoundError } from "@/core/errors";
import { listAllTables } from "@/modules/catalog/public";

import * as repository from "../repository";
import type {
  GenerateCatalogViewSqlBody,
  GenerateCatalogViewSqlResponse,
} from "../schemas";
import { requireCatalogViewWriter } from "./shared";
import { buildCreateViewSql, type ViewSqlTable } from "./views-sql";

async function loadSqlTables(input: {
  catalogId: string;
  tableIds: readonly string[];
}): Promise<ViewSqlTable[]> {
  const byId = new Map(
    (await listAllTables(input.catalogId)).map((table) => [table.id, table]),
  );
  return input.tableIds.map((tableId) => {
    const table = byId.get(tableId);
    if (!table) {
      throw new NotFoundError("Catalog table not found");
    }
    return { id: table.id, key: table.key, sde_owner: table.sde_owner };
  });
}

/** Builds VIEW SQL text from the catalog standard. SDE execution stays open. */
export async function generateCatalogViewSql(
  request: Request,
  input: { catalogId: string; body: GenerateCatalogViewSqlBody },
): Promise<GenerateCatalogViewSqlResponse> {
  await requireCatalogViewWriter(request, input.catalogId);
  const scope = { catalogId: input.catalogId, tableIds: input.body.table_ids };
  const [tables, sources] = await Promise.all([
    loadSqlTables(scope),
    repository.listViewSourceFields(scope),
  ]);
  return {
    sql_text: buildCreateViewSql({
      name: input.body.name,
      tables,
      fieldKeys: input.body.field_keys,
      sources: sources.map((field) => ({
        tableId: field.catalog_table_id,
        fieldKey: field.field_key,
        physicalName: field.physical_name,
        dataType: field.data_type,
        typeParams: field.type_params,
      })),
    }),
  };
}
