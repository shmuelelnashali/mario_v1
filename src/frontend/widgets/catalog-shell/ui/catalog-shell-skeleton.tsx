import { Skeleton } from "@/shared/ui/skeleton";

export function CatalogShellSkeleton() {
  return (
    <div className="flex w-full flex-col">
      <div className="flex h-10 items-center border-b px-6">
        <Skeleton className="h-6 w-full max-w-md" />
      </div>
      <div className="w-full px-6 py-6">
        <Skeleton className="h-40 w-full" />
      </div>
    </div>
  );
}
