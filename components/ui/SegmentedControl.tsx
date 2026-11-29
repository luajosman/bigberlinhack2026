import type { ReactNode } from "react";
import { cx } from "@/lib/ui/meta";

export type Segment<T extends string> = {
  value: T;
  label: ReactNode;
  /** small trailing number, e.g. open flags */
  count?: number;
  countTone?: "neutral" | "alert";
};

export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  stretch = false,
  className,
}: {
  /** accessible name of the tab list */
  label: string;
  value: T;
  options: Segment<T>[];
  onChange: (value: T) => void;
  stretch?: boolean;
  className?: string;
}) {
  return (
    <div role="tablist" aria-label={label} className={cx("flex items-center gap-0.5 rounded-full bg-zinc-100 p-0.5", stretch ? "w-full" : "w-fit", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cx(
              "inline-flex h-7 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-medium transition-colors",
              stretch && "flex-1",
              active ? "bg-white text-ink shadow-sm ring-1 ring-zinc-200/70" : "text-zinc-500 hover:text-ink",
            )}
          >
            {o.label}
            {o.count !== undefined && (
              <span className={cx("text-xs tabular-nums", o.countTone === "alert" && o.count > 0 ? "text-accent-600" : "text-zinc-400")}>{o.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
