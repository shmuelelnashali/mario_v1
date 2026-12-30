"use client";

import { useState } from "react";

import { teamsErrorMessage, useDeleteTeam } from "@/entities/team";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";

const teamsCopy = copy.adminUsers.teams;

type DeleteTeamDialogProps = {
  teamId: string;
  teamName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: () => void;
};

function DeleteTeamNameStep({
  teamName,
  onCancel,
  onMatched,
}: {
  teamName: string;
  onCancel: () => void;
  onMatched: () => void;
}) {
  const [typedName, setTypedName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);

  function continueAfterNameMatch() {
    if (typedName.trim() !== teamName) {
      setNameError(teamsCopy.deleteTeamNameMismatch);
      return;
    }
    setNameError(null);
    onMatched();
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{teamsCopy.deleteTeamNameTitle}</DialogTitle>
        <DialogDescription>
          {teamsCopy.deleteTeamNameDescription}
        </DialogDescription>
      </DialogHeader>
      <label className="flex flex-col gap-1 text-sm">
        <span>{teamsCopy.deleteTeamNameLabel}</span>
        <Input
          onChange={(event) => setTypedName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              continueAfterNameMatch();
            }
          }}
          value={typedName}
        />
      </label>
      {nameError ? (
        <p className="text-destructive text-sm" role="alert">
          {nameError}
        </p>
      ) : null}
      <DialogFooter>
        <Button onClick={onCancel} type="button" variant="outline">
          {copy.common.cancel}
        </Button>
        <Button onClick={continueAfterNameMatch} type="button">
          {teamsCopy.deleteTeamNameContinue}
        </Button>
      </DialogFooter>
    </>
  );
}

export function DeleteTeamDialog({
  teamId,
  teamName,
  open,
  onOpenChange,
  onDeleted,
}: DeleteTeamDialogProps) {
  const deleteTeam = useDeleteTeam();
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [nameStepKey, setNameStepKey] = useState(0);

  function closeAll() {
    setIsConfirmOpen(false);
    setConfirmError(null);
    onOpenChange(false);
  }

  return (
    <>
      <Dialog
        onOpenChange={(next) => {
          if (!next) {
            closeAll();
            return;
          }
          setNameStepKey((key) => key + 1);
          setIsConfirmOpen(false);
          setConfirmError(null);
          onOpenChange(true);
        }}
        open={open && !isConfirmOpen}
      >
        <DialogContent>
          {open && !isConfirmOpen ? (
            <DeleteTeamNameStep
              key={`${teamId}:${nameStepKey}`}
              onCancel={closeAll}
              onMatched={() => {
                setConfirmError(null);
                setIsConfirmOpen(true);
              }}
              teamName={teamName}
            />
          ) : null}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        confirmLabel={teamsCopy.deleteTeamConfirm}
        description={teamsCopy.deleteTeamDescription}
        errorMessage={confirmError}
        isPending={deleteTeam.isPending}
        onConfirm={() => {
          setConfirmError(null);
          void deleteTeam
            .mutateAsync(teamId)
            .then(() => {
              closeAll();
              onDeleted?.();
            })
            .catch((error: unknown) => {
              setConfirmError(teamsErrorMessage(error));
            });
        }}
        onOpenChange={(next) => {
          if (!next) {
            closeAll();
          }
        }}
        open={isConfirmOpen}
        pendingLabel={teamsCopy.deleteTeamPending}
        title={teamsCopy.deleteTeamTitle}
      />
    </>
  );
}
