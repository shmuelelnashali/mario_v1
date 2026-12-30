import { Skeleton } from "@/shared/ui/skeleton";

/** Body of a route segment's `loading.tsx` for a single-block page. */
export function PageSkeleton() {
  return (
    <div className="w-full px-6 py-6">
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
