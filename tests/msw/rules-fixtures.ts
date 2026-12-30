import { http, HttpResponse } from "msw";

import type {
  CatalogView,
  FieldRule,
  SaveCatalogViewBody,
  Rule,
  TableRoute,
} from "../../src/frontend/shared/api/generated";

const TS = "2026-01-01T00:00:00.000Z";

const ALL_TYPES: Rule["applicable_types"] = [
  "text",
  "short",
  "long",
  "double",
  "date",
  "guid",
  "bool",
  "wkt",
];

export function makeRule(overrides: Partial<Rule> = {}): Rule {
  return {
    id: "RUL-REQ",
    name: "Required",
    description: null,
    action: "check",
    type: "required",
    transform_key: null,
    default_params: {},
    applicable_types: ALL_TYPES,
    row_version: 1,
    created_at: TS,
    updated_at: TS,
    ...overrides,
  };
}

/** A transform fill in the library. */
export function makeFillRule(overrides: Partial<Rule> = {}): Rule {
  return makeRule({
    id: "RUL-FILL",
    name: "Trim",
    action: "fill",
    type: "transform",
    transform_key: "trim_text",
    applicable_types: ["text"],
    ...overrides,
  });
}

export function makeFieldRule(
  overrides: Partial<FieldRule> & Pick<FieldRule, "id" | "table_field_id">,
): FieldRule {
  return {
    catalog_id: "CAT-TEST-1",
    action: "check",
    rule_id: "RUL-REQ",
    source_kind: null,
    params: {},
    conditions: [],
    rank: 0,
    write_mode: null,
    severity: "error",
    is_active: true,
    row_version: 1,
    created_at: TS,
    updated_at: TS,
    ...overrides,
  };
}

export function makeTableRoute(
  overrides: Partial<TableRoute> & Pick<TableRoute, "id">,
): TableRoute {
  return {
    catalog_id: "CAT-TEST-1",
    catalog_table_id: "CTB-TEST-1",
    name: null,
    description: null,
    conditions: [],
    rank: 0,
    is_active: true,
    row_version: 1,
    created_at: TS,
    updated_at: TS,
    ...overrides,
  };
}

export function makeCatalogView(
  overrides: Partial<CatalogView> = {},
): CatalogView {
  const { latest_version: latestOverrides, ...rest } = overrides;
  const id = rest.id ?? "VWS-1";
  const catalogId = rest.catalog_id ?? "CAT-TEST-1";
  const name = rest.name ?? "ROADS_VIEW";
  return {
    created_at: TS,
    updated_at: TS,
    ...rest,
    id,
    catalog_id: catalogId,
    name,
    latest_version: {
      id: "VWV-1",
      view_id: id,
      catalog_id: catalogId,
      version_number: 1,
      alias: "Roads",
      description: null,
      sql_text: `CREATE VIEW ${name} AS SELECT 1`,
      geometry_field_key: "geom",
      table_ids: [],
      fields: [],
      entity_status: null,
      stream_status: null,
      created_at: TS,
      created_by: null,
      ...latestOverrides,
    },
  };
}

type RulesState = {
  rules: Rule[];
  fieldRules: FieldRule[];
  tableRoutes: TableRoute[];
  views: CatalogView[];
};

export function makeRulesState(
  overrides: Partial<RulesState> = {},
): RulesState {
  return {
    rules: [makeRule(), makeFillRule()],
    fieldRules: [],
    tableRoutes: [],
    views: [],
    ...overrides,
  };
}

function notFound(): Response {
  return HttpResponse.json(
    { type: "not-found", title: "Not Found", status: 404 },
    { status: 404 },
  );
}

function requireIfMatch(
  request: Request,
  row: { row_version: number },
): Response | null {
  const header = request.headers.get("If-Match");
  if (header !== String(row.row_version)) {
    return HttpResponse.json(
      {
        type: "precondition-failed",
        title: "Precondition Failed",
        status: 412,
      },
      { status: 412 },
    );
  }
  return null;
}

/** The server returns the one shared required rule instead of creating another. */
function findSharedRequired(
  state: RulesState,
  body: Partial<Rule>,
): Rule | undefined {
  if (body.type !== "required") return undefined;
  return state.rules.find((rule) => rule.type === "required");
}

function ruleFromBody(state: RulesState, body: Partial<Rule>): Rule {
  return makeRule({
    id: `RUL-${state.rules.length + 1}`,
    name: body.name ?? "New",
    action: body.action ?? "check",
    type: body.type ?? "regex",
    transform_key: body.transform_key ?? null,
    default_params: body.default_params ?? {},
    applicable_types: body.applicable_types ?? ["text"],
    description: body.description ?? null,
  });
}

function fieldRuleFromBody(
  state: RulesState,
  body: Partial<FieldRule> & Pick<FieldRule, "table_field_id" | "action">,
): FieldRule {
  const isFill = body.action === "fill";
  return makeFieldRule({
    id: `FRL-${state.fieldRules.length + 1}`,
    table_field_id: body.table_field_id,
    action: body.action,
    rule_id: body.rule_id ?? null,
    source_kind: body.source_kind ?? null,
    params: body.params ?? {},
    conditions: body.conditions ?? [],
    rank: body.rank ?? 0,
    write_mode: isFill ? (body.write_mode ?? "only_empty") : null,
    severity: isFill ? null : (body.severity ?? "error"),
  });
}

/** Global transforms + rule library + catalog field rules, routes and views. */
export function rulesAndViewsHandlers(state: RulesState) {
  return [
    http.get("/api/transforms", () =>
      HttpResponse.json({
        items: [
          {
            key: "trim_text",
            label: "Trim text",
            runs: true,
            input_types: ["text"],
            output_type: "text",
            params_keys: [],
          },
          {
            key: "geocoder",
            label: "Geocoder",
            runs: false,
            input_types: ["text"],
            output_type: "wkt",
            params_keys: [],
          },
        ],
      }),
    ),
    http.get("/api/rules", () => HttpResponse.json({ items: state.rules })),
    http.post("/api/rules", async ({ request }) => {
      const body = (await request.json()) as Partial<Rule>;
      const existing = findSharedRequired(state, body);
      if (existing) return HttpResponse.json(existing, { status: 200 });
      const rule = ruleFromBody(state, body);
      state.rules.push(rule);
      return HttpResponse.json(rule, { status: 201 });
    }),
    http.patch("/api/rules/:ruleId", async ({ params, request }) => {
      const rule = state.rules.find(
        (item) => item.id === String(params.ruleId),
      );
      if (!rule) return notFound();
      const stale = requireIfMatch(request, rule);
      if (stale) return stale;
      const body = (await request.json()) as Partial<Rule>;
      Object.assign(rule, body, { row_version: rule.row_version + 1 });
      return HttpResponse.json(rule);
    }),
    http.post("/api/rules/:ruleId/copy", ({ params }) => {
      const source = state.rules.find(
        (item) => item.id === String(params.ruleId),
      );
      if (!source) return notFound();
      const copy = makeRule({
        ...source,
        id: `RUL-COPY-${state.rules.length + 1}`,
        name: `${source.name} (copy)`,
        row_version: 1,
      });
      state.rules.push(copy);
      return HttpResponse.json(copy, { status: 201 });
    }),
    http.delete("/api/rules/:ruleId", ({ params }) => {
      const rule = state.rules.find(
        (item) => item.id === String(params.ruleId),
      );
      if (!rule) return notFound();
      state.rules = state.rules.filter((item) => item.id !== rule.id);
      return HttpResponse.json({ ok: true });
    }),
    http.get("/api/catalogs/:catalogId/field-rules", () =>
      HttpResponse.json({ items: state.fieldRules }),
    ),
    http.post("/api/catalogs/:catalogId/field-rules", async ({ request }) => {
      const body = (await request.json()) as Partial<FieldRule>;
      if (!body.table_field_id || !body.action) {
        return HttpResponse.json(
          { type: "validation", title: "Validation", status: 422 },
          { status: 422 },
        );
      }
      const link = fieldRuleFromBody(state, {
        ...body,
        table_field_id: body.table_field_id,
        action: body.action,
      });
      state.fieldRules.push(link);
      return HttpResponse.json(link, { status: 201 });
    }),
    http.patch(
      "/api/catalogs/:catalogId/field-rules/:id",
      async ({ params, request }) => {
        const link = state.fieldRules.find(
          (item) => item.id === String(params.id),
        );
        if (!link) return notFound();
        const stale = requireIfMatch(request, link);
        if (stale) return stale;
        const body = (await request.json()) as Partial<FieldRule>;
        Object.assign(link, body, { row_version: link.row_version + 1 });
        return HttpResponse.json(link);
      },
    ),
    http.delete("/api/catalogs/:catalogId/field-rules/:id", ({ params }) => {
      const link = state.fieldRules.find(
        (item) => item.id === String(params.id),
      );
      if (!link) return notFound();
      state.fieldRules = state.fieldRules.filter((item) => item.id !== link.id);
      return HttpResponse.json({ ok: true });
    }),
    http.get("/api/catalogs/:catalogId/table-routes", () =>
      HttpResponse.json({ items: state.tableRoutes }),
    ),
    http.post("/api/catalogs/:catalogId/table-routes", async ({ request }) => {
      const body = (await request.json()) as Partial<TableRoute>;
      const route = makeTableRoute({
        id: `TRT-${state.tableRoutes.length + 1}`,
        catalog_table_id: body.catalog_table_id ?? "CTB-TEST-1",
        name: body.name ?? null,
        conditions: body.conditions ?? [],
        rank: body.rank ?? 0,
      });
      state.tableRoutes.push(route);
      return HttpResponse.json(route, { status: 201 });
    }),
    http.patch(
      "/api/catalogs/:catalogId/table-routes/:id",
      async ({ params, request }) => {
        const route = state.tableRoutes.find(
          (item) => item.id === String(params.id),
        );
        if (!route) return notFound();
        const stale = requireIfMatch(request, route);
        if (stale) return stale;
        const body = (await request.json()) as Partial<TableRoute>;
        Object.assign(route, body, { row_version: route.row_version + 1 });
        return HttpResponse.json(route);
      },
    ),
    http.delete("/api/catalogs/:catalogId/table-routes/:id", ({ params }) => {
      const route = state.tableRoutes.find(
        (item) => item.id === String(params.id),
      );
      if (!route) return notFound();
      state.tableRoutes = state.tableRoutes.filter(
        (item) => item.id !== route.id,
      );
      return HttpResponse.json({ ok: true });
    }),
    http.get("/api/catalogs/:catalogId/views", () =>
      HttpResponse.json({ items: state.views }),
    ),
    http.get("/api/catalogs/:catalogId/views/:viewId/versions", ({ params }) =>
      HttpResponse.json({
        items: state.views
          .filter((view) => view.id === params.viewId)
          .map((view) => view.latest_version),
      }),
    ),
    http.delete(
      "/api/catalogs/:catalogId/views/:viewId/versions/:versionId",
      ({ params }) => {
        state.views = state.views.filter((view) => view.id !== params.viewId);
        return HttpResponse.json({ ok: true });
      },
    ),
    http.post("/api/catalogs/:catalogId/views", async ({ request }) => {
      const body = (await request.json()) as SaveCatalogViewBody;
      const existing = state.views.find((view) => view.name === body.name);
      const id = existing?.id ?? `VWS-${state.views.length + 1}`;
      const versionNumber = (existing?.latest_version.version_number ?? 0) + 1;
      const saved = makeCatalogView({
        id,
        name: body.name,
        latest_version: {
          ...makeCatalogView({ id }).latest_version,
          id: `VWV-${id}-${versionNumber}`,
          version_number: versionNumber,
          alias: body.alias,
          description: body.description ?? null,
          sql_text: body.sql_text,
          geometry_field_key: body.geometry_field_key,
          table_ids: body.table_ids,
          fields: body.field_keys.map((field_key, sort_order) => ({
            field_key,
            sort_order,
          })),
        },
      });
      state.views = [
        ...state.views.filter((view) => view.id !== id),
        saved,
      ].sort((left, right) => left.name.localeCompare(right.name));
      return HttpResponse.json(saved, { status: 201 });
    }),
  ];
}
