"use client";

import type { UseFormReturn } from "react-hook-form";

import type { EditUserFormValues } from "../model/edit-user-schema";
import { EditUserParticularPermissions } from "./edit-user-particular-permissions";
import { EditUserSensitiveFields } from "./edit-user-sensitive-fields";
import type { UserListItem } from "@/entities/user";
import { copy } from "@/shared/copy";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/shared/ui/form";
import { Input } from "@/shared/ui/input";

const createCopy = copy.adminUsers.create;

type TeamOption = { id: string; name: string };

type EditUserFormFieldsProps = {
  form: UseFormReturn<EditUserFormValues>;
  user: UserListItem;
  allowSensitive: boolean;
  teams: readonly TeamOption[];
};

export function EditUserFormFields({
  form,
  user,
  allowSensitive,
  teams,
}: EditUserFormFieldsProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="flex flex-col gap-4">
        <FormField
          control={form.control}
          name="display_name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{createCopy.displayName}</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        {allowSensitive ? (
          <EditUserSensitiveFields form={form} user={user} />
        ) : null}
      </div>
      <EditUserParticularPermissions key={user.id} teams={teams} user={user} />
    </div>
  );
}
