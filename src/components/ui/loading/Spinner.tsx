import { cn } from "@/lib/utils";

type Size = "xs" | "sm" | "md" | "lg";

const SIZE: Record<Size, string> = {
  xs: "h-3 w-3 border-[1.5px]",
  sm: "h-4 w-4 border-2",
  md: "h-6 w-6 border-2",
  lg: "h-8 w-8 border-[3px]",
};

/**
 * Small activity indicator for micro-actions (button clicks, single-section
 * refresh). NOT for full-page loads — use SectionSkeleton / RouteLoader
 * for those, and ProgressBar for anything with a measurable duration.
 *
 * Uses conic-gradient stroke in brand colors (violet → cyan).
 */
export function Spinner({
  size = "sm",
  className,
  label = "Loading",
}: {
  size?: Size;
  className?: string;
  label?: string;
}) {
  return (
    <span
      role="status"
      aria-live="polite"
      aria-label={label}
      className={cn(
        "inline-block animate-spin rounded-full border-transparent",
        "border-t-[var(--violet)] border-r-[var(--cyan)]",
        SIZE[size],
        className,
      )}
    >
      <span className="sr-only">{label}…</span>
    </span>
  );
}
