import { X } from "lucide-react";
import { Fragment } from "react";

import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";

import { formatProperty } from "../lib/format-property";

type FeatureCardProps = {
  marioId: string;
  properties: Record<string, unknown>;
  onClose: () => void;
};

const text = copy.map.featureCard;

/**
 * "What is this?" for a feature the table's filter hides, anchored to the
 * click on the map. The POC's card on a plain, slightly see-through
 * surface: the feature's id large, and why the table does not show it. The head stays put and only the column list
 * scrolls, so a long row still says what the card is about.
 */
export function FeatureCard({
  marioId,
  properties,
  onClose,
}: FeatureCardProps) {
  return (
    <div
      role="dialog"
      aria-label={text.title}
      className="bg-popover/75 text-popover-foreground relative flex max-h-[var(--feature-card-max-h,20rem)] max-w-[330px] min-w-[250px] flex-col overflow-hidden rounded-2xl border text-xs shadow-lg"
    >
      <div className="shrink-0 px-4 pt-3 pb-2.5">
        <div className="text-muted-foreground flex items-center justify-between gap-2.5 text-[0.62rem] font-semibold tracking-[0.12em]">
          <span className="truncate">{text.title}</span>
          <Button
            variant="ghost"
            size="icon-xs"
            className="hover:bg-destructive/10 hover:text-destructive -my-1 -me-1"
            aria-label={text.close}
            onClick={onClose}
          >
            <X />
          </Button>
        </div>
        <p className="mt-0.5 text-base font-bold [overflow-wrap:anywhere]">
          {text.featurePrefix} {marioId}
        </p>
        <p className="mt-0.5 text-[0.68rem] text-amber-600 dark:text-amber-400">
          {text.hiddenByFilter}
        </p>
      </div>
      <div className="mario-feature-card-body overflow-y-auto overscroll-contain px-4 pb-3">
        {/* A line between rows, none above the first: a two-column grid has
            no row element, so both cells of a row draw it. */}
        <dl className="[&>*]:border-foreground/10 grid grid-cols-[minmax(62px,38%)_1fr] gap-x-3.5 [&>*]:border-t [&>*]:py-2 [&>*:nth-child(-n+2)]:border-t-0">
          {Object.entries(properties).map(([column, value]) => (
            <Fragment key={column}>
              <dt className="text-muted-foreground [overflow-wrap:anywhere]">
                {column}
              </dt>
              <dd className="font-semibold [overflow-wrap:anywhere]">
                {formatProperty(value)}
              </dd>
            </Fragment>
          ))}
        </dl>
      </div>
    </div>
  );
}
