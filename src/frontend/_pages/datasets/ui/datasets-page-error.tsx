"use client";

import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";

type DatasetsPageErrorProps = {
  retry: () => void;
};

export function DatasetsPageError({ retry }: DatasetsPageErrorProps) {
  return (
    <div
      role="alert"
      className="flex flex-1 flex-col items-center justify-center gap-4 p-6"
    >
      <p className="text-muted-foreground">{copy.datasets.loadFailed}</p>
      <Button onClick={() => retry()}>{copy.datasets.retry}</Button>
    </div>
  );
}
