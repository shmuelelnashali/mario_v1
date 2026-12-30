import { XIcon } from "lucide-react";
import type { ReactNode } from "react";

import { FieldDetailRow } from "./field-detail-row";
import type { FieldDefinition } from "../api/fields-api";
import { FieldStatusBadge } from "./field-status-badge";
import { copy } from "@/shared/copy";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";

type FieldDetailsPanelProps = {
  field: FieldDefinition;
  onClose: () => void;
  /** Extra content below the meta rows (e.g. library actions). */
  children?: ReactNode;
};

const DATE_FORMAT = new Intl.DateTimeFormat("he-IL", {
  dateStyle: "medium",
  timeStyle: "short",
});

/** The field's card, shown beside the table: everything the table leaves out. */
export function FieldDetailsPanel({
  field,
  onClose,
  children,
}: FieldDetailsPanelProps) {
  return (
    <section aria-label={field.label_he}>
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <CardTitle className="text-base">{field.label_he}</CardTitle>
            <code
              className="text-muted-foreground w-fit font-mono text-xs"
              dir="ltr"
            >
              {field.key}
            </code>
            {field.is_system ? (
              <Badge className="w-fit" variant="outline">
                {copy.standard.library.systemBadge}
              </Badge>
            ) : null}
          </div>
          <Button onClick={onClose} size="icon-sm" variant="ghost">
            <XIcon aria-hidden />
            <span className="sr-only">{copy.standard.library.close}</span>
          </Button>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <dl className="grid grid-cols-3 items-baseline gap-x-4 gap-y-3 text-sm">
            {field.status !== "approved" ? (
              <FieldDetailRow label={copy.standard.library.status}>
                <FieldStatusBadge status={field.status} />
              </FieldDetailRow>
            ) : null}
            {field.rejection_reason ? (
              <FieldDetailRow label={copy.standard.library.rejectionReason}>
                <span className="text-destructive">
                  {field.rejection_reason}
                </span>
              </FieldDetailRow>
            ) : null}
            <FieldDetailRow label={copy.standard.library.description}>
              {field.description ?? "—"}
            </FieldDetailRow>
            <FieldDetailRow label={copy.standard.library.notes}>
              {field.notes ?? "—"}
            </FieldDetailRow>
            <FieldDetailRow label={copy.standard.library.proposedBy}>
              <code className="font-mono text-xs" dir="ltr">
                {field.proposed_by}
              </code>
            </FieldDetailRow>
            {field.proposed_for_catalog_id ? (
              <FieldDetailRow label={copy.standard.library.proposedForCatalog}>
                <code className="font-mono text-xs" dir="ltr">
                  {field.proposed_for_catalog_id}
                </code>
              </FieldDetailRow>
            ) : null}
            {field.decided_by ? (
              <FieldDetailRow label={copy.standard.library.decidedBy}>
                <code className="font-mono text-xs" dir="ltr">
                  {field.decided_by}
                </code>
              </FieldDetailRow>
            ) : null}
            {field.decided_at ? (
              <FieldDetailRow label={copy.standard.library.decidedAt}>
                <time dateTime={field.decided_at}>
                  {DATE_FORMAT.format(new Date(field.decided_at))}
                </time>
              </FieldDetailRow>
            ) : null}
          </dl>
          {children}
        </CardContent>
      </Card>
    </section>
  );
}
