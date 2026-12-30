"use client";

import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/ui/dialog";

const detailsCopy = copy.catalogs.views.details;

type ViewSqlDialogProps = {
  sqlText: string;
};

export function ViewSqlDialog({ sqlText }: ViewSqlDialogProps) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline">
          {detailsCopy.sql}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{detailsCopy.sql}</DialogTitle>
          <DialogDescription>{detailsCopy.sqlDescription}</DialogDescription>
        </DialogHeader>
        <pre
          className="bg-muted focus-visible:ring-ring max-h-96 overflow-auto rounded-lg p-3 text-sm break-words whitespace-pre-wrap outline-hidden focus-visible:ring-2"
          dir="ltr"
          tabIndex={0}
        >
          {sqlText}
        </pre>
      </DialogContent>
    </Dialog>
  );
}
