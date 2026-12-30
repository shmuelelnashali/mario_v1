"use client";

import { useState } from "react";

import { teamsErrorMessage, useCreateTeam } from "@/entities/team";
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

type CreateTeamDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (teamId: string) => void;
};

export function CreateTeamDialog({
  open,
  onOpenChange,
  onCreated,
}: CreateTeamDialogProps) {
  const createTeam = useCreateTeam();
  const [name, setName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  function submit() {
    const trimmed = name.trim();
    if (!trimmed) {
      setFormError(teamsCopy.addTeamNameRequired);
      return;
    }
    setFormError(null);
    void createTeam
      .mutateAsync({ name: trimmed })
      .then((team) => {
        setName("");
        onOpenChange(false);
        onCreated?.(team.id);
      })
      .catch((error: unknown) => {
        setFormError(teamsErrorMessage(error));
      });
  }

  return (
    <Dialog
      onOpenChange={(next) => {
        if (!next) {
          setName("");
          setFormError(null);
        }
        onOpenChange(next);
      }}
      open={open}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{teamsCopy.addTeamTitle}</DialogTitle>
          <DialogDescription>{teamsCopy.addTeamDescription}</DialogDescription>
        </DialogHeader>
        <label className="flex flex-col gap-1 text-sm">
          <span>{teamsCopy.addTeamName}</span>
          <Input
            onChange={(event) => setName(event.target.value)}
            value={name}
          />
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
          <Button
            disabled={createTeam.isPending}
            onClick={submit}
            type="button"
          >
            {createTeam.isPending
              ? teamsCopy.addTeamSubmitting
              : teamsCopy.addTeamSubmit}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
