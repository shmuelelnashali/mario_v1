"use client";

import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";

type MapPageErrorProps = {
  retry: () => void;
};

export function MapPageError({ retry }: MapPageErrorProps) {
  return (
    <div
      role="alert"
      className="flex flex-1 flex-col items-center justify-center gap-4 p-6"
    >
      <p className="text-muted-foreground">{copy.map.loadFailed}</p>
      <Button onClick={() => retry()}>{copy.map.retry}</Button>
    </div>
  );
}
