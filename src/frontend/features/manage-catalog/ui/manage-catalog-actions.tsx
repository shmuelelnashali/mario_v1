"use client";

import { useState } from "react";

import { EditCatalogDialog } from "./edit-catalog-dialog";
import { ArchiveCatalogButton } from "./archive-catalog-button";
import type { Catalog } from "@/entities/catalog";
import { canEditCatalogSchema, useMe } from "@/entities/session";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";

type ManageCatalogActionsProps = {
  catalog: Catalog;
};

export function ManageCatalogActions({ catalog }: ManageCatalogActionsProps) {
  const { data: me } = useMe();
  const [isEditOpen, setIsEditOpen] = useState(false);

  if (!catalog.is_active || !canEditCatalogSchema(me, catalog.teams)) {
    return null;
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        onClick={() => setIsEditOpen(true)}
        type="button"
        variant="outline"
      >
        {copy.catalogs.details.edit}
      </Button>
      <ArchiveCatalogButton catalog={catalog} />
      <EditCatalogDialog
        catalog={catalog}
        onOpenChange={setIsEditOpen}
        open={isEditOpen}
      />
    </div>
  );
}
