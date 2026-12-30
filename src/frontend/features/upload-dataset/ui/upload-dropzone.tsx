"use client";

import { useRef, useState, type RefObject } from "react";
import { cn } from "cn";
import { CircleAlert, UploadIcon } from "lucide-react";

import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip";

import { UPLOAD_FILE_ACCEPT } from "../lib/allowed-upload-extension";

function filesFromList(list: FileList | null | undefined): File[] {
  return list ? Array.from(list) : [];
}

function FormatHint({ hint }: { hint: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={copy.upload.shpHintLabel}
          className="text-muted-foreground hover:text-foreground ms-0.5 inline-flex rounded-sm"
        >
          <CircleAlert className="size-3.5" aria-hidden />
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-64 text-center">{hint}</TooltipContent>
    </Tooltip>
  );
}

function UploadFormatNames() {
  return (
    <span
      dir="ltr"
      className="flex flex-wrap items-center justify-center gap-1.5"
    >
      {copy.upload.formats.map((format) => (
        <span
          key={format.label}
          className="border-border/80 bg-background/60 text-muted-foreground inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium"
        >
          <span>{format.label}</span>
          {"hint" in format && format.hint ? (
            <FormatHint hint={format.hint} />
          ) : null}
        </span>
      ))}
    </span>
  );
}

function UploadIdleBody({
  fileInputRef,
}: {
  fileInputRef: RefObject<HTMLInputElement | null>;
}) {
  return (
    <div className="flex w-full flex-col items-center gap-4 text-center">
      <span className="bg-primary/10 text-primary ring-primary/20 flex size-14 items-center justify-center rounded-2xl ring-1">
        <UploadIcon className="size-6" aria-hidden />
      </span>
      <span className="text-base font-semibold sm:text-lg">
        {copy.upload.dropHint}
      </span>
      <UploadFormatNames />
      <Button
        type="button"
        variant="outline"
        className="border-primary/50 hover:bg-primary hover:text-primary-foreground h-11 rounded-lg px-6"
        onClick={() => {
          fileInputRef.current?.click();
        }}
      >
        {copy.upload.chooseFile}
      </Button>
    </div>
  );
}

type UploadDropzoneProps = {
  isBusy: boolean;
  onFilesChosenAction: (files: File[]) => void;
};

export function UploadDropzone({
  isBusy,
  onFilesChosenAction,
}: UploadDropzoneProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const dragDepth = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function clearDrag() {
    dragDepth.current = 0;
    setIsDragOver(false);
  }

  function emitFiles(files: File[]) {
    if (files.length > 0) {
      onFilesChosenAction(files);
    }
  }

  return (
    <div
      data-testid="upload-dropzone"
      className={cn(
        "group border-border/80 bg-muted/10 flex min-h-64 w-full cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed p-6 transition-colors outline-none sm:p-8",
        "hover:border-primary/50 hover:bg-primary/[0.025] focus-within:border-ring focus-within:ring-ring/30 focus-within:ring-3",
        isDragOver && "border-primary bg-primary/10 ring-primary/10 ring-4",
      )}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("button, input")) {
          return;
        }
        fileInputRef.current?.click();
      }}
      onDragEnter={(event) => {
        event.preventDefault();
        dragDepth.current += 1;
        setIsDragOver(true);
      }}
      onDragOver={(event) => {
        event.preventDefault();
      }}
      onDragLeave={() => {
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) {
          setIsDragOver(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        clearDrag();
        emitFiles(filesFromList(event.dataTransfer.files));
      }}
    >
      <UploadIdleBody fileInputRef={fileInputRef} />
      <input
        ref={fileInputRef}
        type="file"
        accept={UPLOAD_FILE_ACCEPT}
        multiple
        className="sr-only"
        tabIndex={-1}
        disabled={isBusy}
        aria-label={copy.upload.chooseFile}
        onChange={(event) => {
          const files = filesFromList(event.currentTarget.files);
          event.currentTarget.value = "";
          emitFiles(files);
        }}
      />
    </div>
  );
}
