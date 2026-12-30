import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import {
  approveFieldDefinition,
  createFieldDefinition,
  fetchFieldDefinition,
  fetchFieldDefinitions,
  rejectFieldDefinition,
  updateFieldDefinition,
} from "./fields-api";
import { FieldsApiError } from "./fields-api-error";
import { fieldsErrorMessage } from "../lib/fields-error-message";
import { copy } from "@/shared/copy";
import { server } from "../../../../../tests/msw/server";

describe("fetchFieldDefinitions", () => {
  it("returns the OpenAPI field library shape", async () => {
    const result = await fetchFieldDefinitions();

    expect(result.items.map((field) => field.key)).toEqual([
      "road_name",
      "building_floors",
      "notes",
    ]);
    expect(result.items[0]).toMatchObject({
      label_he: "Road name",
      status: "approved",
      is_system: false,
    });
    expect(result.items[0]).not.toHaveProperty("data_type");
    expect(result.items[0]).not.toHaveProperty("catalogs");
  });

  it("exposes statuses and rejection reason only when rejected", async () => {
    const result = await fetchFieldDefinitions();

    expect(result.items.map((field) => field.status)).toEqual([
      "approved",
      "proposed",
      "rejected",
    ]);
    expect(result.items.map((field) => field.rejection_reason)).toEqual([
      null,
      null,
      "Too vague to be useful",
    ]);
  });

  it("throws a FieldsApiError with status and trace id from Problem Details", async () => {
    server.use(
      http.get("/api/field-definitions", () =>
        HttpResponse.json(
          { type: "x", title: "Boom", status: 500, trace_id: "trace-3" },
          { status: 500 },
        ),
      ),
    );

    await expect(fetchFieldDefinitions()).rejects.toMatchObject({
      name: "FieldsApiError",
      status: 500,
      traceId: "trace-3",
    });
  });

  it("falls back to a generic message when the error body is not Problem Details", async () => {
    server.use(
      http.get(
        "/api/field-definitions",
        () => new HttpResponse("nope", { status: 502 }),
      ),
    );

    await expect(fetchFieldDefinitions()).rejects.toThrow(
      "Request failed with status 502",
    );
  });

  it("rejects a payload that does not match the contract", async () => {
    server.use(
      http.get("/api/field-definitions", () =>
        HttpResponse.json({ items: [{ id: 1 }] }),
      ),
    );

    await expect(fetchFieldDefinitions()).rejects.toThrow();
  });

  it("loads one field by id", async () => {
    const field = await fetchFieldDefinition("FLD-TEST-1");

    expect(field.key).toBe("road_name");
    expect(field.status).toBe("approved");
  });
});

describe("field definition mutations", () => {
  it("creates a field with proposed_for_catalog_id", async () => {
    const created = await createFieldDefinition({
      key: "fresh_field",
      label_he: "Fresh field",
      proposed_for_catalog_id: "CAT-TEST-1",
    });

    expect(created).toMatchObject({
      key: "fresh_field",
      label_he: "Fresh field",
      status: "proposed",
      proposed_for_catalog_id: "CAT-TEST-1",
    });
  });

  it("patches with If-Match and returns 412 when stale", async () => {
    let ifMatch: string | null = null;
    server.use(
      http.patch("/api/field-definitions/:fieldId", ({ request }) => {
        ifMatch = request.headers.get("If-Match");
        return HttpResponse.json(
          {
            type: "https://mario.local/problems/precondition-failed",
            title: "Precondition Failed",
            status: 412,
            detail: "Stale",
          },
          { status: 412 },
        );
      }),
    );

    await expect(
      updateFieldDefinition({
        fieldId: "FLD-TEST-2",
        body: { label_he: "Updated" },
        rowVersion: 1,
      }),
    ).rejects.toMatchObject({ status: 412 });
    expect(ifMatch).toBe("1");
  });

  it("rejects with a reason body and If-Match", async () => {
    let ifMatch: string | null = null;
    let body: unknown;
    server.use(
      http.post(
        "/api/field-definitions/:fieldId/reject",
        async ({ request }) => {
          ifMatch = request.headers.get("If-Match");
          body = await request.json();
          return HttpResponse.json({
            id: "FLD-TEST-2",
            key: "building_floors",
            label_he: "Building floors",
            description: null,
            notes: null,
            status: "rejected",
            rejection_reason: "Missing context",
            proposed_by: "USR-TEST-1",
            proposed_for_catalog_id: "CAT-TEST-1",
            decided_by: "USR-TEST-1",
            decided_at: "2026-01-06T00:00:00.000Z",
            is_system: false,
            created_at: "2026-01-01T00:00:01.000Z",
            updated_at: "2026-01-06T00:00:00.000Z",
            row_version: 2,
          });
        },
      ),
    );

    const rejected = await rejectFieldDefinition({
      fieldId: "FLD-TEST-2",
      body: { reason: "Missing context" },
      rowVersion: 1,
    });

    expect(ifMatch).toBe("1");
    expect(body).toEqual({ reason: "Missing context" });
    expect(rejected.status).toBe("rejected");
    expect(rejected.rejection_reason).toBe("Missing context");
  });

  it("approves with If-Match", async () => {
    let ifMatch: string | null = null;
    server.use(
      http.post("/api/field-definitions/:fieldId/approve", ({ request }) => {
        ifMatch = request.headers.get("If-Match");
        return HttpResponse.json({
          id: "FLD-TEST-2",
          key: "building_floors",
          label_he: "Building floors",
          description: null,
          notes: null,
          status: "approved",
          rejection_reason: null,
          proposed_by: "USR-TEST-1",
          proposed_for_catalog_id: "CAT-TEST-1",
          decided_by: "USR-TEST-1",
          decided_at: "2026-01-06T00:00:00.000Z",
          is_system: false,
          created_at: "2026-01-01T00:00:01.000Z",
          updated_at: "2026-01-06T00:00:00.000Z",
          row_version: 2,
        });
      }),
    );

    const approved = await approveFieldDefinition({
      fieldId: "FLD-TEST-2",
      rowVersion: 3,
    });

    expect(ifMatch).toBe("3");
    expect(approved.status).toBe("approved");
  });
});

describe("fieldsErrorMessage", () => {
  it("explains a missing resource", () => {
    const error = new FieldsApiError({ status: 404, message: "missing" });

    expect(fieldsErrorMessage(error)).toBe(
      copy.standard.library.errors.notFound,
    );
  });

  it("uses the generic message for unknown failures", () => {
    expect(
      fieldsErrorMessage(new FieldsApiError({ status: 500, message: "" })),
    ).toBe(copy.standard.library.errors.generic);
    expect(fieldsErrorMessage(new Error("x"))).toBe(
      copy.standard.library.errors.generic,
    );
  });

  it("distinguishes key conflicts from other 409s", () => {
    expect(
      fieldsErrorMessage(
        new FieldsApiError({
          status: 409,
          message: "Key taken",
          fieldErrors: [{ path: "key", message: "taken" }],
        }),
      ),
    ).toBe(copy.standard.library.errors.conflict);
    expect(
      fieldsErrorMessage(
        new FieldsApiError({ status: 409, message: "Invalid transition" }),
      ),
    ).toBe(copy.standard.library.errors.conflictGeneric);
  });
});
