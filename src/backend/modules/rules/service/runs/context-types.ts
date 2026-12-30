import "server-only";

import type { RawColumnRef } from "@/core/physical";
import type {
  StandardSnapshot,
  TableFieldRef,
} from "@/modules/standards/public";

import type { FieldRuleDto, RuleDto, TableRouteDto } from "../../schemas";

export type FieldMeta = {
  field_key: string;
  physical_name: string;
  data_type: string;
  type_params: Record<string, unknown>;
  is_id: boolean;
  catalog_table_id: string;
  parent_field_key: string | null;
};

export type RunContext = {
  catalogId: string;
  datasetId: string;
  /** Live standard of the catalog, loaded once per run. */
  snapshot: StandardSnapshot;
  rawTable: string;
  workTable: string;
  rawColumns: readonly RawColumnRef[];
  fieldKeys: string[];
  fields: FieldMeta[];
  tables: Array<{ id: string; name: string }>;
  /** Limits the run to these work rows; the whole Dataset when absent. */
  rowIds?: readonly string[];
  /** Records progress between batches; throws when the run was cancelled. */
  checkpoint?: (progress: number) => Promise<void>;
  /** Target fields of the loaded fills that the work table has. */
  tableFieldsById: Map<string, TableFieldRef>;
  /** Active fills, in application order (rank, then table order, then id). */
  fills: FieldRuleDto[];
  /** Active routes by rank. */
  routes: TableRouteDto[];
  rulesById: Map<string, RuleDto>;
};
