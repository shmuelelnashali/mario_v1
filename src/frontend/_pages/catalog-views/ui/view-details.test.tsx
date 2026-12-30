import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";

import { ViewDetails } from "./view-details";
import type { CatalogView, TableField } from "@/entities/standard";
import { copy } from "@/shared/copy";
import { makeCatalogView } from "../../../../../tests/msw/rules-fixtures";
import { server } from "../../../../../tests/msw/server";
import {
  makeViewDefinition,
  makeViewField as field,
  makeViewTable,
} from "../../../../../tests/msw/view-source-fixtures";

const detailsCopy = copy.catalogs.views.details;

function stubSources(fields: TableField[]) {
  server.use(
    http.get("/api/field-definitions", () =>
      HttpResponse.json({
        items: ["code", "shape", "extra"].map(makeViewDefinition),
      }),
    ),
    http.get("/api/catalogs/:catalogId/fields", () =>
      HttpResponse.json({ items: fields }),
    ),
  );
}

function renderDetails(overrides: Partial<CatalogView["latest_version"]> = {}) {
  const base = makeCatalogView();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ViewDetails
        view={{
          ...base,
          latest_version: { ...base.latest_version, ...overrides },
        }}
      />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
});

describe("ViewDetails", () => {
  it("shows layers, fields, type differences, and the SQL text", async () => {
    stubSources([
      field("CTB-TEST-1", "code"),
      field("CTB-TEST-2", "code", { data_type: "long" }),
      field("CTB-TEST-1", "shape", {
        data_type: "wkt",
        type_params: { geometry_type: "polygon" },
      }),
      field("CTB-TEST-2", "shape", {
        data_type: "wkt",
        type_params: { geometry_type: "custom" },
      }),
      field("CTB-TEST-1", "extra"),
    ]);
    const user = userEvent.setup();
    renderDetails({
      description: "Road query",
      sql_text: "CREATE VIEW ROADS_VIEW AS SELECT 1",
      geometry_field_key: "shape",
      table_ids: ["CTB-TEST-1", "CTB-TEST-2", "CTB-GONE"],
      fields: [
        { field_key: "code", sort_order: 0 },
        { field_key: "shape", sort_order: 1 },
        { field_key: "removed", sort_order: 2 },
      ],
    });

    expect(screen.getByRole("tab", { name: detailsCopy.tab })).toBeVisible();
    expect(screen.getByText("Road query")).toBeVisible();
    expect(await screen.findByText("Buildings")).toBeVisible();
    expect(
      screen.getByText(copy.standard.editor.geometryTypes.polygon),
    ).toBeVisible();
    expect(
      screen.getByText(copy.standard.editor.geometryTypes.any),
    ).toBeVisible();
    expect(screen.getByText(detailsCopy.noGeometry)).toBeVisible();
    expect(screen.getByText(detailsCopy.typeMismatchTitle)).toBeVisible();

    const included = screen.getByRole("list", {
      name: detailsCopy.includedFields,
    });
    expect(within(included).getAllByRole("listitem")).toHaveLength(3);
    const excluded = screen.getByRole("list", {
      name: detailsCopy.excludedFields,
    });
    expect(within(excluded).getByText("Label extra")).toBeVisible();

    await user.click(screen.getByRole("button", { name: detailsCopy.sql }));
    expect(
      await screen.findByText("CREATE VIEW ROADS_VIEW AS SELECT 1"),
    ).toBeVisible();
  });

  it("shows empty states for a version without layers or fields", async () => {
    stubSources([]);
    renderDetails({ created_at: "2027-05-05T00:00:00.000Z" });

    expect(await screen.findByText(detailsCopy.noLayers)).toBeVisible();
    expect(screen.getAllByText(detailsCopy.noFields)).toHaveLength(2);
    expect(document.querySelector("time")).toHaveAttribute(
      "datetime",
      makeCatalogView().created_at,
    );
  });

  it("names archived layers", async () => {
    stubSources([]);
    server.use(
      http.get("/api/catalogs/:catalogId/tables", ({ request }) => {
        const isIncludingArchived =
          new URL(request.url).searchParams.get("include_archived") === "true";
        return HttpResponse.json({
          items: isIncludingArchived
            ? [makeViewTable("OLD", { is_active: false })]
            : [],
        });
      }),
    );
    renderDetails({ table_ids: ["OLD"] });

    expect(await screen.findByText("Table OLD")).toBeVisible();
  });

  it("retries loading the layers and fields after a failure", async () => {
    let calls = 0;
    server.use(
      http.get("/api/catalogs/:catalogId/fields", () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { detail: "Failed", trace_id: "trace-details" },
              { status: 500 },
            )
          : HttpResponse.json({ items: [] });
      }),
    );
    const user = userEvent.setup();
    renderDetails();

    expect(await screen.findByText(detailsCopy.loadError)).toBeVisible();
    expect(screen.getByText("trace-details")).toBeVisible();
    await user.click(screen.getByRole("button", { name: copy.common.retry }));
    expect(await screen.findByText(detailsCopy.noLayers)).toBeVisible();
  });
});
