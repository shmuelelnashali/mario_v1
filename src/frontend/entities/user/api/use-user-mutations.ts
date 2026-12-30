"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { allUsersQueryKey } from "./user-keys";
import {
  createUser,
  deleteUserGlobalPermission,
  patchUser,
  putUserGlobalPermission,
  type GlobalAction,
} from "./users-api";
import type { CreateUserBody, PatchUserBody } from "@/shared/api/generated";

export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateUserBody) => createUser(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: allUsersQueryKey });
    },
  });
}

export function usePatchUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { userId: string; body: PatchUserBody }) =>
      patchUser(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: allUsersQueryKey });
    },
  });
}

export function useSetUserGlobalPermission() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      userId: string;
      action: GlobalAction;
      enabled: boolean;
    }) =>
      input.enabled
        ? putUserGlobalPermission({
            userId: input.userId,
            action: input.action,
          })
        : deleteUserGlobalPermission({
            userId: input.userId,
            action: input.action,
          }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: allUsersQueryKey });
    },
  });
}
