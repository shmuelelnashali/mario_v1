"use client";

import type { UseFormReturn } from "react-hook-form";

import type { EditUserFormValues } from "../model/edit-user-schema";
import { EditUserGlobalToggles } from "./edit-user-global-toggles";
import type { UserListItem } from "@/entities/user";
import { copy } from "@/shared/copy";
import { Checkbox } from "@/shared/ui/checkbox";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/shared/ui/form";
import { Input } from "@/shared/ui/input";

const createCopy = copy.adminUsers.create;
const editCopy = copy.adminUsers.edit;

type EditUserSensitiveFieldsProps = {
  form: UseFormReturn<EditUserFormValues>;
  user: UserListItem;
};

export function EditUserSensitiveFields({
  form,
  user,
}: EditUserSensitiveFieldsProps) {
  return (
    <>
      <FormField
        control={form.control}
        name="password"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{createCopy.password}</FormLabel>
            <FormControl>
              <Input autoComplete="new-password" type="password" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="disabled"
        render={({ field }) => (
          <FormItem className="flex flex-row items-center gap-2">
            <FormControl>
              <Checkbox
                checked={field.value}
                onCheckedChange={(enabled) => field.onChange(enabled === true)}
              />
            </FormControl>
            <FormLabel className="font-normal">{editCopy.disabled}</FormLabel>
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="is_super_admin"
        render={({ field }) => (
          <FormItem className="flex flex-row items-center gap-2">
            <FormControl>
              <Checkbox
                checked={field.value}
                onCheckedChange={(enabled) => field.onChange(enabled === true)}
              />
            </FormControl>
            <FormLabel className="font-normal">
              {createCopy.isSuperAdmin}
            </FormLabel>
          </FormItem>
        )}
      />
      <EditUserGlobalToggles user={user} />
    </>
  );
}
