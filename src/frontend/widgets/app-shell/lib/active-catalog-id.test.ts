import { describe, expect, it } from "vitest";

import { activeCatalogIdFromPath } from "./active-catalog-id";

describe("activeCatalogIdFromPath", () => {
  it("returns null outside a catalog page", () => {
    expect(activeCatalogIdFromPath("/")).toBeNull();
    expect(activeCatalogIdFromPath("/catalogs")).toBeNull();
    expect(activeCatalogIdFromPath("/catalogs/")).toBeNull();
    expect(activeCatalogIdFromPath("/admin/field-library")).toBeNull();
  });

  it("returns the catalog id for a catalog page and its tabs", () => {
    expect(activeCatalogIdFromPath("/catalogs/CAT-1")).toBe("CAT-1");
    expect(activeCatalogIdFromPath("/catalogs/CAT-1/tables")).toBe("CAT-1");
    expect(activeCatalogIdFromPath("/catalogs/CAT-1/fields")).toBe("CAT-1");
  });
});
