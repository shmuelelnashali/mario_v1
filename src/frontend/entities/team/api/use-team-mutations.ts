"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
  teamCatalogsQueryKey,
  teamMembersQueryKey,
  teamsListQueryKey,
} from "./team-keys";
import {
  createTeam,
  deleteTeam,
  deleteTeamCatalog,
  deleteTeamMemberPermission,
  patchTeam,
  putTeamCatalog,
  putTeamMember,
  putTeamMemberPermission,
  type CreateTeamBody,
  type ParticularAction,
  type PatchTeamBody,
} from "./teams-api";
import type { PutTeamMemberBody } from "@/shared/api/generated";

export function usePutTeamMember(teamId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { userId: string; body?: PutTeamMemberBody }) =>
      putTeamMember({ teamId, userId: input.userId, body: input.body }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: teamMembersQueryKey(teamId),
      });
    },
  });
}

export function useSetTeamMemberPermission(teamId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      userId: string;
      action: ParticularAction;
      enabled: boolean;
    }) =>
      input.enabled
        ? putTeamMemberPermission({
            teamId,
            userId: input.userId,
            action: input.action,
          })
        : deleteTeamMemberPermission({
            teamId,
            userId: input.userId,
            action: input.action,
          }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: teamMembersQueryKey(teamId),
      });
    },
  });
}

export function useCreateTeam() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateTeamBody) => createTeam(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: teamsListQueryKey() });
    },
  });
}

export function usePatchTeam() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { teamId: string; body: PatchTeamBody }) =>
      patchTeam(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: teamsListQueryKey() });
    },
  });
}

export function useDeleteTeam() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (teamId: string) => deleteTeam(teamId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: teamsListQueryKey() });
    },
  });
}

export function usePutTeamCatalog(teamId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (catalogId: string) => putTeamCatalog({ teamId, catalogId }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: teamCatalogsQueryKey(teamId),
      });
    },
  });
}

export function useDeleteTeamCatalog(teamId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (catalogId: string) => deleteTeamCatalog({ teamId, catalogId }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: teamCatalogsQueryKey(teamId),
      });
    },
  });
}
