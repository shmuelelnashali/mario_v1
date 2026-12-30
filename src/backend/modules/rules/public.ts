import "server-only";

import * as repository from "./repository";
import { toFieldRuleDto, toRuleDto, toTableRouteDto } from "./service/shared";

export type { FieldRuleDto, RuleDto, TableRouteDto } from "./schemas";
export { listFieldRuleIssuesForFieldType } from "./service/link-checks";
export {
  checksFingerprint,
  hasChecks,
  linkDefaultRequired,
  listUniquePeers,
  revalidateWorkRows,
  validateWorkTable,
  type ValidationIssue,
  type ValidationRunResult,
} from "./service/work-validation";

/** Other modules: load a library rule by id (null if missing). */
export async function findRuleById(ruleId: string) {
  const row = await repository.findRuleById(ruleId);
  return row ? toRuleDto(row) : null;
}

/** Other modules: every field rule (fills and checks) of a catalog. */
export async function listFieldRulesForCatalog(catalogId: string) {
  const rows = await repository.listFieldRulesForCatalog({ catalogId });
  return rows.map(toFieldRuleDto);
}

/** Other modules: every table route of a catalog (ordered by rank). */
export async function listTableRoutesForCatalog(catalogId: string) {
  const rows = await repository.listTableRoutes(catalogId);
  return rows.map(toTableRouteDto);
}

/**
 * After rows get a target table: copy in what the Dataset's column fills
 * recorded for that table, then fill those rows from the catalog's rules.
 */
export async function rerunRulesForRows(input: {
  datasetId: string;
  rowIds: string[];
}): Promise<void> {
  const { applyColumnMappingsToRows } =
    await import("./service/runs/mapping-fill");
  const { runFill } = await import("./service/runs/fill-run");
  await applyColumnMappingsToRows(input);
  await runFill(input);
}

/** The Dataset's column mappings, for the deletion of the Dataset. */
export async function deleteDatasetColumnMappings(
  datasetId: string,
): Promise<void> {
  await repository.deleteDatasetColumnMappings(datasetId);
}
