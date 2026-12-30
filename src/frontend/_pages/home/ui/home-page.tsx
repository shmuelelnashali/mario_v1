import { SystemStatusBadge } from "@/features/system-status";
import { copy } from "@/shared/copy";

export function HomePage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-6 py-10">
      <h1 className="text-foreground text-3xl font-semibold tracking-tight">
        {copy.home.title}
      </h1>
      <p className="text-muted-foreground text-lg">{copy.home.subtitle}</p>
      <SystemStatusBadge />
    </div>
  );
}
