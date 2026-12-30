"use client";

import { useId, useState } from "react";

import { useCatalogs } from "@/entities/catalog";
import {
  teamsErrorMessage,
  usePutTeamCatalog,
  type TeamCatalog,
} from "@/entities/team";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";

const teamsCopy = copy.adminUsers.teams;
const CATALOG_NONE = "__none__";

type LinkTeamCatalogDialogProps = {
  teamId: string;
  linkedCatalogs: readonly TeamCatalog[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function LinkTeamCatalogDialog({
  teamId,
  linkedCatalogs,
  open,
  onOpenChange,
}: LinkTeamCatalogDialogProps) {
  const catalogsQuery = useCatalogs({ includeArchived: false });
  const putCatalog = usePutTeamCatalog(teamId);
  const catalogLabelId = useId();
  const [catalogId, setCatalogId] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const linkedIds = new Set(
    linkedCatalogs.map((catalog) => catalog.catalog_id),
  );
  const available = (catalogsQuery.data ?? []).filter(
    (catalog) => !linkedIds.has(catalog.id),
  );

  function submit() {
    if (!catalogId) {
      setFormError(teamsCopy.linkCatalogRequired);
      return;
    }
    setFormError(null);
    void putCatalog
      .mutateAsync(catalogId)
      .then(() => {
        setCatalogId("");
        onOpenChange(false);
      })
      .catch((error: unknown) => {
        setFormError(teamsErrorMessage(error));
      });
  }

  return (
    <Dialog
      onOpenChange={(next) => {
        if (!next) {
          setCatalogId("");
          setFormError(null);
        }
        onOpenChange(next);
      }}
      open={open}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{teamsCopy.linkCatalogTitle}</DialogTitle>
          <DialogDescription>
            {teamsCopy.linkCatalogDescription}
          </DialogDescription>
        </DialogHeader>
        {available.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {teamsCopy.linkCatalogEmpty}
          </p>
        ) : (
          <div className="flex flex-col gap-1 text-sm">
            <span id={catalogLabelId}>{teamsCopy.linkCatalogSelect}</span>
            <Select
              onValueChange={(value) =>
                setCatalogId(value === CATALOG_NONE ? "" : value)
              }
              value={catalogId || CATALOG_NONE}
            >
              <SelectTrigger
                aria-labelledby={catalogLabelId}
                className="w-full"
              >
                <SelectValue placeholder={teamsCopy.linkCatalogSelect} />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value={CATALOG_NONE}>
                  {teamsCopy.linkCatalogSelect}
                </SelectItem>
                {available.map((catalog) => (
                  <SelectItem key={catalog.id} value={catalog.id}>
                    {catalog.display_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {formError ? (
          <p className="text-destructive text-sm" role="alert">
            {formError}
          </p>
        ) : null}
        <DialogFooter>
          <Button
            onClick={() => onOpenChange(false)}
            type="button"
            variant="outline"
          >
            {copy.common.cancel}
          </Button>
          <Button
            disabled={putCatalog.isPending || available.length === 0}
            onClick={submit}
            type="button"
          >
            {putCatalog.isPending
              ? teamsCopy.linkCatalogSubmitting
              : teamsCopy.linkCatalogSubmit}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
