"use client";

import { useState } from "react";

import { teamsErrorMessage, useDeleteTeamCatalog } from "@/entities/team";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";

const teamsCopy = copy.adminUsers.teams;

type UnlinkTeamCatalogButtonProps = {
  teamId: string;
  catalogId: string;
  catalogName: string;
};

export function UnlinkTeamCatalogButton({
  teamId,
  catalogId,
  catalogName,
}: UnlinkTeamCatalogButtonProps) {
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const deleteCatalog = useDeleteTeamCatalog(teamId);

  return (
    <>
      <Button
        aria-label={`${teamsCopy.unlinkCatalog}: ${catalogName}`}
        onClick={() => {
          setErrorMessage(null);
          setIsConfirmOpen(true);
        }}
        size="sm"
        type="button"
        variant="ghost"
      >
        {teamsCopy.unlinkCatalog}
      </Button>
      <ConfirmDialog
        confirmLabel={teamsCopy.unlinkCatalogConfirm}
        description={teamsCopy.unlinkCatalogDescription}
        errorMessage={errorMessage}
        isPending={deleteCatalog.isPending}
        onConfirm={() => {
          setErrorMessage(null);
          void deleteCatalog
            .mutateAsync(catalogId)
            .then(() => setIsConfirmOpen(false))
            .catch((error: unknown) => {
              setErrorMessage(teamsErrorMessage(error));
            });
        }}
        onOpenChange={setIsConfirmOpen}
        open={isConfirmOpen}
        pendingLabel={teamsCopy.unlinkCatalogPending}
        title={teamsCopy.unlinkCatalogTitle}
      />
    </>
  );
}
