"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";

import { PARTICULAR_ACTIONS } from "../model/create-user-schema";
import {
  teamsErrorMessage,
  usePutTeamMember,
  useSetTeamMemberPermission,
  type ParticularAction,
} from "@/entities/team";
import { allUsersQueryKey, type UserListItem } from "@/entities/user";
import { copy } from "@/shared/copy";
import { Checkbox } from "@/shared/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";

const createCopy = copy.adminUsers.create;
const adminCopy = copy.adminUsers;
const TEAM_NONE = "__none__";

type TeamOption = { id: string; name: string };

type EditUserParticularPermissionsProps = {
  user: UserListItem;
  teams: readonly TeamOption[];
};

export function EditUserParticularPermissions({
  user,
  teams,
}: EditUserParticularPermissionsProps) {
  const queryClient = useQueryClient();
  const teamLabelId = useId();
  const [teamId, setTeamId] = useState(
    () => user.memberships[0]?.team_id ?? "",
  );
  const [teamError, setTeamError] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const putMember = usePutTeamMember(teamId);
  const permissionMutation = useSetTeamMemberPermission(teamId);
  const membership = user.memberships.find((item) => item.team_id === teamId);
  const enabled = new Set(membership?.permissions ?? []);
  const isPending = putMember.isPending || permissionMutation.isPending;

  async function invalidateUsers() {
    await queryClient.invalidateQueries({ queryKey: allUsersQueryKey });
  }

  async function togglePermission(
    action: ParticularAction,
    nextEnabled: boolean,
  ) {
    if (!teamId) {
      setTeamError(createCopy.teamRequired);
      return;
    }
    setTeamError(null);
    setErrorMessage(null);
    try {
      if (!membership) {
        await putMember.mutateAsync({ userId: user.id });
      }
      await permissionMutation.mutateAsync({
        userId: user.id,
        action,
        enabled: nextEnabled,
      });
      await invalidateUsers();
    } catch (error: unknown) {
      setErrorMessage(teamsErrorMessage(error));
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1 text-sm">
        <span id={teamLabelId}>{createCopy.team}</span>
        <Select
          onValueChange={(value) => {
            setTeamId(value === TEAM_NONE ? "" : value);
            setTeamError(null);
          }}
          value={teamId || TEAM_NONE}
        >
          <SelectTrigger
            aria-invalid={teamError ? true : undefined}
            aria-labelledby={teamLabelId}
            className="w-full"
          >
            <SelectValue placeholder={createCopy.teamPlaceholder} />
          </SelectTrigger>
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
        {teamError ? (
          <span className="text-destructive text-sm" role="alert">
            {teamError}
          </span>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-medium">{createCopy.particularActions}</p>
        {PARTICULAR_ACTIONS.map((action) => (
          <label key={action} className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={enabled.has(action)}
              disabled={isPending}
              onCheckedChange={(checked) => {
                void togglePermission(action, checked === true);
              }}
            />
            <span>{adminCopy.particularActions[action]}</span>
          </label>
        ))}
      </div>
      {errorMessage ? (
        <p className="text-destructive text-sm" role="alert">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
