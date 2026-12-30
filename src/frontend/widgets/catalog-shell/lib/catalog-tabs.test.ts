import { describe, expect, it } from "vitest";

import {
  CATALOG_TABS,
  catalogTabHref,
  resolveCatalogTab,
} from "./catalog-tabs";

describe("resolveCatalogTab", () => {
  it.each([
    ["/catalogs/G1", "details"],
    ["/catalogs/G1/", "details"],
    ["/catalogs/G1/tables", "tables"],
    ["/catalogs/G1/fields", "fields"],
    ["/catalogs/G1/views", "views"],
    ["/catalogs/G1/unknown", "details"],
    ["/elsewhere", "details"],
  ])("maps %s to the %s tab", (pathname, expected) => {
    expect(resolveCatalogTab(pathname, "G1")).toBe(expected);
  });
});

describe("catalogTabHref", () => {
  it("links the default tab to the catalog root and others to their segment", () => {
    const hrefs = CATALOG_TABS.map((tab) => catalogTabHref("G1", tab));

    expect(hrefs).toEqual([
      "/catalogs/G1",
      "/catalogs/G1/tables",
      "/catalogs/G1/fields",
      "/catalogs/G1/views",
    ]);
  });
});
