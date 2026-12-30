import type { GridApi } from "ag-grid-community";
import { describe, expect, it, vi } from "vitest";

import { clearColumnFilters } from "./clear-column-filters";

/** A grid holding a filter model, recording the order of its calls. */
function fakeGrid(name: string, model: Record<string, unknown>, log: string[]) {
  const current = { ...model };
  const api = {
    getFilterModel: () => ({ ...current }),
    setColumnFilterModel: vi.fn((key: string) => {
      log.push(`${name}:clear:${key}`);
      // The grid forgets the filter.
      Reflect.deleteProperty(current, key);
      return Promise.resolve();
    }),
    onFilterChanged: vi.fn(() => {
      log.push(`${name}:filterChanged`);
    }),
    refreshServerSide: vi.fn(() => {
      log.push(`${name}:refresh`);
    }),
  };
  return { api: api as unknown as GridApi<unknown>, current };
}

const city = { filterType: "text", type: "equals", filter: "x" };

describe("clearColumnFilters", () => {
  it("clears a shared column in both grids before either reloads", async () => {
    const log: string[] = [];
    const raw = fakeGrid("raw", { mario_id: city }, log);
    const enrichment = fakeGrid("enrichment", { mario_id: city }, log);

    await clearColumnFilters([raw.api, enrichment.api], ["mario_id"]);

    expect(log).toEqual([
      "raw:clear:mario_id",
      "enrichment:clear:mario_id",
      "raw:filterChanged",
      "enrichment:filterChanged",
    ]);
  });

  it("reloads the grid that held no such filter instead of re-filtering it", async () => {
    const log: string[] = [];
    const raw = fakeGrid("raw", {}, log);
    const enrichment = fakeGrid("enrichment", { city }, log);

    await clearColumnFilters([raw.api, enrichment.api], ["city"]);

    expect(log).toEqual([
      "enrichment:clear:city",
      "raw:refresh",
      "enrichment:filterChanged",
    ]);
  });

  it("clears every filter of every grid for all", async () => {
    const log: string[] = [];
    const raw = fakeGrid("raw", { a: city }, log);
    const enrichment = fakeGrid("enrichment", { b: city, c: city }, log);

    await clearColumnFilters([raw.api, enrichment.api], "all");

    expect({ raw: raw.current, enrichment: enrichment.current }).toEqual({
      raw: {},
      enrichment: {},
    });
  });

  it("leaves the grids alone when no grid holds the filter", async () => {
    const log: string[] = [];
    const raw = fakeGrid("raw", { a: city }, log);

    await clearColumnFilters([raw.api], ["missing"]);

    expect(log).toEqual([]);
  });
});
