import { copy } from "@/shared/copy";

export type CatalogTabId = "details" | "tables" | "fields" | "views";

type CatalogTab = {
  id: CatalogTabId;
  /** Route segment under `/catalogs/{catalogId}`; empty for the default tab. */
  segment: string;
  label: string;
};

export const CATALOG_TABS: readonly CatalogTab[] = [
  { id: "details", segment: "", label: copy.catalogs.tabs.details },
  { id: "tables", segment: "tables", label: copy.catalogs.tabs.tables },
  { id: "fields", segment: "fields", label: copy.catalogs.tabs.fields },
  { id: "views", segment: "views", label: copy.catalogs.tabs.views },
];

export function catalogTabHref(catalogId: string, tab: CatalogTab): string {
  const base = `/catalogs/${catalogId}`;
  return tab.segment === "" ? base : `${base}/${tab.segment}`;
}

/** Active tab from the URL; anything unknown falls back to the default tab. */
export function resolveCatalogTab(
  pathname: string,
  catalogId: string,
): CatalogTabId {
  const base = `/catalogs/${catalogId}/`;
  if (!pathname.startsWith(base)) {
    return "details";
  }
  const segment = pathname.slice(base.length).split("/")[0];
  const match = CATALOG_TABS.find((tab) => tab.segment === segment);
  return match?.id ?? "details";
}
