import { SkeletonCard, SkeletonBlock } from "./SectionSkeleton";

/**
 * Default route-level skeleton for TanStack Router `pendingComponent`.
 * Shows a plausible page shell so the transition feels instant.
 */
export function RouteLoader() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-6" role="status" aria-label="Loading page">
      <div className="space-y-3">
        <SkeletonBlock className="h-7 w-1/3" />
        <SkeletonBlock className="h-3 w-1/2" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
      <span className="sr-only">Loading page…</span>
    </div>
  );
}
