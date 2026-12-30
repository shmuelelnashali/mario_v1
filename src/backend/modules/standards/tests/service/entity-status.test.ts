import { describe, expect, it } from "vitest";

import { entityStatus, isDeadEnd } from "../../service/entity-status";
import type { TableTree } from "../../service/hierarchy";

type Node = [fieldKey: string, code: string];

const edge = ([fieldKey, code]: Node, parent: Node = ["", ""]) => ({
  fieldKey,
  code,
  parentFieldKey: parent[0],
  parentCode: parent[1],
  sortOrder: 0,
});

const tree: TableTree = {
  tableId: "T1",
  fields: [
    { fieldKey: "category", parentFieldKey: null },
    { fieldKey: "essence", parentFieldKey: "category" },
    { fieldKey: "detail", parentFieldKey: "essence" },
    { fieldKey: "name", parentFieldKey: null },
  ],
  edges: [
    edge(["category", "A"]),
    edge(["category", "EMPTY"]),
    edge(["essence", "A1"], ["category", "A"]),
    edge(["essence", "A2"], ["category", "A"]),
    edge(["detail", "A1x"], ["essence", "A1"]),
  ],
};

const error = { severity: "error" as const };
const warning = { severity: "warning" as const };

const values = (filled: Record<string, string | null>) => ({
  category: null,
  essence: null,
  detail: null,
  name: null,
  ...filled,
});

const status = (
  filled: Record<string, string | null>,
  issues: { severity: "error" | "warning" }[] | null,
) => entityStatus({ tree, values: values(filled), issues });

const path = { category: "A", essence: "A1", detail: "A1x" };

describe("entityStatus", () => {
  it("is untagged without a target table, however clean the row is", () => {
    expect(
      entityStatus({ tree: undefined, values: { name: "x" }, issues: [] }),
    ).toBe("untagged");
  });

  it("is ready when no check failed as an error, empty fields or not", () => {
    expect(status({}, [])).toBe("ready");
    expect(status(path, [warning])).toBe("ready");
  });

  it("is not ready while any check fails as an error", () => {
    expect(status({ ...path, name: "x" }, [error])).toBe("tagged");
  });

  it("is untagged, while errors remain, until the hierarchy is filled", () => {
    expect(status({ name: "x" }, [error])).toBe("untagged");
    expect(status({ category: "A", essence: "A1" }, [error])).toBe("untagged");
    expect(status(path, [error])).toBe("tagged");
  });

  it("does not count levels the chosen parent has no values for", () => {
    expect(status({ category: "A", essence: "A2" }, [error])).toBe("tagged");
  });

  it("is not ready when the row was never checked", () => {
    expect(status({ ...path, name: "x" }, null)).toBe("tagged");
  });
});

describe("isDeadEnd", () => {
  it("holds for a level with no values under the chosen parent", () => {
    expect(isDeadEnd(tree, "essence", values({ category: "EMPTY" }))).toBe(
      true,
    );
    expect(isDeadEnd(tree, "detail", values({ category: "EMPTY" }))).toBe(true);
  });

  it("does not hold where values exist, or for a root", () => {
    expect(isDeadEnd(tree, "essence", values({ category: "A" }))).toBe(false);
    expect(isDeadEnd(tree, "category", values({}))).toBe(false);
  });
});
