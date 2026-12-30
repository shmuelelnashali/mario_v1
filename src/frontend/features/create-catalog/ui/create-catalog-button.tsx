"use client";

import { PlusIcon } from "lucide-react";
import { useState } from "react";

import { CreateCatalogDialog } from "./create-catalog-dialog";
import { canCreateCatalog, useMe } from "@/entities/session";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";

export function CreateCatalogButton() {
  const { data: me } = useMe();
  const [isOpen, setIsOpen] = useState(false);

  if (!canCreateCatalog(me)) {
    return null;
  }

  return (
    <>
      <Button onClick={() => setIsOpen(true)} type="button">
        <PlusIcon />
        {copy.catalogs.create.ariaAdd}
      </Button>
      {isOpen ? (
        <CreateCatalogDialog onOpenChange={setIsOpen} open={isOpen} />
      ) : null}
    </>
  );
}
