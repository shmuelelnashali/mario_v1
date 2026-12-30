import { UsersMembershipsCell } from "./users-memberships-cell";
import type { UserListItem } from "@/entities/user";
import { copy } from "@/shared/copy";
import type { DataTableColumn } from "@/shared/ui/data-table";

const adminCopy = copy.adminUsers;

function formatCreatedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat("he-IL", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

const membershipsColumn: DataTableColumn<UserListItem> = {
  id: "memberships",
  header: adminCopy.columns.memberships,
  value: (row) =>
    row.memberships
      .map(
        (membership) =>
          `${membership.team_name}:${membership.permissions.join(",")}`,
      )
      .join(" "),
  cell: (row) => <UsersMembershipsCell row={row} showGlobals={false} />,
  size: 320,
  sortable: false,
};

const membershipsColumnWithGlobals: DataTableColumn<UserListItem> = {
  ...membershipsColumn,
  cell: (row) => <UsersMembershipsCell row={row} showGlobals />,
};

const baseColumnsBeforeStatus: DataTableColumn<UserListItem>[] = [
  {
    id: "display_name",
    header: adminCopy.columns.displayName,
    value: (row) => row.display_name,
    size: 160,
  },
  {
    id: "email",
    header: adminCopy.columns.email,
    value: (row) => row.email,
    size: 200,
  },
];

const statusAndCreatedColumns: DataTableColumn<UserListItem>[] = [
  {
    id: "status",
    header: adminCopy.columns.status,
    value: (row) =>
      row.disabled_at ? adminCopy.status.disabled : adminCopy.status.active,
    size: 100,
  },
  {
    id: "created_at",
    header: adminCopy.columns.createdAt,
    value: (row) => row.created_at,
    cell: (row) => formatCreatedAt(row.created_at),
    size: 140,
  },
];

const superAdminColumn: DataTableColumn<UserListItem> = {
  id: "is_super_admin",
  header: adminCopy.columns.superAdmin,
  value: (row) => (row.is_super_admin ? adminCopy.yes : adminCopy.no),
  size: 110,
};

const managerColumns: DataTableColumn<UserListItem>[] = [
  ...baseColumnsBeforeStatus,
  membershipsColumn,
  ...statusAndCreatedColumns,
];

const superAdminColumns: DataTableColumn<UserListItem>[] = [
  ...baseColumnsBeforeStatus,
  membershipsColumnWithGlobals,
  ...statusAndCreatedColumns.slice(0, 1),
  superAdminColumn,
  ...statusAndCreatedColumns.slice(1),
];

export function usersTableColumns(
  isSuperAdmin: boolean,
): readonly DataTableColumn<UserListItem>[] {
  return isSuperAdmin ? superAdminColumns : managerColumns;
}
