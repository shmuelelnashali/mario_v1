"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import {
  createUserFormSchema,
  GLOBAL_ACTIONS,
  PARTICULAR_ACTIONS,
  selectedGlobalActions,
  toCreateUserBody,
  type CreateUserFormValues,
} from "../model/create-user-schema";
import {
  applyUsersError,
  useCreateUser,
  useSetUserGlobalPermission,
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
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/shared/ui/form";
import { Checkbox } from "@/shared/ui/checkbox";
import { Input } from "@/shared/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";

const TEAM_NONE = "__none__";

const createCopy = copy.adminUsers.create;
const adminCopy = copy.adminUsers;

type TeamOption = { id: string; name: string };

type CreateUserDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isSuperAdmin: boolean;
  teams: readonly TeamOption[];
};

const emptyValues: CreateUserFormValues = {
  email: "",
  password: "",
  display_name: "",
  team_id: undefined,
  title: "",
  is_super_admin: false,
  particular_actions: [],
  global_actions: [],
};

function toggleAction(current: string[], action: string, enabled: boolean) {
  if (enabled) {
    return current.includes(action) ? current : [...current, action];
  }
  return current.filter((item) => item !== action);
}

export function CreateUserDialog({
  open,
  onOpenChange,
  isSuperAdmin,
  teams,
}: CreateUserDialogProps) {
  const isTeamRequired = !isSuperAdmin;
  const createMutation = useCreateUser();
  const globalMutation = useSetUserGlobalPermission();
  const [formError, setFormError] = useState<string | null>(null);
  const schema = createUserFormSchema({ requireTeam: isTeamRequired });
  const form = useForm<CreateUserFormValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyValues,
  });
  const teamId = useWatch({ control: form.control, name: "team_id" });

  function onSubmit(values: CreateUserFormValues) {
    setFormError(null);
    void createMutation
      .mutateAsync(toCreateUserBody(values, { allowSuperAdmin: isSuperAdmin }))
      .then(async (created) => {
        if (isSuperAdmin) {
          const globals = selectedGlobalActions(values);
          for (const action of globals) {
            await globalMutation.mutateAsync({
              userId: created.id,
              action,
              enabled: true,
            });
          }
        }
        onOpenChange(false);
        form.reset(emptyValues);
      })
      .catch((error: unknown) => {
        setFormError(
          applyUsersError({
            error,
            setError: form.setError,
            fieldMap: {
              email: "email",
              password: "password",
              display_name: "display_name",
              team_id: "team_id",
              title: "title",
              is_super_admin: "is_super_admin",
            },
            conflictField: "email",
          }),
        );
      });
  }

  const isSubmitting =
    form.formState.isSubmitting ||
    createMutation.isPending ||
    globalMutation.isPending;

  return (
    <Dialog
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          form.reset(emptyValues);
          setFormError(null);
        }
        onOpenChange(nextOpen);
      }}
      open={open}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{createCopy.title}</DialogTitle>
          <DialogDescription>
            {isSuperAdmin
              ? createCopy.description
              : createCopy.descriptionManager}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            className="space-y-4"
            onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-4">
                <FormField
                  control={form.control}
                  name="display_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{createCopy.displayName}</FormLabel>
                      <FormControl>
                        <Input autoComplete="name" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{createCopy.email}</FormLabel>
                      <FormControl>
                        <Input autoComplete="email" type="email" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{createCopy.password}</FormLabel>
                      <FormControl>
                        <Input
                          autoComplete="new-password"
                          type="password"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{createCopy.titleField}</FormLabel>
                      <FormControl>
                        <Input {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {isSuperAdmin ? (
                  <FormField
                    control={form.control}
                    name="is_super_admin"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center gap-2">
                        <FormControl>
                          <Checkbox
                            checked={field.value}
                            onCheckedChange={(enabled) =>
                              field.onChange(enabled === true)
                            }
                          />
                        </FormControl>
                        <FormLabel className="font-normal">
                          {createCopy.isSuperAdmin}
                        </FormLabel>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ) : null}
              </div>
              <div className="flex flex-col gap-3">
                <FormField
                  control={form.control}
                  name="team_id"
                  render={({ field }) => (
                    <FormItem className="gap-1">
                      <FormLabel className="text-sm font-normal">
                        {createCopy.team}
                      </FormLabel>
                      <Select
                        onValueChange={(value) => {
                          const nextTeam =
                            value === TEAM_NONE ? undefined : value;
                          field.onChange(nextTeam);
                          if (!nextTeam) {
                            form.setValue("particular_actions", []);
                          } else {
                            form.clearErrors("team_id");
                          }
                        }}
                        value={field.value ?? TEAM_NONE}
                      >
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue
                              placeholder={createCopy.teamPlaceholder}
                            />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent position="popper">
                          <SelectItem value={TEAM_NONE}>
                            {createCopy.teamPlaceholder}
                          </SelectItem>
                          {teams.map((team) => (
                            <SelectItem key={team.id} value={team.id}>
                              {team.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="particular_actions"
                  render={({ field }) => (
                    <FormItem className="gap-1.5">
                      <p className="text-sm font-medium">
                        {createCopy.particularActions}
                      </p>
                      <div className="flex flex-col gap-1.5">
                        {PARTICULAR_ACTIONS.map((action) => (
                          <label
                            key={action}
                            className="flex items-center gap-2 text-sm"
                          >
                            <Checkbox
                              checked={field.value.includes(action)}
                              onCheckedChange={(enabled) => {
                                if (!teamId) {
                                  form.setError("team_id", {
                                    type: "manual",
                                    message: createCopy.teamRequired,
                                  });
                                  return;
                                }
                                field.onChange(
                                  toggleAction(
                                    field.value,
                                    action,
                                    enabled === true,
                                  ),
                                );
                              }}
                            />
                            <span>{adminCopy.particularActions[action]}</span>
                          </label>
                        ))}
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {isSuperAdmin ? (
                  <FormField
                    control={form.control}
                    name="global_actions"
                    render={({ field }) => (
                      <FormItem>
                        <p className="text-sm font-medium">
                          {createCopy.globalActions}
                        </p>
                        <div className="flex flex-col gap-1.5">
                          {GLOBAL_ACTIONS.map((action) => (
                            <label
                              key={action}
                              className="flex items-center gap-2 text-sm"
                            >
                              <Checkbox
                                checked={field.value.includes(action)}
                                onCheckedChange={(enabled) =>
                                  field.onChange(
                                    toggleAction(
                                      field.value,
                                      action,
                                      enabled === true,
                                    ),
                                  )
                                }
                              />
                              <span>{adminCopy.globalActions[action]}</span>
                            </label>
                          ))}
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ) : null}
              </div>
            </div>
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
                {isSubmitting ? createCopy.submitting : createCopy.submit}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
