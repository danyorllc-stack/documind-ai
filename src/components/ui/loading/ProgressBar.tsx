import { cn } from "@/lib/utils";

/**
 * Determinate or indeterminate progress bar. Use when duration is
 * measurable (uploads, downloads, ingest, crawls). If you don't know how
 * much work is left, use a Spinner instead — a "moving but never
 * finishing" progress bar makes users think the app is broken.
 */
export function ProgressBar({
  value,
  className,
  label,
  showValue = false,
}: {
  /** 0..100 — omit for indeterminate. */
  value?: number;
  className?: string;
  label?: string;
  showValue?: boolean;
}) {
  const indeterminate = value == null;
  const clamped = indeterminate ? 0 : Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-label={label ?? "Progress"}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : Math.round(clamped)}
      className={cn("w-full", className)}
    >
      <div className="relative h-2 w-full overflow-hidden rounded-full bg-[color:var(--muted)]/60">
        {indeterminate ? (
          <div
            className="absolute inset-y-0 left-0 w-1/3 rounded-full bg-gradient-to-r from-[var(--violet)] to-[var(--cyan)]"
            style={{ animation: "progress-indet 1.4s cubic-bezier(0.4,0,0.2,1) infinite" }}
          />
        ) : (
          <div
            className="h-full rounded-full bg-gradient-to-r from-[var(--violet)] to-[var(--cyan)] transition-[width] duration-300 ease-out"
            style={{ width: `${clamped}%` }}
          />
        )}
      </div>
      {(label || showValue) && (
        <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
          {label && <span>{label}</span>}
          {showValue && !indeterminate && <span>{Math.round(clamped)}%</span>}
        </div>
      )}
    </div>
  );
}
