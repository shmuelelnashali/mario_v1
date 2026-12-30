import "server-only";

import { withManageUow } from "@/core/db/uow";
import { ValidationError } from "@/core/errors";
import { createSystemId } from "@/core/ids";
import { listActiveTables } from "@/modules/catalog/public";

import * as repository from "../repository";
import type { CatalogViewDto, SaveCatalogViewBody } from "../schemas";
import { requireCatalogViewWriter } from "./shared";
import { toViewDto } from "./views";
import { collectSourceColumns } from "./views-fields";
import { validateViewSave } from "./views-validate";

/**
 * Stores a new immutable version under the group named by the query.
 * Extracting the SDE schema from FROM, granting SELECT to the VIEW owner, and
 * running the query against SDE (syntax and empty result) wait for the SDE
 * connection. Audit logging of saves is not opened.
 */
export async function saveCatalogView(
  request: Request,
  input: { catalogId: string; body: SaveCatalogViewBody },
): Promise<CatalogViewDto> {
  const snap = await requireCatalogViewWriter(request, input.catalogId);

  const { body } = input;
  const [tables, sources] = await Promise.all([
    listActiveTables(input.catalogId),
    repository.listViewSourceFields({
      catalogId: input.catalogId,
      tableIds: body.table_ids,
    }),
  ]);
  const issues = validateViewSave({
    body,
    activeTableIds: tables.map((table) => table.id),
    availableFields: sources.map((field) => ({
      key: field.field_key,
      physicalName: field.physical_name,
      dataType: field.data_type,
    })),
  });
  if (issues.length > 0) {
    throw new ValidationError("View cannot be saved", issues);
  }

  const description = body.description?.trim() ?? "";
  const saved = await withManageUow((tx) =>
    repository.appendViewVersion(
      {
        newViewId: createSystemId("VWS"),
        versionId: createSystemId("VWV"),
        catalogId: input.catalogId,
        name: body.name,
        alias: body.alias.trim(),
        description: description === "" ? null : description,
        sqlText: body.sql_text,
        geometryFieldKey: body.geometry_field_key,
        tableIds: body.table_ids,
        fields: body.field_keys.map((fieldKey, index) => ({
          field_key: fieldKey,
          sort_order: index,
        })),
        sourceColumns: collectSourceColumns({
          tableIds: body.table_ids,
          fieldKeys: body.field_keys,
          sources,
        }),
        createdBy: snap.user.id,
      },
      tx,
    ),
  );
  return toViewDto(saved.view, saved.version);
}
