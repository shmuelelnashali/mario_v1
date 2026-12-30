import { CatalogsListContent } from "./catalogs-list-content";
import { listCatalogsForPage } from "@/modules/catalog/public";

export async function CatalogsListPage() {
  const items = await listCatalogsForPage();
  return (
    <div className="w-full px-6 py-6">
      <CatalogsListContent initialData={{ items }} />
    </div>
  );
}
