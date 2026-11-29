import { Check } from "lucide-react";
import type { ItemStatus } from "@/lib/types";
import { STATUS_META, cx } from "@/lib/ui/meta";

/**
 * Status by shape: outline check = AI suggestion, solid check = accepted by a person,
 * dashed circle = missing, triangle = conflict, person = needs review.
 */
export function StatusIcon({ status, accepted = false, className }: { status: ItemStatus; accepted?: boolean; className?: string }) {
  if (status === "filled" && accepted) {
    return (
      <span role="img" aria-label="Accepted" className={cx("flex size-4 shrink-0 items-center justify-center", className)}>
        <span className="flex size-[13.5px] items-center justify-center rounded-full bg-emerald-600">
          <Check className="size-[9px] text-white" strokeWidth={4} />
        </span>
      </span>
    );
  }
  const meta = STATUS_META[status];
  const Icon = meta.icon;
  return (
    <Icon
      role="img"
      aria-label={status === "filled" ? "AI suggestion" : meta.label}
      strokeWidth={1.75}
      className={cx("size-4 shrink-0", meta.text, className)}
    />
  );
}

/** Keyboard shortcut hint inside a button; hidden where there is no keyboard to speak of. */
export function Kbd({ children, tone = "light" }: { children: string; tone?: "light" | "dark" }) {
  return (
    <kbd
      className={cx(
        "ml-0.5 hidden rounded border px-1 font-sans text-[10px] font-medium leading-4 pointer-fine:inline",
        tone === "dark" ? "border-white/25 text-white/70" : "border-zinc-300 text-zinc-500",
      )}
    >
      {children}
    </kbd>
  );
}
