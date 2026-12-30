import { copy } from "@/shared/copy";

type ApprovalProgressCircleProps = {
  approvedCount: number;
  inProgressCount: number;
};

export function ApprovalProgressCircle({
  approvedCount,
  inProgressCount,
}: ApprovalProgressCircleProps) {
  const total = approvedCount + inProgressCount;
  const ratio = total === 0 ? 0 : approvedCount / total;
  const radius = 10;
  const circumference = 2 * Math.PI * radius;
  const dash = circumference * ratio;

  return (
    <span
      className="inline-flex items-center gap-2"
      title={`${copy.datasets.approvedCount}: ${approvedCount}, ${copy.datasets.inProgressCount}: ${inProgressCount}`}
    >
      <svg
        aria-label={copy.datasets.approvalProgress}
        className="size-6 -rotate-90"
        role="img"
        viewBox="0 0 24 24"
      >
        <circle
          className="text-muted-foreground stroke-current"
          cx="12"
          cy="12"
          fill="none"
          r={radius}
          strokeWidth="3"
        />
        <circle
          className="text-primary stroke-current"
          cx="12"
          cy="12"
          fill="none"
          r={radius}
          strokeDasharray={`${dash} ${circumference - dash}`}
          strokeWidth="3"
        />
      </svg>
      <span className="text-muted-foreground text-xs">
        {approvedCount}/{total}
      </span>
    </span>
  );
}
