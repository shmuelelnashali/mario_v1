"use client";

import { PlusIcon } from "lucide-react";
import { useState } from "react";

import { CatalogTableFormDialog } from "./catalog-table-form-dialog";
import { useCreateCatalogTable, useCatalog } from "@/entities/catalog";
import { canEditCatalogSchema, useMe } from "@/entities/session";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";

type AddCatalogTableButtonProps = {
  catalogId: string;
};

export function AddCatalogTableButton({
  catalogId,
}: AddCatalogTableButtonProps) {
  const { data: me } = useMe();
  const { data: catalog } = useCatalog(catalogId);
  const canEdit =
    Boolean(catalog?.is_active) && canEditCatalogSchema(me, catalog?.teams);
  const mutation = useCreateCatalogTable(catalogId);
  const [isOpen, setIsOpen] = useState(false);

  if (!canEdit) {
    return null;
  }

  return (
    <>
      <Button onClick={() => setIsOpen(true)} type="button">
        <PlusIcon />
        {copy.catalogs.tables.add}
      </Button>
      <CatalogTableFormDialog
        description={copy.catalogs.tables.createDialog.description}
        onOpenChange={setIsOpen}
        onSubmit={(body) => mutation.mutateAsync(body)}
        open={isOpen}
        submitLabel={copy.common.create}
        submittingLabel={copy.common.creating}
        title={copy.catalogs.tables.createDialog.title}
      />
    </>
  );
}
