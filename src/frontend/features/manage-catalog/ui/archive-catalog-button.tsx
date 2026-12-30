"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  catalogsErrorMessage,
  invalidateCatalogsOnStale,
  useArchiveCatalog,
  type Catalog,
} from "@/entities/catalog";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";

type ArchiveCatalogButtonProps = {
  catalog: Catalog;
};

export function ArchiveCatalogButton({ catalog }: ArchiveCatalogButtonProps) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const archiveMutation = useArchiveCatalog(catalog.id);
  const [isOpen, setIsOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function onConfirm() {
    setErrorMessage(null);
    try {
      await archiveMutation.mutateAsync({ rowVersion: catalog.row_version });
      setIsOpen(false);
      router.push("/catalogs");
    } catch (error) {
      setErrorMessage(catalogsErrorMessage(error));
      invalidateCatalogsOnStale(queryClient, error);
    }
  }

  return (
    <>
      <Button
        onClick={() => {
          setErrorMessage(null);
          setIsOpen(true);
        }}
        type="button"
        variant="destructive"
      >
        {copy.catalogs.archive.action}
      </Button>
      <ConfirmDialog
        confirmLabel={copy.catalogs.archive.confirm}
        description={copy.catalogs.archive.description}
        errorMessage={errorMessage}
        isPending={archiveMutation.isPending}
        onConfirm={() => void onConfirm()}
        onOpenChange={setIsOpen}
        open={isOpen}
        pendingLabel={copy.catalogs.archive.pending}
        title={copy.catalogs.archive.title}
      />
    </>
  );
}
