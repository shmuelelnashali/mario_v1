import type { ReactNode } from "react";

type FieldDetailRowProps = {
  label: string;
  children: ReactNode;
};

/** One label / value pair of a field card; lives inside the card's `<dl>`. */
export function FieldDetailRow({ label, children }: FieldDetailRowProps) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="col-span-2 min-w-0 break-words">{children}</dd>
    </>
  );
}
