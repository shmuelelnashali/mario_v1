"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import {
  resolveFieldLibraryAuthz,
  type FieldLibraryAuthz,
} from "../lib/field-library-authz";
import { EditFieldDialog } from "./edit-field-dialog";
import { RejectFieldDialog } from "./reject-field-dialog";
import { RetireFieldButton } from "./retire-field-button";
import { useCatalogs } from "@/entities/catalog";
import { useMe } from "@/entities/session";
import {
  fieldsErrorMessage,
  invalidateFieldsOnStale,
  useApproveFieldDefinition,
  type FieldDefinition,
} from "@/entities/standard";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";

type FieldLibraryActionsProps = {
  field: FieldDefinition;
};

type FieldLibraryActionButtonsProps = {
  field: FieldDefinition;
  authz: FieldLibraryAuthz;
  isApprovePending: boolean;
  onApprove: () => void;
  onEdit: () => void;
  onResubmit: () => void;
  onReject: () => void;
};

function FieldLibraryActionButtons({
  field,
  authz,
  isApprovePending,
  onApprove,
  onEdit,
  onResubmit,
  onReject,
}: FieldLibraryActionButtonsProps) {
  return (
    <div className="flex flex-wrap gap-2">
      {authz.shouldShowEdit ? (
        <Button onClick={onEdit} type="button" variant="outline">
          {copy.common.edit}
        </Button>
      ) : null}
      {authz.shouldShowResubmit ? (
        <Button onClick={onResubmit} type="button">
          {copy.standard.library.resubmit.action}
        </Button>
      ) : null}
      {authz.shouldShowApproveReject ? (
        <>
          <Button disabled={isApprovePending} onClick={onApprove} type="button">
            {copy.standard.library.approve}
          </Button>
          <Button onClick={onReject} type="button" variant="outline">
            {copy.standard.library.reject.action}
          </Button>
        </>
      ) : null}
      {authz.shouldShowRetire ? <RetireFieldButton field={field} /> : null}
    </div>
  );
}

export function FieldLibraryActions({ field }: FieldLibraryActionsProps) {
  const { data: me } = useMe();
  // Archived catalogs too: the server still lets their proposers edit/resubmit pending fields.
  const { data: catalogs = [], isPending: isCatalogsPending } = useCatalogs({
    includeArchived: true,
  });
  const queryClient = useQueryClient();
  const approveMutation = useApproveFieldDefinition(field.id);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isResubmitOpen, setIsResubmitOpen] = useState(false);
  const [isRejectOpen, setIsRejectOpen] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);

  const authz = resolveFieldLibraryAuthz({
    field,
    me,
    catalogs,
    isCatalogsPending,
  });
  const hasAnyAction =
    authz.shouldShowEdit ||
    authz.shouldShowApproveReject ||
    authz.shouldShowResubmit ||
    authz.shouldShowRetire;

  if (!hasAnyAction) {
    return null;
  }

  async function onApprove() {
    setApproveError(null);
    try {
      await approveMutation.mutateAsync({ rowVersion: field.row_version });
    } catch (error) {
      setApproveError(fieldsErrorMessage(error));
      invalidateFieldsOnStale(queryClient, error);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <FieldLibraryActionButtons
        authz={authz}
        field={field}
        isApprovePending={approveMutation.isPending}
        onApprove={() => void onApprove()}
        onEdit={() => setIsEditOpen(true)}
        onReject={() => setIsRejectOpen(true)}
        onResubmit={() => setIsResubmitOpen(true)}
      />
      {approveError ? (
        <p className="text-destructive text-sm" role="alert">
          {approveError}
        </p>
      ) : null}
      {authz.shouldShowEdit ? (
        <EditFieldDialog
          field={field}
          onOpenChange={setIsEditOpen}
          open={isEditOpen}
        />
      ) : null}
      {authz.shouldShowResubmit ? (
        <EditFieldDialog
          field={field}
          onOpenChange={setIsResubmitOpen}
          open={isResubmitOpen}
          resubmit
        />
      ) : null}
      {authz.shouldShowApproveReject ? (
        <RejectFieldDialog
          field={field}
          onOpenChange={setIsRejectOpen}
          open={isRejectOpen}
        />
      ) : null}
    </div>
  );
}
