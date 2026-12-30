"use client";

import { useState } from "react";

import {
  useSetUserGlobalPermission,
  usersErrorMessage,
  type GlobalAction,
  type UserListItem,
} from "@/entities/user";
import { copy } from "@/shared/copy";
import { Checkbox } from "@/shared/ui/checkbox";

const adminCopy = copy.adminUsers;
const editCopy = adminCopy.edit;
const GLOBAL_ACTIONS = Object.keys(adminCopy.globalActions) as GlobalAction[];

type EditUserGlobalTogglesProps = {
  user: UserListItem;
};

export function EditUserGlobalToggles({ user }: EditUserGlobalTogglesProps) {
  const globalMutation = useSetUserGlobalPermission();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const enabledGlobals = new Set(user.global_permissions);

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">{editCopy.globalActions}</p>
      {GLOBAL_ACTIONS.map((action) => {
        const isOn = enabledGlobals.has(action);
        return (
          <label key={action} className="flex items-center gap-2 text-sm">
            <Checkbox
              aria-label={`${editCopy.globalToggle}: ${adminCopy.globalActions[action]}`}
              checked={isOn}
              disabled={globalMutation.isPending}
              onCheckedChange={(enabled) => {
                setErrorMessage(null);
                void globalMutation
                  .mutateAsync({
                    userId: user.id,
                    action,
                    enabled: enabled === true,
                  })
                  .catch((error: unknown) => {
                    setErrorMessage(usersErrorMessage(error));
                  });
              }}
            />
            <span>{adminCopy.globalActions[action]}</span>
          </label>
        );
      })}
      {errorMessage ? (
        <p className="text-destructive text-sm" role="alert">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
