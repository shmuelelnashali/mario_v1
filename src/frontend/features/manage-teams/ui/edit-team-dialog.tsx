"use client";

import { useState } from "react";

import { teamsErrorMessage, usePatchTeam } from "@/entities/team";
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
import { Input } from "@/shared/ui/input";

const teamsCopy = copy.adminUsers.teams;

type EditTeamDialogProps = {
  teamId: string;
  teamName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

function EditTeamDialogForm({
  teamId,
  teamName,
  onOpenChange,
}: {
  teamId: string;
  teamName: string;
  onOpenChange: (open: boolean) => void;
}) {
  const patchTeam = usePatchTeam();
  const [name, setName] = useState(teamName);
  const [formError, setFormError] = useState<string | null>(null);

  function submit() {
    const trimmed = name.trim();
    if (!trimmed) {
      setFormError(teamsCopy.addTeamNameRequired);
      return;
    }
    setFormError(null);
    void patchTeam
      .mutateAsync({ teamId, body: { name: trimmed } })
      .then(() => {
        onOpenChange(false);
      })
      .catch((error: unknown) => {
        setFormError(teamsErrorMessage(error));
      });
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{teamsCopy.editTeamTitle}</DialogTitle>
        <DialogDescription>{teamsCopy.editTeamDescription}</DialogDescription>
      </DialogHeader>
      <label className="flex flex-col gap-1 text-sm">
        <span>{teamsCopy.addTeamName}</span>
        <Input onChange={(event) => setName(event.target.value)} value={name} />
      </label>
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
        <Button disabled={patchTeam.isPending} onClick={submit} type="button">
          {patchTeam.isPending
            ? teamsCopy.editTeamSubmitting
            : teamsCopy.editTeamSubmit}
        </Button>
      </DialogFooter>
    </>
  );
}

export function EditTeamDialog({
  teamId,
  teamName,
  open,
  onOpenChange,
}: EditTeamDialogProps) {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent>
        {open ? (
          <EditTeamDialogForm
            key={`${teamId}:${teamName}`}
            onOpenChange={onOpenChange}
            teamId={teamId}
            teamName={teamName}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
