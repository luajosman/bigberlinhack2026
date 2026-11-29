import { ChevronRight, Flag as FlagIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusIcon } from "@/components/ui/StatusIcon";
import type { BlockGroup } from "@/lib/checklist/structure";
import type { ItemResult, ItemSpec } from "@/lib/types";
import { cx, isEmptyValue, isReviewable, reviewStateOf, shortSegmentTitle } from "@/lib/ui/meta";
import { ReviewHelp } from "./ReviewHelp";

type Filter = "all" | "review";

export function ChecklistNav({
  blocks,
  results,
  selectedId,
  onSelect,
  followUps,
}: {
  blocks: BlockGroup[];
  results: Record<string, ItemResult>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** items marked for a follow-up with the homeowner */
  followUps: ReadonlySet<string>;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  /** everything a person still has to look at: AI suggestions and open answers */
  const toReview = (item: ItemSpec) => isReviewable(item) && reviewStateOf(results[item.id]) !== "accepted";
  const visible = (items: ItemSpec[]) => (filter === "all" ? items : items.filter(toReview));
  const reviewCount = blocks.flatMap((b) => b.segments.flatMap((s) => s.items)).filter(toReview).length;
  const shown = blocks.filter((b) => b.segments.some((s) => visible(s.items).length > 0));

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-1 px-3 pb-2 pt-3">
        <SegmentedControl
          className="min-w-0 flex-1"
          stretch
          label="Filter checklist items"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All" },
            { value: "review", label: "To review", count: reviewCount, countTone: "alert" },
          ]}
        />
        <ReviewHelp />
      </div>

      <nav className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2 pb-6">
        {filter === "review" && reviewCount === 0 && (
          <p className="px-3 py-8 text-center text-sm text-zinc-500">Every answer is accepted.</p>
        )}
        {shown.map((block, i) => {
          // consecutive blocks with the same title (one per product, e.g. PV and heat pump) read as one section
          const continues = i > 0 && shown[i - 1].title === block.title;
          return (
            <div key={block.id} className={continues ? "" : "mt-4 first:mt-2"}>
              {!continues && <div className="px-2 pb-1 text-xs font-medium text-zinc-500">{block.title}</div>}
              {block.segments.map((seg) => {
                const items = visible(seg.items);
                if (items.length === 0) return null;
                const reviewable = seg.items.filter(isReviewable);
                const done = reviewable.filter((i) => reviewStateOf(results[i.id]) === "accepted").length;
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
                      {reviewable.length > 0 && (
                        <span className="text-xs tabular-nums text-zinc-500" title={`${done} of ${reviewable.length} accepted`}>
                          {done}/{reviewable.length}
                        </span>
                      )}
                    </button>
                    {open && (
                      <ul className="mb-1 mt-px space-y-px pl-3">
                        {items.map((item) => (
                          <NavItem
                            key={item.id}
                            item={item}
                            result={results[item.id]}
                            selected={item.id === selectedId}
                            followUp={followUps.has(item.id)}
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

function NavItem({
  item,
  result,
  selected,
  followUp,
  onClick,
}: {
  item: ItemSpec;
  result?: ItemResult;
  selected: boolean;
  followUp: boolean;
  onClick: () => void;
}) {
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
        <StatusIcon status={result?.status ?? "missing"} accepted={reviewStateOf(result) === "accepted"} className="mt-px" />
        <span className="min-w-0 flex-1">
          <span className={cx("block truncate text-[13px]", selected ? "font-medium text-ink" : "text-zinc-700")}>{item.label}</span>
          <span className="block truncate text-xs text-zinc-500">{preview(item, result)}</span>
        </span>
        {followUp && <FlagIcon className="mt-1 size-3 shrink-0 text-accent-500" aria-label="Marked for follow-up" />}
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
