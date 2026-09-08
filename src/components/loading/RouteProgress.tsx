import { useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";

/**
 * Thin gradient bar at the very top of the viewport that appears whenever
 * the router is transitioning between routes (running loaders, resolving
 * data). Throttled so instant navigations don't flash.
 *
 * Purely presentational — TanStack Router tracks the pending state; this
 * component just visualises it.
 */
export function RouteProgress() {
  const isPending = useRouterState({
    select: (s) => s.isLoading || s.isTransitioning,
  });
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!isPending) {
      // Snap to 100% briefly then hide, so the bar completes visually.
      setVisible(false);
      return;
    }
    const t = window.setTimeout(() => setVisible(true), 120);
    return () => window.clearTimeout(t);
  }, [isPending]);

  return (
    <div
      aria-hidden={!visible}
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px]"
    >
      <div
        className={
          "h-full origin-left bg-gradient-to-r from-[var(--violet)] via-[var(--cyan)] to-[var(--violet)] shadow-[0_0_10px_var(--violet)] transition-[transform,opacity] duration-300 ease-out"
        }
        style={{
          transform: visible ? "scaleX(0.85)" : "scaleX(1)",
          opacity: visible ? 1 : 0,
        }}
      />
    </div>
  );
}
