import { Suspense } from "react";

import { AdminTeamsContent } from "./admin-teams-content";
import { AdminUsersShell } from "./admin-users-shell";
import { Skeleton } from "@/shared/ui/skeleton";

export function AdminTeamsPage() {
  return (
    <AdminUsersShell>
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <AdminTeamsContent />
      </Suspense>
    </AdminUsersShell>
  );
}
