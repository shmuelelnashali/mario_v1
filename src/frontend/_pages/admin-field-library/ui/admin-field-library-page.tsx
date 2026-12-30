import { Suspense } from "react";

import { AdminFieldLibraryContent } from "./admin-field-library-content";
import { Skeleton } from "@/shared/ui/skeleton";

export function AdminFieldLibraryPage() {
  return (
    // 3rem is the app header.
    <div className="flex w-full flex-col px-6 py-6 xl:h-[calc(100svh-3rem)]">
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <AdminFieldLibraryContent />
      </Suspense>
    </div>
  );
}
