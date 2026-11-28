import { ChevronRight, Pencil } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusIcon } from "@/components/ui/StatusIcon";
import type { BlockGroup } from "@/lib/checklist/structure";
import type { ItemResult, ItemSpec } from "@/lib/types";
import { cx, isEmptyValue, shortSegmentTitle } from "@/lib/ui/meta";

type Filter = "all" | "attention";

export function ChecklistNav({
  blocks,
  results,
  selectedId,
  onSelect,
}: {
  blocks: BlockGroup[];
  results: Record<string, ItemResult>;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const needsAttention = (item: ItemSpec) => results[item.id]?.status !== "filled";
  const visible = (items: ItemSpec[]) => (filter === "all" ? items : items.filter(needsAttention));
  const attentionCount = blocks.flatMap((b) => b.segments.flatMap((s) => s.items)).filter(needsAttention).length;

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 px-3 pb-2 pt-3">
        <SegmentedControl
          stretch
          label="Filter checklist items"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All" },
            { value: "attention", label: "Needs attention", count: attentionCount, countTone: "alert" },
          ]}
        />
      </div>

      <nav className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2 pb-6">
        {filter === "attention" && attentionCount === 0 && (
          <p className="px-3 py-8 text-center text-sm text-zinc-500">Every item is filled.</p>
        )}
        {blocks.map((block) => {
          if (block.segments.every((s) => visible(s.items).length === 0)) return null;
          return (
            <div key={block.id} className="mt-4 first:mt-2">
              <div className="px-2 pb-1 text-xs font-medium text-zinc-400">{block.title}</div>
              {block.segments.map((seg) => {
                const items = visible(seg.items);
                if (items.length === 0) return null;
                const done = seg.items.filter((i) => results[i.id]?.status === "filled").length;
                const open = !collapsed[seg.id];
                return (
                  <div key={seg.id}>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setCollapsed((c) => ({ ...c, [seg.id]: !c[seg.id] }))}
                      className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-[13px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100"
                    >
                      <ChevronRight className={cx("size-3.5 shrink-0 text-zinc-400 transition-transform", open && "rotate-90")} />
                      <span className="flex-1 truncate">{shortSegmentTitle(seg.title)}</span>
                      <span className="text-xs tabular-nums text-zinc-400">
                        {done}/{seg.items.length}
                      </span>
                    </button>
                    {open && (
                      <ul className="mb-1 mt-px space-y-px pl-3">
                        {items.map((item) => (
                          <NavItem
                            key={item.id}
                            item={item}
                            result={results[item.id]}
                            selected={item.id === selectedId}
                            onClick={() => onSelect(item.id)}
                          />
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </nav>
    </div>
  );
}

function NavItem({ item, result, selected, onClick }: { item: ItemSpec; result?: ItemResult; selected: boolean; onClick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  // keep the selection in view when it changes from elsewhere (flags, "Go to item")
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  return (
    <li>
      <button
        ref={ref}
        type="button"
        onClick={onClick}
        aria-current={selected ? "true" : undefined}
        className={cx(
          "flex w-full items-start gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors",
          selected ? "bg-zinc-200/60" : "hover:bg-zinc-100",
        )}
      >
        <StatusIcon status={result?.status ?? "missing"} className="mt-px" />
        <span className="min-w-0 flex-1">
          <span className={cx("block truncate text-[13px]", selected ? "font-medium text-ink" : "text-zinc-700")}>{item.label}</span>
          <span className="block truncate text-xs text-zinc-400">{preview(item, result)}</span>
        </span>
        {result?.origin === "user" && <Pencil className="mt-1 size-3 shrink-0 text-zinc-400" aria-label="Edited by you" />}
      </button>
    </li>
  );
}

function preview(item: ItemSpec, result?: ItemResult): string {
  if (!result || isEmptyValue(result.value)) {
    if (item.type === "signature") return "Signed on site";
    return result?.status === "missing" ? "Not found in photos or conversation" : "—";
  }
  if (item.type === "image" && Array.isArray(result.value)) {
    return `${result.value.length} photo${result.value.length === 1 ? "" : "s"}`;
  }
  return Array.isArray(result.value) ? result.value.join(", ") : (result.value ?? "");
}
