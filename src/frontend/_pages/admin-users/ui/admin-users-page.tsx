import { Suspense } from "react";

import { AdminUsersContent } from "./admin-users-content";
import { AdminUsersShell } from "./admin-users-shell";
import { Skeleton } from "@/shared/ui/skeleton";

export function AdminUsersPage() {
  return (
    <AdminUsersShell>
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <AdminUsersContent />
      </Suspense>
    </AdminUsersShell>
  );
}
