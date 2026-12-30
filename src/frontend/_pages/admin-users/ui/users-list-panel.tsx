"use client";

import type { UserListItem } from "@/entities/user";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { EmptyState } from "@/shared/ui/empty-state";

const adminCopy = copy.adminUsers;

type UsersListPanelProps = {
  columns: readonly DataTableColumn<UserListItem>[];
  items: readonly UserListItem[];
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
  onRowActivate?: (row: UserListItem) => void;
  selectedRowId?: string | null;
};

export function UsersListPanel({
  columns,
  items,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  onRowActivate,
  selectedRowId,
}: UsersListPanelProps) {
  return (
    <div className="flex min-h-96 flex-col gap-4">
      {items.length === 0 ? (
        <EmptyState
          description={adminCopy.emptyDescription}
          title={adminCopy.empty}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            data={[...items]}
            emptyMessage={adminCopy.empty}
            getRowId={(row) => row.id}
            label={adminCopy.tableLabel}
            onRowActivate={onRowActivate}
            selectedRowId={selectedRowId}
          />
          {hasNextPage ? (
            <div>
              <Button
                disabled={isFetchingNextPage}
                onClick={onLoadMore}
                type="button"
                variant="outline"
              >
                {adminCopy.loadMore}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
