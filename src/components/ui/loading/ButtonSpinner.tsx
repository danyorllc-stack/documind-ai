import type { ReactNode } from "react";
import { Spinner } from "./Spinner";
import { cn } from "@/lib/utils";

/**
 * Inline label/spinner swap for buttons. Keeps the button width stable so
 * the layout doesn't jump when the loading state toggles.
 *
 *   <button disabled={busy}>
 *     <ButtonSpinner busy={busy} label="Save" busyLabel="Saving" />
 *   </button>
 */
export function ButtonSpinner({
  busy,
  label,
  busyLabel,
  className,
}: {
  busy: boolean;
  label: ReactNode;
  busyLabel?: ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center justify-center gap-2", className)}>
      {busy && <Spinner size="sm" label={typeof busyLabel === "string" ? busyLabel : "Working"} />}
      <span>{busy ? (busyLabel ?? label) : label}</span>
    </span>
  );
}
