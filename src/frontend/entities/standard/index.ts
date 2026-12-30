export { FieldsApiError } from "./api/fields-api-error";
export { useFieldDefinitions } from "./api/use-field-definitions";
export {
  useApproveFieldDefinition,
  useCreateFieldDefinition,
  useRejectFieldDefinition,
  useResubmitFieldDefinition,
  useRetireFieldDefinition,
  useUpdateFieldDefinition,
} from "./api/use-field-definition-mutations";
export { applyFieldsError } from "./lib/apply-fields-error";
export { fieldsErrorMessage } from "./lib/fields-error-message";
export { invalidateFieldsOnStale } from "./lib/invalidate-on-stale";
export type { FieldDefinition } from "./api/fields-api";
export type { TableFieldRow } from "./lib/table-field-rows";
export { toTableFieldRows } from "./lib/table-field-rows";
export { TableFieldsTable } from "./ui/table-fields-table";
export { FieldDefinitionsTable } from "./ui/field-definitions-table";

// J3 — standard editor (table fields, values, nodes)
export { StandardApiError } from "./api/standard-api-error";
export {
  useFieldNodes,
  useFieldTypes,
  useFieldValues,
  useTableFields,
} from "./api/use-standard-queries";
export {
  useCreateFieldNode,
  useCreateFieldValue,
  useCreateTableField,
  useDeleteFieldNode,
  useDeleteFieldValue,
  useDeleteTableField,
  usePatchFieldValue,
  usePatchTableField,
} from "./api/use-standard-mutations";
export { applyStandardError } from "./lib/apply-standard-error";
export {
  fieldChain,
  groupNodesByParent,
  isFloatingNode,
  parentFieldCandidates,
  type NodeWithValue,
  type ParentGroup,
} from "./lib/hierarchy";
export { invalidateStandardOnStale } from "./lib/invalidate-standard-on-stale";
export {
  standardErrorMessage,
  unexpectedTraceId,
} from "./lib/standard-error-message";
export type { TableFieldNode, TableFieldValue } from "./api/hierarchy-api";
export type { TableField } from "./api/table-fields-api";
export type { FieldTypesOptions } from "./api/field-types-api";
export { TypeParamsForm, type TypeParamsValue } from "./ui/type-params-form";
export { HierarchyPreview } from "./ui/hierarchy-preview";
export { FieldStatusBadge } from "./ui/field-status-badge";

// Rules: library, field rules, table routes; catalog VIEW queries
export {
  useCatalogViews,
  useCatalogViewVersions,
} from "./api/use-views-queries";
export {
  useFieldRules,
  useRules,
  useTableRoutes,
  useTransforms,
} from "./api/use-rules-queries";
export {
  useCopyRule,
  useCreateFieldRule,
  useCreateRule,
  useCreateTableRoute,
  useDeleteFieldRule,
  useDeleteRule,
  useDeleteTableRoute,
  usePatchFieldRule,
  usePatchRule,
  usePatchTableRoute,
} from "./api/use-rules-mutations";
export type { CreateRuleBody, PatchRuleBody, Rule } from "./api/rules-api";
export type {
  CreateFieldRuleBody,
  FieldRule,
  PatchFieldRuleBody,
} from "./api/field-rules-api";
export type {
  CreateTableRouteBody,
  PatchTableRouteBody,
  TableRoute,
} from "./api/table-routes-api";
export type { CatalogView, CatalogViewVersion } from "./api/views-api";
export {
  useDeleteCatalogViewVersion,
  useGenerateCatalogViewSql,
  useIsCatalogViewWriting,
  useSaveCatalogView,
} from "./api/use-view-mutations";
export {
  collectViewSourceFields,
  isGeometryField,
  REQUIRED_VIEW_FIELD_KEYS,
  viewVersionFieldKeys,
  type ViewSourceField,
} from "./lib/view-source-fields";
export type { TransformItem } from "./api/transforms-api";
export { rulesErrorMessage } from "./lib/rules-error-message";
export {
  findRequiredLink,
  findRequiredRule,
  type RequiredLinkState,
} from "./lib/required-link";
export { compatibleRules, isFieldRuleCompatible } from "./lib/compatible-rules";
