import type { CatalogTable } from "@/entities/catalog";
import type {
  CatalogView,
  FieldDefinition,
  TableField,
} from "@/entities/standard";

export type CatalogViewsInitialData = {
  views: { items: CatalogView[] };
  tables: { items: CatalogTable[] };
  tableFields: { items: TableField[] };
  definitions: { items: FieldDefinition[] };
};
