"use client";

import { useState } from "react";

import { LinkTeamCatalogDialog } from "./link-team-catalog-dialog";
import { UnlinkTeamCatalogButton } from "./unlink-team-catalog-button";
import {
  TeamsApiError,
  teamsErrorMessage,
  useTeamCatalogs,
} from "@/entities/team";
import { copy } from "@/shared/copy";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Skeleton } from "@/shared/ui/skeleton";

const teamsCopy = copy.adminUsers.teams;

type TeamLinkedCatalogsDialogProps = {
  teamId: string;
  canManageLinks: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function TeamLinkedCatalogsDialog({
  teamId,
  canManageLinks,
  open,
  onOpenChange,
}: TeamLinkedCatalogsDialogProps) {
  const catalogsQuery = useTeamCatalogs({ teamId, enabled: open });
  const [isLinkOpen, setIsLinkOpen] = useState(false);
  const catalogs = catalogsQuery.data ?? [];

  return (
    <>
      <Dialog onOpenChange={onOpenChange} open={open}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{teamsCopy.linkedCatalogsTitle}</DialogTitle>
            <DialogDescription>
              {teamsCopy.linkedCatalogsDescription}
            </DialogDescription>
          </DialogHeader>
          {catalogsQuery.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : catalogsQuery.error ? (
            <ErrorState
              description={teamsErrorMessage(catalogsQuery.error)}
              onRetry={() => void catalogsQuery.refetch()}
              title={teamsCopy.catalogsLoadError}
              traceId={
                catalogsQuery.error instanceof TeamsApiError
                  ? catalogsQuery.error.traceId
                  : undefined
              }
            />
          ) : catalogs.length === 0 ? (
            <EmptyState title={teamsCopy.catalogsEmpty} />
          ) : (
            <ul className="flex flex-col gap-2">
              {catalogs.map((catalog) => (
                <li
                  key={catalog.catalog_id}
                  className="flex items-center justify-between gap-2"
                >
                  <Badge variant="outline">{catalog.name}</Badge>
                  {canManageLinks ? (
                    <UnlinkTeamCatalogButton
                      catalogId={catalog.catalog_id}
                      catalogName={catalog.name}
                      teamId={teamId}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          <DialogFooter>
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              {copy.common.cancel}
            </Button>
            {canManageLinks ? (
              <Button onClick={() => setIsLinkOpen(true)} type="button">
                {teamsCopy.linkCatalog}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {canManageLinks ? (
        <LinkTeamCatalogDialog
          linkedCatalogs={catalogs}
          onOpenChange={setIsLinkOpen}
          open={isLinkOpen}
          teamId={teamId}
        />
      ) : null}
    </>
  );
}
