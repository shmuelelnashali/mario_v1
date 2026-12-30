"use client";

import { useState } from "react";

import { ProposeFieldDialog } from "./propose-field-dialog";
import { useCatalogs } from "@/entities/catalog";
import { canEditCatalogSchema, useMe } from "@/entities/session";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";

type ProposeFieldButtonProps = {
  onCreated?: (fieldId: string) => void;
  /** Restrict the proposing catalog (the catalog editor proposes for its own catalog). */
  onlyCatalogId?: string;
  variant?: "default" | "outline";
};

export function ProposeFieldButton({
  onCreated,
  onlyCatalogId,
  variant = "default",
}: ProposeFieldButtonProps) {
  const { data: me } = useMe();
  const { data: catalogs = [] } = useCatalogs();
  const [isOpen, setIsOpen] = useState(false);

  const editableCatalogs = catalogs.filter(
    (catalog) =>
      (onlyCatalogId === undefined || catalog.id === onlyCatalogId) &&
      canEditCatalogSchema(me, catalog.teams),
  );

  if (editableCatalogs.length === 0) {
    return null;
  }

  return (
    <>
      <Button onClick={() => setIsOpen(true)} type="button" variant={variant}>
        {copy.standard.library.propose.action}
      </Button>
      <ProposeFieldDialog
        catalogs={editableCatalogs}
        onCreated={onCreated}
        onOpenChange={setIsOpen}
        open={isOpen}
      />
    </>
  );
}
