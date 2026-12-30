import { http, HttpResponse } from "msw";

import type { DatasetRowsPage, RowsQueryBody } from "@/shared/api/generated";

import { makeRulesState, rulesAndViewsHandlers } from "./rules-fixtures";

const defaultRulesState = makeRulesState();

const catalogsFixture = [
  {
    id: "CAT-TEST-1",
    key: "catalog_one",
    alias: "First Catalog",
    display_name: "Catalog One",
    description: "First catalog",
    is_active: true,
    teams: [{ id: "TEAM-1", name: "Team One" }],
    table_count: 2,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    row_version: 1,
  },
  {
    id: "CAT-TEST-2",
    key: "catalog_two",
    alias: "Second Catalog",
    display_name: "Catalog Two",
    description: null,
    is_active: true,
    teams: [],
    table_count: 0,
    created_at: "2026-01-01T00:00:01.000Z",
    updated_at: "2026-01-01T00:00:01.000Z",
    row_version: 1,
  },
];

const catalogTablesFixture = [
  {
    id: "CTB-TEST-1",
    catalog_id: "CAT-TEST-1",
    key: "roads",
    alias: "Road Network",
    display_name: "Roads",
    description: null,
    sde_owner: "",
    sde_password: "",
    is_active: true,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    row_version: 1,
  },
  {
    id: "CTB-TEST-2",
    catalog_id: "CAT-TEST-1",
    key: "buildings",
    alias: "Building Stock",
    display_name: "Buildings",
    description: "All buildings",
    sde_owner: "",
    sde_password: "",
    is_active: true,
    created_at: "2026-01-01T00:00:01.000Z",
    updated_at: "2026-01-01T00:00:01.000Z",
    row_version: 1,
  },
];

type FieldFixture = {
  id: string;
  key: string;
  label_he: string;
  description: string | null;
  notes: string | null;
  status: "proposed" | "approved" | "rejected" | "retired";
  rejection_reason: string | null;
  proposed_by: string;
  proposed_for_catalog_id: string | null;
  decided_by: string | null;
  decided_at: string | null;
  is_system: boolean;
  created_at: string;
  updated_at: string;
  row_version: number;
};

const FIELD_DEFINITIONS_SEED: FieldFixture[] = [
  {
    id: "FLD-TEST-1",
    key: "road_name",
    label_he: "Road name",
    description: "Official name of the road",
    notes: null,
    status: "approved",
    rejection_reason: null,
    proposed_by: "USR-TEST-1",
    proposed_for_catalog_id: "CAT-TEST-1",
    decided_by: "USR-TEST-1",
    decided_at: "2026-01-02T00:00:00.000Z",
    is_system: false,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-02T00:00:00.000Z",
    row_version: 1,
  },
  {
    id: "FLD-TEST-2",
    key: "building_floors",
    label_he: "Building floors",
    description: "Total number of floors",
    notes: "For review",
    status: "proposed",
    rejection_reason: null,
    proposed_by: "USR-TEST-1",
    proposed_for_catalog_id: "CAT-TEST-1",
    decided_by: null,
    decided_at: null,
    is_system: false,
    created_at: "2026-01-01T00:00:01.000Z",
    updated_at: "2026-01-01T00:00:01.000Z",
    row_version: 1,
  },
  {
    id: "FLD-TEST-3",
    key: "notes",
    label_he: "Notes",
    description: "Free-form notes",
    notes: null,
    status: "rejected",
    rejection_reason: "Too vague to be useful",
    proposed_by: "USR-TEST-1",
    proposed_for_catalog_id: "CAT-TEST-1",
    decided_by: "USR-TEST-1",
    decided_at: "2026-01-03T00:00:00.000Z",
    is_system: false,
    created_at: "2026-01-01T00:00:02.000Z",
    updated_at: "2026-01-03T00:00:00.000Z",
    row_version: 1,
  },
];

let fieldDefinitionsFixture: FieldFixture[] = structuredClone(
  FIELD_DEFINITIONS_SEED,
);

/** Restore seed after mutating create/patch/approve handlers between tests. */
export function resetFieldDefinitionsFixture() {
  fieldDefinitionsFixture = structuredClone(FIELD_DEFINITIONS_SEED);
}

/** Test setup: mark a seeded library field as approved (reset restores the seed). */
export function approveFieldDefinitionFixture(fieldId: string) {
  const field = fieldDefinitionsFixture.find((item) => item.id === fieldId);
  if (field) field.status = "approved";
}

function findField(fieldId: string) {
  return fieldDefinitionsFixture.find((item) => item.id === fieldId);
}

function bumpField(field: FieldFixture, patch: Partial<FieldFixture>) {
  Object.assign(field, patch, {
    updated_at: "2026-01-04T00:00:00.000Z",
    row_version: field.row_version + 1,
  });
  return field;
}

function requireIfMatch(request: Request, field: FieldFixture) {
  const raw = request.headers.get("If-Match");
  if (!raw) {
    return HttpResponse.json(
      {
        type: "validation",
        title: "Validation Failed",
        status: 422,
        detail: "If-Match required",
      },
      { status: 422 },
    );
  }
  const expected = raw.replace(/^W\//, "").replaceAll('"', "");
  if (expected !== String(field.row_version)) {
    return HttpResponse.json(
      {
        type: "https://mario.local/problems/precondition-failed",
        title: "Precondition Failed",
        status: 412,
        detail: "Stale",
      },
      { status: 412 },
    );
  }
  return null;
}

const rawPage: DatasetRowsPage = {
  rows: [
    {
      row_id: "WRK-01JD0000000000000000000000",
      mario_id: "01JD0000000000000000000000",
      mario_cursor: "01JD0000000000000000000000:0",
      mario_selected: false,
      name: "Item 00001",
      city: "North",
      category: "A",
      area: 1,
      population: 100,
    },
  ],
  last_row: 1,
};

const enrichmentPage: DatasetRowsPage = {
  rows: [
    {
      row_id: "WRK-01JD0000000000000000000000",
      mario_id: "01JD0000000000000000000000",
      mario_cursor: "01JD0000000000000000000000:0",
      mario_selected: false,
      tag: null,
      notes: null,
      score: null,
    },
  ],
  last_row: 1,
};

export const handlers = [
  http.get("/api/auth/me", () =>
    HttpResponse.json({
      id: "USR-TEST-1",
      email: "sa@example.com",
      display_name: "Super Admin",
      is_super_admin: true,
      global_permissions: [],
      memberships: [],
    }),
  ),
  http.get("/api/catalogs", () =>
    HttpResponse.json({ items: catalogsFixture }),
  ),
  http.get("/api/catalogs/:catalogId", ({ params }) => {
    const catalog = catalogsFixture.find(
      (item) => item.id === params.catalogId,
    );
    return catalog
      ? HttpResponse.json(catalog)
      : HttpResponse.json(
          { type: "not-found", title: "Not Found", status: 404 },
          { status: 404 },
        );
  }),
  http.get("/api/catalogs/:catalogId/tables", ({ params }) =>
    HttpResponse.json({
      items: catalogTablesFixture.filter(
        (table) => table.catalog_id === params.catalogId,
      ),
    }),
  ),
  http.get("/api/catalogs/:catalogId/fields", () =>
    HttpResponse.json({ items: [] }),
  ),
  http.post("/api/catalogs/:catalogId/views/sql", () =>
    HttpResponse.json({
      sql_text: "CREATE VIEW ROADS_VIEW AS SELECT 1",
    }),
  ),
  http.get("/api/field-definitions", () =>
    HttpResponse.json({ items: fieldDefinitionsFixture }),
  ),
  http.get("/api/field-definitions/:fieldId", ({ params }) => {
    const field = findField(String(params.fieldId));
    return field
      ? HttpResponse.json(field)
      : HttpResponse.json(
          { type: "not-found", title: "Not Found", status: 404 },
          { status: 404 },
        );
  }),
  http.post("/api/field-definitions", async ({ request }) => {
    const body = (await request.json()) as {
      key: string;
      label_he: string;
      description?: string | null;
      notes?: string | null;
      proposed_for_catalog_id: string;
    };
    if (fieldDefinitionsFixture.some((item) => item.key === body.key)) {
      return HttpResponse.json(
        {
          type: "conflict",
          title: "Conflict",
          status: 409,
          detail: "Key taken",
          errors: [{ path: "key", message: "taken" }],
        },
        { status: 409 },
      );
    }
    const created: FieldFixture = {
      id: `FLD-NEW-${Date.now()}`,
      key: body.key,
      label_he: body.label_he,
      description: body.description ?? null,
      notes: body.notes ?? null,
      status: "proposed",
      rejection_reason: null,
      proposed_by: "USR-TEST-1",
      proposed_for_catalog_id: body.proposed_for_catalog_id,
      decided_by: null,
      decided_at: null,
      is_system: false,
      created_at: "2026-01-05T00:00:00.000Z",
      updated_at: "2026-01-05T00:00:00.000Z",
      row_version: 1,
    };
    fieldDefinitionsFixture.push(created);
    return HttpResponse.json(created, { status: 201 });
  }),
  http.patch("/api/field-definitions/:fieldId", async ({ params, request }) => {
    const field = findField(String(params.fieldId));
    if (!field) {
      return HttpResponse.json(
        { type: "not-found", title: "Not Found", status: 404 },
        { status: 404 },
      );
    }
    const stale = requireIfMatch(request, field);
    if (stale) {
      return stale;
    }
    const body = (await request.json()) as {
      key?: string;
      label_he?: string;
      description?: string | null;
      notes?: string | null;
    };
    return HttpResponse.json(
      bumpField(field, {
        key: body.key ?? field.key,
        label_he: body.label_he ?? field.label_he,
        description:
          body.description === undefined ? field.description : body.description,
        notes: body.notes === undefined ? field.notes : body.notes,
      }),
    );
  }),
  http.post(
    "/api/field-definitions/:fieldId/resubmit",
    ({ params, request }) => {
      const field = findField(String(params.fieldId));
      if (!field) {
        return HttpResponse.json(
          { type: "not-found", title: "Not Found", status: 404 },
          { status: 404 },
        );
      }
      const stale = requireIfMatch(request, field);
      if (stale) {
        return stale;
      }
      return HttpResponse.json(
        bumpField(field, {
          status: "proposed",
          rejection_reason: null,
          decided_by: null,
          decided_at: null,
        }),
      );
    },
  ),
  http.post(
    "/api/field-definitions/:fieldId/approve",
    ({ params, request }) => {
      const field = findField(String(params.fieldId));
      if (!field) {
        return HttpResponse.json(
          { type: "not-found", title: "Not Found", status: 404 },
          { status: 404 },
        );
      }
      const stale = requireIfMatch(request, field);
      if (stale) {
        return stale;
      }
      return HttpResponse.json(
        bumpField(field, {
          status: "approved",
          rejection_reason: null,
          decided_by: "USR-TEST-1",
          decided_at: "2026-01-06T00:00:00.000Z",
        }),
      );
    },
  ),
  http.post(
    "/api/field-definitions/:fieldId/reject",
    async ({ params, request }) => {
      const field = findField(String(params.fieldId));
      if (!field) {
        return HttpResponse.json(
          { type: "not-found", title: "Not Found", status: 404 },
          { status: 404 },
        );
      }
      const stale = requireIfMatch(request, field);
      if (stale) {
        return stale;
      }
      const body = (await request.json()) as { reason: string };
      return HttpResponse.json(
        bumpField(field, {
          status: "rejected",
          rejection_reason: body.reason,
          decided_by: "USR-TEST-1",
          decided_at: "2026-01-06T00:00:00.000Z",
        }),
      );
    },
  ),
  http.post("/api/field-definitions/:fieldId/retire", ({ params, request }) => {
    const field = findField(String(params.fieldId));
    if (!field) {
      return HttpResponse.json(
        { type: "not-found", title: "Not Found", status: 404 },
        { status: 404 },
      );
    }
    const stale = requireIfMatch(request, field);
    if (stale) {
      return stale;
    }
    return HttpResponse.json(
      bumpField(field, {
        status: "retired",
        decided_by: "USR-TEST-1",
        decided_at: "2026-01-07T00:00:00.000Z",
      }),
    );
  }),
  ...rulesAndViewsHandlers(defaultRulesState),
  http.get("/api/health", () =>
    HttpResponse.json({
      status: "ok",
      checked_at: "2026-01-01T00:00:00.000Z",
    }),
  ),
  http.get("/api/ready", () =>
    HttpResponse.json({
      ready: true,
      checked_at: "2026-01-01T00:00:00.000Z",
    }),
  ),
  http.post<{ datasetId: string }, RowsQueryBody>(
    "/api/datasets/:datasetId/raw-rows/query",
    () => HttpResponse.json(rawPage),
  ),
  http.post<{ datasetId: string }, RowsQueryBody>(
    "/api/datasets/:datasetId/enrichment-rows/query",
    () => HttpResponse.json(enrichmentPage),
  ),
  http.post("/api/datasets/:datasetId/selection/summary", () =>
    HttpResponse.json({ selected: 0, selected_matching: 0, matching: 1 }),
  ),
  http.post("/api/datasets/:datasetId/selection/rounds", () =>
    HttpResponse.json({ rev: 1 }),
  ),
  http.post("/api/datasets/:datasetId/selection/rows", () =>
    HttpResponse.json({ rev: 1 }),
  ),
  http.delete("/api/datasets/:datasetId/selection", () =>
    HttpResponse.json({ rev: 1 }),
  ),
  http.get("/api/ingestion/upload-batches/:batchId", ({ params }) =>
    HttpResponse.json({
      batch_id: params.batchId,
      name: "roads.csv (2)",
      uploaded_by: "USR-1",
      uploader_display_name: "Ada",
      created_at: "2026-01-15T10:00:00.000Z",
      catalog_id: "CAT-1",
      catalog_name: "Roads",
      file_count: 2,
      file_names: ["roads.csv", "cities.csv"],
      status: "completed",
      dataset_ids: ["DST-1", "DST-2"],
      approved_count: 3,
      in_progress_count: 1,
      files: [
        {
          upload_id: "UPL-1",
          original_file_name: "roads.csv",
          status: "completed",
          dataset_id: "DST-1",
        },
        {
          upload_id: "UPL-2",
          original_file_name: "cities.csv",
          status: "completed",
          dataset_id: "DST-2",
        },
      ],
    }),
  ),
  http.delete("/api/ingestion/upload-batches/:batchId", () =>
    HttpResponse.json({ ok: true }),
  ),
  http.post("/api/ingestion/upload-batches", () =>
    HttpResponse.json(
      {
        batch_id: "BAT-1",
        name: "sample.csv",
        uploaded_by: "USR-1",
        catalog_id: null,
        file_count: 0,
        created_at: "2026-01-01T00:00:00.000Z",
      },
      { status: 201 },
    ),
  ),
  http.post("/api/ingestion/uploads", () =>
    HttpResponse.json(
      {
        upload_id: "UPL-1",
        original_file_name: "sample.csv",
        size_bytes: 12,
        detected_format: "csv",
        status: "uploaded",
        checksum_sha256: null,
        dataset_id: null,
        catalog_id: null,
        layers: [],
        run_id: null,
        inspect_loaded: null,
        inspect_total: null,
      },
      { status: 201 },
    ),
  ),
  http.get("/api/ingestion/uploads/:uploadId", ({ params }) =>
    HttpResponse.json({
      upload_id: String(params.uploadId),
      original_file_name: "sample.csv",
      size_bytes: 12,
      detected_format: "csv",
      status: "completed",
      checksum_sha256: null,
      dataset_id: "DST-1",
      catalog_id: "CAT-TEST-1",
      inspect_loaded: null,
      inspect_total: null,
      layers: [
        {
          key: "default",
          display_name: "CSV",
          selected: true,
          imported_rows: null,
          column_config: [
            {
              source_name: "name",
              physical_name: "name",
              pg_type: "text",
              nullable: true,
              sample_values: ["a"],
            },
          ],
        },
      ],
      run_id: "RUN-1",
    }),
  ),
  http.delete("/api/ingestion/uploads/:uploadId", () =>
    HttpResponse.json({ ok: true }),
  ),
  http.post("/api/ingestion/uploads/:uploadId/inspect", () =>
    HttpResponse.json({
      upload_id: "UPL-1",
      format: "csv",
      layers: [{ key: "default", display_name: "CSV", row_count_estimate: 1 }],
      notes: [],
    }),
  ),
  http.put("/api/ingestion/uploads/:uploadId/association", () =>
    HttpResponse.json({ dataset_id: "DST-1" }),
  ),
  http.post("/api/ingestion/uploads/:uploadId/import", () =>
    HttpResponse.json(
      {
        run_id: "RUN-1",
        dataset_id: "DST-1",
        upload_id: "UPL-1",
      },
      { status: 202 },
    ),
  ),
  http.get("/api/runs/:runId", ({ params }) =>
    HttpResponse.json({
      id: params.runId,
      operation_type: "ingestion_import",
      status: "running",
      progress: 40,
      stage: "importing",
      error_message: null,
      cancel_requested: false,
      dataset_id: "DST-1",
      subject_id: null,
      created_by: "USR-1",
      created_at: "2026-01-01T00:00:00.000Z",
      started_at: null,
      finished_at: null,
    }),
  ),
];
