import { cn } from "@/lib/utils";

/**
 * Composable placeholder blocks. Use during first-load of a page or a
 * major section so the user sees the layout immediately instead of a
 * blank screen or a lone spinner.
 */

function Bar({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "rounded-md bg-gradient-to-r from-[color:var(--muted)] via-[color:var(--muted)]/60 to-[color:var(--muted)]",
        "bg-[length:200%_100%] animate-[shimmer_1.8s_ease-in-out_infinite]",
        className,
      )}
    />
  );
}

export function SkeletonBlock({ className }: { className?: string }) {
  return <Bar className={className} />;
}

export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn("space-y-2", className)} role="status" aria-label="Loading content">
      {Array.from({ length: lines }).map((_, i) => (
        <Bar
          key={i}
          className={cn("h-3", i === lines - 1 ? "w-2/3" : "w-full")}
        />
      ))}
      <span className="sr-only">Loading…</span>
    </div>
  );
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div
      className={cn("glass rounded-2xl p-5 space-y-4", className)}
      role="status"
      aria-label="Loading card"
    >
      <Bar className="h-4 w-1/3" />
      <SkeletonText lines={3} />
      <div className="flex gap-2 pt-2">
        <Bar className="h-8 w-24" />
        <Bar className="h-8 w-20" />
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}

export function SkeletonList({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("space-y-2", className)} role="status" aria-label="Loading list">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="glass flex items-center gap-3 rounded-xl p-3">
          <Bar className="h-9 w-9 rounded-full" />
          <div className="flex-1 space-y-1.5">
            <Bar className="h-3 w-1/3" />
            <Bar className="h-2.5 w-2/3" />
          </div>
          <Bar className="h-7 w-16" />
        </div>
      ))}
      <span className="sr-only">Loading…</span>
    </div>
  );
}
