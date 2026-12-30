import "server-only";

import { getCatalogById } from "@/modules/catalog/public";
import type { AuthzSnapshot } from "@/modules/identity/public";

import * as repository from "../repository";
import type {
  CatalogViewDto,
  FieldDefinitionDto,
  TableFieldDto,
} from "../schemas";
import { listVisibleFieldDefinitions } from "./fields";
import { assertCanViewCatalog, toTableFieldDto } from "./shared";
import { loadLatestViews } from "./views";

export type CatalogViewsPageData = {
  views: CatalogViewDto[];
  tableFields: TableFieldDto[];
  definitions: FieldDefinitionDto[];
};

/** Initial data of the VIEW queries screen; null when the catalog is missing. */
export async function loadCatalogViewsPage(
  snap: AuthzSnapshot,
  catalogId: string,
): Promise<CatalogViewsPageData | null> {
  assertCanViewCatalog(snap, catalogId);
  if (!(await getCatalogById(catalogId))) {
    return null;
  }
  const [views, tableFields, definitions] = await Promise.all([
    loadLatestViews(catalogId),
    repository.listFieldsForCatalog(catalogId),
    listVisibleFieldDefinitions(snap),
  ]);
  return {
    views,
    tableFields: tableFields.map(toTableFieldDto),
    definitions,
  };
}
