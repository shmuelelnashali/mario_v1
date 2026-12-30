"use client";

import { EllipsisVerticalIcon } from "lucide-react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { CatalogTableFormDialog } from "./catalog-table-form-dialog";
import {
  catalogsErrorMessage,
  invalidateCatalogsOnStale,
  useArchiveCatalogTable,
  useCatalog,
  useUpdateCatalogTable,
  type CatalogTable,
} from "@/entities/catalog";
import { canEditCatalogSchema, useMe } from "@/entities/session";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";

type CatalogTableActionsProps = {
  catalogId: string;
  table: CatalogTable;
};

type OpenDialog = "edit" | "archive" | null;

export function CatalogTableActions({
  catalogId,
  table,
}: CatalogTableActionsProps) {
  const queryClient = useQueryClient();
  const { data: me } = useMe();
  const { data: catalog } = useCatalog(catalogId);
  const canEdit =
    Boolean(catalog?.is_active) &&
    table.is_active &&
    canEditCatalogSchema(me, catalog?.teams);
  const updateMutation = useUpdateCatalogTable(catalogId, table.id);
  const archiveMutation = useArchiveCatalogTable(catalogId, table.id);
  const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  async function onConfirmArchive() {
    setArchiveError(null);
    try {
      await archiveMutation.mutateAsync({ rowVersion: table.row_version });
      setOpenDialog(null);
    } catch (error) {
      setArchiveError(catalogsErrorMessage(error));
      invalidateCatalogsOnStale(queryClient, error);
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label={`${copy.catalogs.tables.actions}: ${table.display_name}`}
            size="icon"
            type="button"
            variant="ghost"
          >
            <EllipsisVerticalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {canEdit ? (
            <DropdownMenuItem onSelect={() => setOpenDialog("edit")}>
              {copy.common.edit}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem asChild>
            <Link href={`/catalogs/${catalogId}/fields?table=${table.id}`}>
              {copy.catalogs.tables.fieldsLink}
            </Link>
          </DropdownMenuItem>
          {canEdit ? (
            <DropdownMenuItem
              onSelect={() => {
                setArchiveError(null);
                setOpenDialog("archive");
              }}
              variant="destructive"
            >
              {copy.catalogs.archive.action}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {canEdit ? (
        <CatalogTableFormDialog
          description={copy.catalogs.tables.editDialog.description}
          onOpenChange={(open) => setOpenDialog(open ? "edit" : null)}
          onSubmit={(body) =>
            updateMutation.mutateAsync({
              // The key is fixed at creation.
              body: {
                alias: body.alias,
                display_name: body.display_name,
                description: body.description,
                sde_owner: body.sde_owner,
                sde_password: body.sde_password,
              },
              rowVersion: table.row_version,
            })
          }
          open={openDialog === "edit"}
          submitLabel={copy.common.save}
          submittingLabel={copy.common.saving}
          table={table}
          title={copy.catalogs.tables.editDialog.title}
        />
      ) : null}
      <ConfirmDialog
        confirmLabel={copy.catalogs.tables.archiveDialog.confirm}
        description={copy.catalogs.tables.archiveDialog.description}
        errorMessage={archiveError}
        isPending={archiveMutation.isPending}
        onConfirm={() => void onConfirmArchive()}
        onOpenChange={(open) => setOpenDialog(open ? "archive" : null)}
        open={openDialog === "archive"}
        pendingLabel={copy.catalogs.tables.archiveDialog.pending}
        title={copy.catalogs.tables.archiveDialog.title}
      />
    </>
  );
}
