"use client";

import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";

type ApprovalsPageErrorProps = {
  retry: () => void;
};

export function ApprovalsPageError({ retry }: ApprovalsPageErrorProps) {
  return (
    <div
      role="alert"
      className="flex flex-1 flex-col items-center justify-center gap-4 p-6"
    >
      <p className="text-muted-foreground">{copy.approvals.loadFailed}</p>
      <Button onClick={() => retry()}>{copy.approvals.retry}</Button>
    </div>
  );
}
