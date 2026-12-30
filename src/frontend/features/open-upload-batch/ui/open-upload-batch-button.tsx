"use client";

import { FolderOpenIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import {
  fetchUploadBatch,
  type IngestionUploadBatchListItem,
} from "@/entities/upload-batch";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";

type OpenUploadBatchButtonProps = {
  batch: IngestionUploadBatchListItem;
};

export function OpenUploadBatchButton({ batch }: OpenUploadBatchButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [files, setFiles] = useState<
    Array<{
      upload_id: string;
      original_file_name: string;
      dataset_id: string | null;
    }>
  >([]);
  const [hasFailed, setHasFailed] = useState(false);
  const onlyDatasetId =
    batch.dataset_ids.length === 1 ? batch.dataset_ids[0] : undefined;

  async function onOpenMany() {
    setHasFailed(false);
    try {
      const detail = await fetchUploadBatch(batch.batch_id);
      setFiles(detail.files);
      setIsOpen(true);
    } catch {
      setHasFailed(true);
    }
  }

  if (onlyDatasetId) {
    return (
      <Button asChild variant="outline" size="sm">
        <Link href={`/datasets/${onlyDatasetId}`}>
          <FolderOpenIcon aria-hidden />
          {copy.datasets.open}
        </Link>
      </Button>
    );
  }

  if (batch.dataset_ids.length === 0) {
    return (
      <Button type="button" variant="outline" size="sm" disabled>
        <FolderOpenIcon aria-hidden />
        {copy.datasets.open}
      </Button>
    );
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          void onOpenMany();
        }}
      >
        <FolderOpenIcon aria-hidden />
        {copy.datasets.open}
      </Button>
      {hasFailed ? (
        <span role="alert" className="text-destructive text-xs">
          {copy.datasets.loadFailed}
        </span>
      ) : null}
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{copy.datasets.chooseFile}</DialogTitle>
          </DialogHeader>
          <ul className="flex flex-col gap-2">
            {files.map((file) => (
              <li key={file.upload_id}>
                {file.dataset_id ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/datasets/${file.dataset_id}`}>
                      {file.original_file_name}
                    </Link>
                  </Button>
                ) : (
                  <span className="text-muted-foreground text-sm">
                    {file.original_file_name}: {copy.datasets.noDataset}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
