"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { fieldDefinitionsQueryKey } from "./field-keys";
import {
  approveFieldDefinition,
  createFieldDefinition,
  rejectFieldDefinition,
  resubmitFieldDefinition,
  retireFieldDefinition,
  updateFieldDefinition,
} from "./fields-api";
import type {
  CreateFieldDefinitionBody,
  PatchFieldDefinitionBody,
  RejectFieldDefinitionBody,
} from "@/shared/api/generated";

function useInvalidateFieldDefinitions() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: fieldDefinitionsQueryKey });
  };
}

export function useCreateFieldDefinition() {
  const invalidate = useInvalidateFieldDefinitions();
  return useMutation({
    mutationFn: (body: CreateFieldDefinitionBody) =>
      createFieldDefinition(body),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateFieldDefinition(fieldId: string) {
  const invalidate = useInvalidateFieldDefinitions();
  return useMutation({
    mutationFn: (input: {
      body: PatchFieldDefinitionBody;
      rowVersion: number;
    }) =>
      updateFieldDefinition({
        fieldId,
        body: input.body,
        rowVersion: input.rowVersion,
      }),
    onSuccess: () => invalidate(),
  });
}

export function useResubmitFieldDefinition(fieldId: string) {
  const invalidate = useInvalidateFieldDefinitions();
  return useMutation({
    mutationFn: (input: { rowVersion: number }) =>
      resubmitFieldDefinition({ fieldId, rowVersion: input.rowVersion }),
    onSuccess: () => invalidate(),
  });
}

export function useApproveFieldDefinition(fieldId: string) {
  const invalidate = useInvalidateFieldDefinitions();
  return useMutation({
    mutationFn: (input: { rowVersion: number }) =>
      approveFieldDefinition({ fieldId, rowVersion: input.rowVersion }),
    onSuccess: () => invalidate(),
  });
}

export function useRejectFieldDefinition(fieldId: string) {
  const invalidate = useInvalidateFieldDefinitions();
  return useMutation({
    mutationFn: (input: {
      body: RejectFieldDefinitionBody;
      rowVersion: number;
    }) =>
      rejectFieldDefinition({
        fieldId,
        body: input.body,
        rowVersion: input.rowVersion,
      }),
    onSuccess: () => invalidate(),
  });
}

export function useRetireFieldDefinition(fieldId: string) {
  const invalidate = useInvalidateFieldDefinitions();
  return useMutation({
    mutationFn: (input: { rowVersion: number }) =>
      retireFieldDefinition({ fieldId, rowVersion: input.rowVersion }),
    onSuccess: () => invalidate(),
  });
}
