"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import {
  editUserFormSchema,
  toPatchUserBody,
  type EditUserFormValues,
} from "../model/edit-user-schema";
import { EditUserFormFields } from "./edit-user-form-fields";
import {
  applyUsersError,
  usePatchUser,
  type UserListItem,
} from "@/entities/user";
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
import { Form } from "@/shared/ui/form";

const editCopy = copy.adminUsers.edit;

type TeamOption = { id: string; name: string };

type EditUserDialogProps = {
  user: UserListItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  allowSensitive: boolean;
  teams: readonly TeamOption[];
};

export function EditUserDialog({
  user,
  open,
  onOpenChange,
  allowSensitive,
  teams,
}: EditUserDialogProps) {
  const patchMutation = usePatchUser();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<EditUserFormValues>({
    resolver: zodResolver(editUserFormSchema),
    values: {
      display_name: user?.display_name ?? "",
      disabled: Boolean(user?.disabled_at),
      password: "",
      is_super_admin: Boolean(user?.is_super_admin),
    },
  });

  function onSubmit(values: EditUserFormValues) {
    if (!user) {
      return;
    }
    const body = toPatchUserBody(values, {
      allowSensitive,
      original: {
        display_name: user.display_name,
        disabled: Boolean(user.disabled_at),
        is_super_admin: user.is_super_admin,
      },
    });
    if (Object.keys(body).length === 0) {
      onOpenChange(false);
      return;
    }
    setFormError(null);
    void patchMutation
      .mutateAsync({ userId: user.id, body })
      .then(() => onOpenChange(false))
      .catch((error: unknown) => {
        setFormError(
          applyUsersError({
            error,
            setError: form.setError,
            fieldMap: {
              display_name: "display_name",
              password: "password",
              disabled: "disabled",
              is_super_admin: "is_super_admin",
            },
            conflictField: "display_name",
          }),
        );
      });
  }

  const isSubmitting = form.formState.isSubmitting || patchMutation.isPending;

  return (
    <Dialog
      onOpenChange={(next) => {
        if (!next) {
          setFormError(null);
        }
        onOpenChange(next);
      }}
      open={open}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editCopy.title}</DialogTitle>
          <DialogDescription>{editCopy.description}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            className="space-y-4"
            onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
          >
            {user ? (
              <EditUserFormFields
                allowSensitive={allowSensitive}
                form={form}
                teams={teams}
                user={user}
              />
            ) : null}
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
              <Button disabled={isSubmitting} type="submit">
                {isSubmitting ? editCopy.submitting : editCopy.submit}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
