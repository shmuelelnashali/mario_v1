import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  routeIssue,
  type RouteCheck,
} from "../../../service/work-validation/route-check";

const routes: RouteCheck[] = [
  {
    tableId: "CTB-ROADS",
    tableName: "כבישים",
    routeName: "קו",
    conditions: [{ on: "raw:kind", op: "equals", value: "line" }],
  },
  {
    tableId: "CTB-BLD",
    tableName: "מבנים",
    routeName: null,
    conditions: [],
  },
];

function issueFor(targetTableId: string | null, kind: string) {
  return routeIssue({
    routes,
    targetTableId,
    conditionRow: { "raw:kind": kind },
  });
}

describe("routeIssue", () => {
  it("warns when the first matching route points to another table", () => {
    expect(issueFor("CTB-BLD", "line")).toEqual({
      field: "target_table_id",
      check: "route",
      severity: "warning",
      reason: "route_mismatch",
      limit: "כבישים",
      value: "קו",
    });
  });

  it("says nothing when the first matching route agrees with the row", () => {
    expect(issueFor("CTB-ROADS", "line")).toBeNull();
    expect(issueFor("CTB-BLD", "polygon")).toBeNull();
  });

  it("leaves out the route name when the route has none", () => {
    expect(issueFor("CTB-ROADS", "polygon")).toEqual(
      expect.not.objectContaining({ value: expect.anything() }),
    );
    expect(issueFor("CTB-ROADS", "polygon")?.limit).toBe("מבנים");
  });

  it("says nothing on a row without a table: routing assigns it", () => {
    expect(issueFor(null, "line")).toBeNull();
  });

  it("says nothing when no route matches", () => {
    expect(
      routeIssue({
        routes: routes.slice(0, 1),
        targetTableId: "CTB-BLD",
        conditionRow: { "raw:kind": "polygon" },
      }),
    ).toBeNull();
  });
});
