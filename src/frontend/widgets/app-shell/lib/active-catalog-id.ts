/**
 * When the path is inside a single catalog (`/catalogs/{catalogId}/…`), return that id.
 * The catalogs list (`/catalogs`) has no active catalog.
 */
export function activeCatalogIdFromPath(pathname: string): string | null {
  const [section, catalogId] = pathname.split("/").filter(Boolean);
  if (section !== "catalogs" || !catalogId) {
    return null;
  }
  return catalogId;
}
