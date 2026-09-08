import { FileText } from "lucide-react";
import { cn } from "@/lib/utils";

export type CitationPill = {
  page: number;
  file_name: string;
  snippet?: string;
};

export function Citation({ c, onClick }: { c: CitationPill; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={c.snippet}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-[color-mix(in_oklab,var(--violet)_45%,transparent)]",
        "bg-[color-mix(in_oklab,var(--violet)_12%,transparent)] px-2.5 py-0.5 text-[11px] font-medium",
        "text-white transition-all hover:glow-violet hover:bg-[color-mix(in_oklab,var(--violet)_20%,transparent)]",
      )}
    >
      <FileText className="h-3 w-3 text-[var(--cyan)]" />
      <span>
        Page {c.page} · <span className="text-[var(--cyan)]">{c.file_name}</span>
      </span>
    </button>
  );
}
