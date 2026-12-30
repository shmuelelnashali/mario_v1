import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import {
  archiveCatalog,
  archiveCatalogTable,
  createCatalog,
  createCatalogTable,
  fetchCatalog,
  fetchCatalogs,
  updateCatalog,
  updateCatalogTable,
} from "./catalogs-api";
import { CatalogsApiError } from "./catalogs-api-error";
import { catalogsErrorMessage } from "../lib/catalogs-error-message";
import { server } from "../../../../../tests/msw/server";

const catalogDto = {
  id: "CAT-TEST-1",
  key: "catalog_one",
  alias: "First Catalog",
  display_name: "Catalog One",
  description: null,
  is_active: true,
  teams: [],
  table_count: 0,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  row_version: 1,
};

describe("fetchCatalogs", () => {
  it("returns the parsed catalog list from the API", async () => {
    const result = await fetchCatalogs();

    expect(result.items.map((catalog) => catalog.display_name)).toEqual([
      "Catalog One",
      "Catalog Two",
    ]);
  });

  it("passes include_archived when requested", async () => {
    let includeArchived: string | null = null;
    server.use(
      http.get("/api/catalogs", ({ request }) => {
        includeArchived = new URL(request.url).searchParams.get(
          "include_archived",
        );
        return HttpResponse.json({ items: [] });
      }),
    );

    await fetchCatalogs({ includeArchived: true });
    expect(includeArchived).toBe("true");
  });

  it("throws a CatalogsApiError carrying the status when the API fails", async () => {
    server.use(
      http.get("/api/catalogs", () => new HttpResponse(null, { status: 500 })),
    );

    await expect(fetchCatalogs()).rejects.toMatchObject({
      name: "CatalogsApiError",
      status: 500,
    });
  });

  it("rejects a payload that does not match the contract", async () => {
    server.use(
      http.get("/api/catalogs", () =>
        HttpResponse.json({ items: [{ id: 1 }] }),
      ),
    );

    await expect(fetchCatalogs()).rejects.toThrow();
  });
});

describe("fetchCatalog", () => {
  it("loads one catalog with its teams", async () => {
    const catalog = await fetchCatalog("CAT-TEST-1");

    expect(catalog.teams).toEqual([{ id: "TEAM-1", name: "Team One" }]);
    expect(catalog.is_active).toBe(true);
  });

  it("exposes status 404 for a missing catalog", async () => {
    const result = fetchCatalog("CAT-MISSING");

    await expect(result).rejects.toBeInstanceOf(CatalogsApiError);
    await expect(result).rejects.toMatchObject({ status: 404 });
  });
});

describe("mutations", () => {
  it("maps a 409 Problem into field errors and trace id", async () => {
    server.use(
      http.post("/api/catalogs/:catalogId/tables", () =>
        HttpResponse.json(
          {
            type: "conflict",
            title: "Conflict",
            status: 409,
            detail: "A table with this key already exists in catalog",
            errors: [{ path: "key", message: "taken" }],
            trace_id: "trace-1",
          },
          { status: 409 },
        ),
      ),
    );

    await expect(
      createCatalogTable("CAT-TEST-1", {
        key: "roads",
        alias: "Road Network",
        display_name: "Roads",
      }),
    ).rejects.toMatchObject({
      status: 409,
      traceId: "trace-1",
      fieldErrors: [{ path: "key", message: "taken" }],
    });
  });

  it("sends If-Match on catalog patch", async () => {
    let ifMatch: string | null = null;
    server.use(
      http.patch("/api/catalogs/:catalogId", ({ request }) => {
        ifMatch = request.headers.get("If-Match");
        return HttpResponse.json({
          id: "CAT-TEST-1",
          key: "catalog_one",
          alias: "First Catalog",
          display_name: "Renamed",
          description: null,
          is_active: true,
          teams: [],
          table_count: 0,
          created_at: "2026-01-01T00:00:00.000Z",
          updated_at: "2026-01-01T00:00:00.000Z",
          row_version: 2,
        });
      }),
    );

    await updateCatalog({
      catalogId: "CAT-TEST-1",
      body: { display_name: "Renamed" },
      rowVersion: 7,
    });
    expect(ifMatch).toBe("7");
  });

  it("maps 412 to the stale copy", async () => {
    server.use(
      http.patch("/api/catalogs/:catalogId", () =>
        HttpResponse.json(
          {
            type: "https://mario.local/problems/precondition-failed",
            title: "Precondition Failed",
            status: 412,
            detail: "Stale",
          },
          { status: 412 },
        ),
      ),
    );

    const error = await updateCatalog({
      catalogId: "CAT-TEST-1",
      body: { display_name: "X" },
      rowVersion: 1,
    }).catch((err: unknown) => err);

    expect(error).toMatchObject({ status: 412 });
    expect(catalogsErrorMessage(error)).toMatch(/השתנו|רעננו/);
  });

  it("resolves on a successful table archive", async () => {
    server.use(
      http.delete("/api/catalogs/:catalogId/tables/:tableId", () =>
        HttpResponse.json({ ok: true }),
      ),
    );

    await expect(
      archiveCatalogTable({ catalogId: "CAT-TEST-1", tableId: "TBL-1" }),
    ).resolves.toBeUndefined();
  });

  it("sends If-Match on catalog and table archive", async () => {
    const headers: string[] = [];
    server.use(
      http.post("/api/catalogs/:catalogId/archive", ({ request }) => {
        headers.push(request.headers.get("If-Match") ?? "");
        return new HttpResponse(null, { status: 204 });
      }),
      http.delete("/api/catalogs/:catalogId/tables/:tableId", ({ request }) => {
        headers.push(request.headers.get("If-Match") ?? "");
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await archiveCatalog({ catalogId: "CAT-TEST-1", rowVersion: 3 });
    await archiveCatalogTable({
      catalogId: "CAT-TEST-1",
      tableId: "CTB-1",
      rowVersion: 4,
    });
    expect(headers).toEqual(["3", "4"]);
  });

  it("creates a catalog and patches a table with If-Match", async () => {
    let tableIfMatch: string | null = null;
    server.use(
      http.post("/api/catalogs", () =>
        HttpResponse.json(catalogDto, { status: 201 }),
      ),
      http.patch("/api/catalogs/:catalogId/tables/:tableId", ({ request }) => {
        tableIfMatch = request.headers.get("If-Match");
        return HttpResponse.json({
          id: "CTB-1",
          catalog_id: "CAT-TEST-1",
          key: "roads",
          alias: "Road Network",
          display_name: "Roads",
          sde_owner: "",
          sde_password: "",
          description: null,
          is_active: true,
          created_at: "2026-01-01T00:00:00.000Z",
          updated_at: "2026-01-01T00:00:00.000Z",
          row_version: 2,
        });
      }),
    );

    await expect(
      createCatalog({
        key: "catalog_one",
        alias: "First Catalog",
        display_name: "Catalog One",
      }),
    ).resolves.toMatchObject({
      id: "CAT-TEST-1",
    });
    await updateCatalogTable({
      catalogId: "CAT-TEST-1",
      tableId: "CTB-1",
      body: { alias: "Road Network", display_name: "Roads" },
      rowVersion: 9,
    });
    expect(tableIfMatch).toBe("9");
  });
});
