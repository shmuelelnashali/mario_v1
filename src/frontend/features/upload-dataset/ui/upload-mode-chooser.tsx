"use client";

import { CloudUploadIcon, UploadIcon } from "lucide-react";

import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";

type UploadModeChooserProps = {
  onManualAction: () => void;
  onApiAction: () => void;
};

export function UploadModeChooser({
  onManualAction,
  onApiAction,
}: UploadModeChooserProps) {
  return (
    <div className="flex min-h-full flex-col gap-4 px-4 pb-4">
      <p className="text-muted-foreground text-sm">
        {copy.upload.chooseModeHint}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Button
          type="button"
          variant="outline"
          className="flex h-auto flex-col items-start gap-2 p-4 text-start whitespace-normal"
          onClick={onManualAction}
        >
          <UploadIcon className="size-5 shrink-0" aria-hidden />
          <span className="font-medium">{copy.upload.manualUpload}</span>
          <span className="text-muted-foreground text-sm font-normal">
            {copy.upload.manualUploadHint}
          </span>
        </Button>
        <Button
          type="button"
          variant="outline"
          className="flex h-auto flex-col items-start gap-2 p-4 text-start whitespace-normal"
          onClick={onApiAction}
        >
          <CloudUploadIcon className="size-5 shrink-0" aria-hidden />
          <span className="font-medium">{copy.upload.apiUpload}</span>
          <span className="text-muted-foreground text-sm font-normal">
            {copy.upload.apiUploadHint}
          </span>
        </Button>
      </div>
    </div>
  );
}
