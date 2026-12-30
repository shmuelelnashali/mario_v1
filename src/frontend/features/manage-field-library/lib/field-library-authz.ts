import type { Catalog } from "@/entities/catalog";
import {
  canApproveFieldStandards,
  canEditCatalogSchema,
  type MeResponse,
} from "@/entities/session";
import type { FieldDefinition } from "@/entities/standard";

export type FieldLibraryAuthz = {
  canEditAsProposer: boolean;
  canApprove: boolean;
  shouldShowEdit: boolean;
  shouldShowApproveReject: boolean;
  shouldShowResubmit: boolean;
  shouldShowRetire: boolean;
};

type ResolveFieldLibraryAuthzInput = {
  field: FieldDefinition;
  me: MeResponse | undefined;
  catalogs: readonly Catalog[];
  isCatalogsPending?: boolean;
};

function canPossiblyEditCatalogSchema(me: MeResponse | undefined): boolean {
  if (!me) {
    return false;
  }
  if (me.is_super_admin) {
    return true;
  }
  return me.memberships.some((membership) =>
    membership.permissions.includes("edit_catalog_schema"),
  );
}

export function resolveFieldLibraryAuthz(
  input: ResolveFieldLibraryAuthzInput,
): FieldLibraryAuthz {
  const { field, me, catalogs, isCatalogsPending = false } = input;
  if (field.is_system) {
    return {
      canEditAsProposer: false,
      canApprove: false,
      shouldShowEdit: false,
      shouldShowApproveReject: false,
      shouldShowResubmit: false,
      shouldShowRetire: false,
    };
  }

  const catalog = field.proposed_for_catalog_id
    ? catalogs.find((item) => item.id === field.proposed_for_catalog_id)
    : undefined;
  const canEditAsProposer = isCatalogsPending
    ? canPossiblyEditCatalogSchema(me)
    : canEditCatalogSchema(me, catalog?.teams);
  const canApprove = canApproveFieldStandards(me);

  return {
    canEditAsProposer,
    canApprove,
    shouldShowEdit: field.status === "proposed" && canEditAsProposer,
    shouldShowApproveReject: field.status === "proposed" && canApprove,
    shouldShowResubmit: field.status === "rejected" && canEditAsProposer,
    shouldShowRetire: field.status === "approved" && canApprove,
  };
}
