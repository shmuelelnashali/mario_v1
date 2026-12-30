import { Suspense } from "react";

import { AdminRulesContent } from "./admin-rules-content";
import { Skeleton } from "@/shared/ui/skeleton";

export function AdminRulesPage() {
  return (
    <div className="w-full px-6 py-6">
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <AdminRulesContent />
      </Suspense>
    </div>
  );
}
