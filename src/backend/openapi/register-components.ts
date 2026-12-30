import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";

import {
  createCatalogBodySchema,
  createCatalogTableBodySchema,
  catalogListResponseSchema,
  catalogSchema,
  catalogTableListResponseSchema,
  catalogTableSchema,
  patchCatalogBodySchema,
  patchCatalogTableBodySchema,
} from "@/modules/catalog/schemas";
import {
  createFieldDefinitionBodySchema,
  createTableFieldBodySchema,
  createTableFieldNodeBodySchema,
  createTableFieldValueBodySchema,
  fieldDefinitionListResponseSchema,
  fieldDefinitionSchema,
  fieldTypesOptionsSchema,
  hierarchyOptionsResponseSchema,
  patchFieldDefinitionBodySchema,
  patchTableFieldBodySchema,
  patchTableFieldNodeBodySchema,
  patchTableFieldValueBodySchema,
  rejectFieldDefinitionBodySchema,
  tableFieldListResponseSchema,
  tableFieldNodeListResponseSchema,
  tableFieldNodeSchema,
  tableFieldSchema,
  tableFieldValueListResponseSchema,
  tableFieldValueSchema,
  catalogViewListResponseSchema,
  catalogViewSchema,
  catalogViewVersionListResponseSchema,
  catalogViewVersionSchema,
  generateCatalogViewSqlBodySchema,
  generateCatalogViewSqlResponseSchema,
  saveCatalogViewBodySchema,
} from "@/modules/standards/schemas";
import {
  createTeamBodySchema,
  createUserBodySchema,
  globalActionSchema,
  globalPermissionBodySchema,
  loginBodySchema,
  meResponseSchema,
  particularActionSchema,
  patchTeamBodySchema,
  patchUserBodySchema,
  putTeamMemberBodySchema,
  teamCatalogListResponseSchema,
  teamListResponseSchema,
  teamMemberListResponseSchema,
  teamMemberPermissionBodySchema,
  teamSchema,
  userListItemSchema,
  userListResponseSchema,
} from "@/modules/identity/schemas";
import { transformListSchema } from "@/modules/processing/schemas";
import {
  datasetSchema,
  rowSelectionBodySchema,
  setTargetTableBodySchema,
  duplicateLineEndBodySchema,
  patchCellBodySchema,
  selectionCellsBodySchema,
  returnRowsBodySchema,
  sendSelectionBodySchema,
  patchCellResponseSchema,
  rowActionResultSchema,
  datasetOptionsResponseSchema,
  textConditionSchema,
  numberConditionSchema,
  combinedConditionSchema,
  columnFilterSchema,
  rowsQueryBodySchema,
  datasetRowSchema,
  datasetRowsPageSchema,
  selectionStateSchema,
  selectionRoundBodySchema,
  selectionRowBodySchema,
  selectionSummaryBodySchema,
  selectionSummarySchema,
  locateRowBodySchema,
  rowLocationSchema,
  identifyFeatureBodySchema,
  identifiedFeatureSchema,
  datasetFeatureSchema,
  createAreaBodySchema,
  createdAreaSchema,
  createdMapViewSchema,
  createMapViewBodySchema,
  drawnAreaSchema,
  validationIssueSchema,
  validationRunResultSchema,
  validationStateSchema,
} from "@/modules/datasets/schemas";
import {
  commitDetailSchema,
  commitListResponseSchema,
  retryCommitBodySchema,
} from "@/modules/publishing/schemas";
import { runSchema, suggestionRunBodySchema } from "@/modules/runs/schemas";
import {
  createFieldRuleBodySchema,
  createRuleBodySchema,
  createTableRouteBodySchema,
  fieldRuleListResponseSchema,
  fieldRuleSchema,
  patchFieldRuleBodySchema,
  patchRuleBodySchema,
  patchTableRouteBodySchema,
  ruleListResponseSchema,
  ruleSchema,
  tableRouteListResponseSchema,
  tableRouteSchema,
  columnFillBodySchema,
  columnMappingListSchema,
  columnMappingSchema,
} from "@/modules/rules/schemas";
import {
  ingestionColumnConfigSchema,
  uploadResponseSchema,
  uploadListItemSchema,
  uploadListResponseSchema,
  createUploadBatchBodySchema,
  uploadBatchResponseSchema,
  uploadBatchListItemSchema,
  uploadBatchListResponseSchema,
  uploadBatchDetailSchema,
  inspectResponseSchema,
  associationBodySchema,
  importResponseSchema,
  fileServiceMetadataBodySchema,
  fileServiceMetadataResponseSchema,
  fileServiceSourcesResponseSchema,
  fileServiceUploadBodySchema,
  fileServiceUploadsResponseSchema,
} from "@/modules/uploads/schemas";
import {
  healthResponseSchema,
  readyResponseSchema,
} from "@/modules/system/schemas";

import { okResponseSchema, problemDetailsSchema } from "./shared";

const ACCESS_COOKIE = "mario_access";
const REFRESH_COOKIE = "mario_refresh";

export function registerComponents(registry: OpenAPIRegistry) {
  registry.registerComponent("securitySchemes", "cookieAuth", {
    type: "apiKey",
    in: "cookie",
    name: ACCESS_COOKIE,
    description: "HttpOnly JWT access cookie set by login/refresh.",
  });

  registry.registerComponent("securitySchemes", "refreshCookieAuth", {
    type: "apiKey",
    in: "cookie",
    name: REFRESH_COOKIE,
    description: "HttpOnly opaque refresh cookie; rotated on each refresh.",
  });

  return {
    HealthResponse: registry.register("HealthResponse", healthResponseSchema),
    ReadyResponse: registry.register("ReadyResponse", readyResponseSchema),
    ProblemDetails: registry.register("ProblemDetails", problemDetailsSchema),
    OkResponse: registry.register("OkResponse", okResponseSchema),
    LoginBody: registry.register("LoginBody", loginBodySchema),
    GlobalAction: registry.register("GlobalAction", globalActionSchema),
    ParticularAction: registry.register(
      "ParticularAction",
      particularActionSchema,
    ),
    MeResponse: registry.register("MeResponse", meResponseSchema),
    UserListItem: registry.register("UserListItem", userListItemSchema),
    UserListResponse: registry.register(
      "UserListResponse",
      userListResponseSchema,
    ),
    CreateUserBody: registry.register("CreateUserBody", createUserBodySchema),
    // Runtime `.refine` (at least one field) is not expressible as Zod→OAS alone;
    // mirror it with OpenAPI minProperties for client/docs parity.
    PatchUserBody: registry.register(
      "PatchUserBody",
      patchUserBodySchema.openapi({
        minProperties: 1,
        additionalProperties: false,
      }),
    ),
    GlobalPermissionBody: registry.register(
      "GlobalPermissionBody",
      globalPermissionBodySchema,
    ),
    Team: registry.register("Team", teamSchema),
    TeamListResponse: registry.register(
      "TeamListResponse",
      teamListResponseSchema,
    ),
    TeamMemberListResponse: registry.register(
      "TeamMemberListResponse",
      teamMemberListResponseSchema,
    ),
    TeamCatalogListResponse: registry.register(
      "TeamCatalogListResponse",
      teamCatalogListResponseSchema,
    ),
    CreateTeamBody: registry.register("CreateTeamBody", createTeamBodySchema),
    PatchTeamBody: registry.register("PatchTeamBody", patchTeamBodySchema),
    PutTeamMemberBody: registry.register(
      "PutTeamMemberBody",
      putTeamMemberBodySchema,
    ),
    TeamMemberPermissionBody: registry.register(
      "TeamMemberPermissionBody",
      teamMemberPermissionBodySchema,
    ),
    Catalog: registry.register("Catalog", catalogSchema),
    CatalogListResponse: registry.register(
      "CatalogListResponse",
      catalogListResponseSchema,
    ),
    CreateCatalogBody: registry.register(
      "CreateCatalogBody",
      createCatalogBodySchema,
    ),
    PatchCatalogBody: registry.register(
      "PatchCatalogBody",
      patchCatalogBodySchema.openapi({
        minProperties: 1,
        additionalProperties: false,
      }),
    ),
    CatalogTable: registry.register("CatalogTable", catalogTableSchema),
    CatalogTableListResponse: registry.register(
      "CatalogTableListResponse",
      catalogTableListResponseSchema,
    ),
    CreateCatalogTableBody: registry.register(
      "CreateCatalogTableBody",
      createCatalogTableBodySchema,
    ),
    PatchCatalogTableBody: registry.register(
      "PatchCatalogTableBody",
      patchCatalogTableBodySchema.openapi({
        minProperties: 1,
        additionalProperties: false,
      }),
    ),
    FieldDefinition: registry.register(
      "FieldDefinition",
      fieldDefinitionSchema,
    ),
    FieldDefinitionListResponse: registry.register(
      "FieldDefinitionListResponse",
      fieldDefinitionListResponseSchema,
    ),
    CreateFieldDefinitionBody: registry.register(
      "CreateFieldDefinitionBody",
      createFieldDefinitionBodySchema,
    ),
    PatchFieldDefinitionBody: registry.register(
      "PatchFieldDefinitionBody",
      patchFieldDefinitionBodySchema.openapi({
        minProperties: 1,
        additionalProperties: false,
      }),
    ),
    RejectFieldDefinitionBody: registry.register(
      "RejectFieldDefinitionBody",
      rejectFieldDefinitionBodySchema,
    ),
    FieldTypesOptions: registry.register(
      "FieldTypesOptions",
      fieldTypesOptionsSchema,
    ),
    TableField: registry.register("TableField", tableFieldSchema),
    TableFieldListResponse: registry.register(
      "TableFieldListResponse",
      tableFieldListResponseSchema,
    ),
    CreateTableFieldBody: registry.register(
      "CreateTableFieldBody",
      createTableFieldBodySchema,
    ),
    PatchTableFieldBody: registry.register(
      "PatchTableFieldBody",
      patchTableFieldBodySchema.openapi({
        minProperties: 1,
        additionalProperties: false,
      }),
    ),
    TableFieldValue: registry.register(
      "TableFieldValue",
      tableFieldValueSchema,
    ),
    TableFieldValueListResponse: registry.register(
      "TableFieldValueListResponse",
      tableFieldValueListResponseSchema,
    ),
    CreateTableFieldValueBody: registry.register(
      "CreateTableFieldValueBody",
      createTableFieldValueBodySchema,
    ),
    PatchTableFieldValueBody: registry.register(
      "PatchTableFieldValueBody",
      patchTableFieldValueBodySchema.openapi({
        minProperties: 1,
        additionalProperties: false,
      }),
    ),
    TableFieldNode: registry.register("TableFieldNode", tableFieldNodeSchema),
    TableFieldNodeListResponse: registry.register(
      "TableFieldNodeListResponse",
      tableFieldNodeListResponseSchema,
    ),
    CreateTableFieldNodeBody: registry.register(
      "CreateTableFieldNodeBody",
      createTableFieldNodeBodySchema,
    ),
    PatchTableFieldNodeBody: registry.register(
      "PatchTableFieldNodeBody",
      patchTableFieldNodeBodySchema.openapi({
        minProperties: 1,
        additionalProperties: false,
      }),
    ),
    HierarchyOptionsResponse: registry.register(
      "HierarchyOptionsResponse",
      hierarchyOptionsResponseSchema,
    ),
    TransformList: registry.register("TransformList", transformListSchema),
    Rule: registry.register("Rule", ruleSchema),
    RuleListResponse: registry.register(
      "RuleListResponse",
      ruleListResponseSchema,
    ),
    CreateRuleBody: registry.register("CreateRuleBody", createRuleBodySchema),
    PatchRuleBody: registry.register(
      "PatchRuleBody",
      patchRuleBodySchema.openapi({
        minProperties: 1,
        additionalProperties: false,
      }),
    ),
    FieldRule: registry.register("FieldRule", fieldRuleSchema),
    FieldRuleListResponse: registry.register(
      "FieldRuleListResponse",
      fieldRuleListResponseSchema,
    ),
    CreateFieldRuleBody: registry.register(
      "CreateFieldRuleBody",
      createFieldRuleBodySchema,
    ),
    PatchFieldRuleBody: registry.register(
      "PatchFieldRuleBody",
      patchFieldRuleBodySchema.openapi({
        minProperties: 1,
        additionalProperties: false,
      }),
    ),
    TableRoute: registry.register("TableRoute", tableRouteSchema),
    TableRouteListResponse: registry.register(
      "TableRouteListResponse",
      tableRouteListResponseSchema,
    ),
    CreateTableRouteBody: registry.register(
      "CreateTableRouteBody",
      createTableRouteBodySchema,
    ),
    PatchTableRouteBody: registry.register(
      "PatchTableRouteBody",
      patchTableRouteBodySchema.openapi({
        minProperties: 1,
        additionalProperties: false,
      }),
    ),
    CatalogView: registry.register("CatalogView", catalogViewSchema),
    CatalogViewListResponse: registry.register(
      "CatalogViewListResponse",
      catalogViewListResponseSchema,
    ),
    CatalogViewVersion: registry.register(
      "CatalogViewVersion",
      catalogViewVersionSchema,
    ),
    CatalogViewVersionListResponse: registry.register(
      "CatalogViewVersionListResponse",
      catalogViewVersionListResponseSchema,
    ),
    GenerateCatalogViewSqlBody: registry.register(
      "GenerateCatalogViewSqlBody",
      generateCatalogViewSqlBodySchema,
    ),
    GenerateCatalogViewSqlResponse: registry.register(
      "GenerateCatalogViewSqlResponse",
      generateCatalogViewSqlResponseSchema,
    ),
    SaveCatalogViewBody: registry.register(
      "SaveCatalogViewBody",
      saveCatalogViewBodySchema,
    ),
    Dataset: registry.register("Dataset", datasetSchema),
    RowSelectionBody: registry.register(
      "RowSelectionBody",
      rowSelectionBodySchema,
    ),
    SetTargetTableBody: registry.register(
      "SetTargetTableBody",
      setTargetTableBodySchema,
    ),
    DuplicateLineEndBody: registry.register(
      "DuplicateLineEndBody",
      duplicateLineEndBodySchema,
    ),
    PatchCellBody: registry.register("PatchCellBody", patchCellBodySchema),
    SelectionCellsBody: registry.register(
      "SelectionCellsBody",
      selectionCellsBodySchema,
    ),
    ReturnRowsBody: registry.register("ReturnRowsBody", returnRowsBodySchema),
    SendSelectionBody: registry.register(
      "SendSelectionBody",
      sendSelectionBodySchema,
    ),
    ValidationIssue: registry.register(
      "ValidationIssue",
      validationIssueSchema,
    ),
    ValidationRunResult: registry.register(
      "ValidationRunResult",
      validationRunResultSchema,
    ),
    ValidationState: registry.register(
      "ValidationState",
      validationStateSchema,
    ),
    PatchCellResponse: registry.register(
      "PatchCellResponse",
      patchCellResponseSchema,
    ),
    RowActionResult: registry.register(
      "RowActionResult",
      rowActionResultSchema,
    ),
    CommitDetail: registry.register("CommitDetail", commitDetailSchema),
    CommitListResponse: registry.register(
      "CommitListResponse",
      commitListResponseSchema,
    ),
    RetryCommitBody: registry.register(
      "RetryCommitBody",
      retryCommitBodySchema,
    ),
    DatasetOptionsResponse: registry.register(
      "DatasetOptionsResponse",
      datasetOptionsResponseSchema,
    ),
    TextFilterCondition: registry.register(
      "TextFilterCondition",
      textConditionSchema,
    ),
    NumberFilterCondition: registry.register(
      "NumberFilterCondition",
      numberConditionSchema,
    ),
    CombinedFilterCondition: registry.register(
      "CombinedFilterCondition",
      combinedConditionSchema,
    ),
    ColumnFilter: registry.register("ColumnFilter", columnFilterSchema),
    RowsQueryBody: registry.register("RowsQueryBody", rowsQueryBodySchema),
    DatasetRow: registry.register("DatasetRow", datasetRowSchema),
    DatasetRowsPage: registry.register(
      "DatasetRowsPage",
      datasetRowsPageSchema,
    ),
    SelectionState: registry.register("SelectionState", selectionStateSchema),
    SelectionRoundBody: registry.register(
      "SelectionRoundBody",
      selectionRoundBodySchema,
    ),
    SelectionRowBody: registry.register(
      "SelectionRowBody",
      selectionRowBodySchema,
    ),
    SelectionSummaryBody: registry.register(
      "SelectionSummaryBody",
      selectionSummaryBodySchema,
    ),
    SelectionSummary: registry.register(
      "SelectionSummary",
      selectionSummarySchema,
    ),
    LocateRowBody: registry.register("LocateRowBody", locateRowBodySchema),
    RowLocation: registry.register("RowLocation", rowLocationSchema),
    IdentifyFeatureBody: registry.register(
      "IdentifyFeatureBody",
      identifyFeatureBodySchema,
    ),
    IdentifiedFeature: registry.register(
      "IdentifiedFeature",
      identifiedFeatureSchema,
    ),
    DatasetFeature: registry.register("DatasetFeature", datasetFeatureSchema),
    CreateAreaBody: registry.register("CreateAreaBody", createAreaBodySchema),
    CreatedArea: registry.register("CreatedArea", createdAreaSchema),
    DrawnArea: registry.register("DrawnArea", drawnAreaSchema),
    CreateMapViewBody: registry.register(
      "CreateMapViewBody",
      createMapViewBodySchema,
    ),
    CreatedMapView: registry.register("CreatedMapView", createdMapViewSchema),
    RunResponse: registry.register("RunResponse", runSchema),
    SuggestionRunBody: registry.register(
      "SuggestionRunBody",
      suggestionRunBodySchema,
    ),
    ColumnFillBody: registry.register("ColumnFillBody", columnFillBodySchema),
    ColumnMapping: registry.register("ColumnMapping", columnMappingSchema),
    ColumnMappingList: registry.register(
      "ColumnMappingList",
      columnMappingListSchema,
    ),
    IngestionColumnConfig: registry.register(
      "IngestionColumnConfig",
      ingestionColumnConfigSchema,
    ),
    IngestionUploadResponse: registry.register(
      "IngestionUploadResponse",
      uploadResponseSchema,
    ),
    IngestionUploadListItem: registry.register(
      "IngestionUploadListItem",
      uploadListItemSchema,
    ),
    IngestionUploadListResponse: registry.register(
      "IngestionUploadListResponse",
      uploadListResponseSchema,
    ),
    IngestionCreateUploadBatchBody: registry.register(
      "IngestionCreateUploadBatchBody",
      createUploadBatchBodySchema,
    ),
    IngestionUploadBatchResponse: registry.register(
      "IngestionUploadBatchResponse",
      uploadBatchResponseSchema,
    ),
    IngestionUploadBatchListItem: registry.register(
      "IngestionUploadBatchListItem",
      uploadBatchListItemSchema,
    ),
    IngestionUploadBatchListResponse: registry.register(
      "IngestionUploadBatchListResponse",
      uploadBatchListResponseSchema,
    ),
    IngestionUploadBatchDetail: registry.register(
      "IngestionUploadBatchDetail",
      uploadBatchDetailSchema,
    ),
    IngestionInspectResponse: registry.register(
      "IngestionInspectResponse",
      inspectResponseSchema,
    ),
    IngestionAssociationBody: registry.register(
      "IngestionAssociationBody",
      associationBodySchema,
    ),
    IngestionImportResponse: registry.register(
      "IngestionImportResponse",
      importResponseSchema,
    ),
    FileServiceSourcesResponse: registry.register(
      "FileServiceSourcesResponse",
      fileServiceSourcesResponseSchema,
    ),
    FileServiceMetadataBody: registry.register(
      "FileServiceMetadataBody",
      fileServiceMetadataBodySchema,
    ),
    FileServiceMetadataResponse: registry.register(
      "FileServiceMetadataResponse",
      fileServiceMetadataResponseSchema,
    ),
    FileServiceUploadBody: registry.register(
      "FileServiceUploadBody",
      fileServiceUploadBodySchema,
    ),
    FileServiceUploadsResponse: registry.register(
      "FileServiceUploadsResponse",
      fileServiceUploadsResponseSchema,
    ),
  };
}

export type RegisteredSchemas = ReturnType<typeof registerComponents>;
