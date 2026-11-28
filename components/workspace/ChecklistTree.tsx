import { ChevronDown, Image as ImageIcon, Pencil } from "lucide-react";
import { useState } from "react";
import type { BlockGroup } from "@/lib/checklist/structure";
import type { ItemResult, ItemSpec } from "@/lib/types";
import { STATUS_META, isEmptyValue } from "@/lib/ui/meta";

type Filter = "all" | "attention";

export function ChecklistTree({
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

  const needsAttention = (item: ItemSpec) => {
    const r = results[item.id];
    return !r || r.status !== "filled";
  };
  const attentionCount = blocks.flatMap((b) => b.segments.flatMap((s) => s.items)).filter(needsAttention).length;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 border-b border-slate-200 px-3 py-2">
        {(["all", "attention"] as Filter[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              filter === f ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {f === "all" ? "All items" : `Needs attention · ${attentionCount}`}
          </button>
        ))}
      </div>
      <nav className="scroll-thin flex-1 overflow-y-auto px-2 py-2">
        {blocks.map((block) => (
          <div key={block.id} className="mb-3">
            <div className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{block.title}</div>
            {block.segments.map((seg) => {
              const items = filter === "all" ? seg.items : seg.items.filter(needsAttention);
              if (items.length === 0) return null;
              const done = seg.items.filter((i) => results[i.id]?.status === "filled").length;
              const isCollapsed = collapsed[seg.id];
              return (
                <div key={seg.id} className="mb-1">
                  <button
                    onClick={() => setCollapsed((c) => ({ ...c, [seg.id]: !c[seg.id] }))}
                    className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-[13px] font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition-transform ${isCollapsed ? "-rotate-90" : ""}`} />
                    <span className="flex-1 truncate">{seg.title.replace(/^.*?:\s*/, "")}</span>
                    <span className="text-[11px] font-medium tabular-nums text-slate-400">
                      {done}/{seg.items.length}
                    </span>
                  </button>
                  {!isCollapsed && (
                    <ul className="ml-3 border-l border-slate-200 pl-1">
                      {items.map((item) => (
                        <TreeItem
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
        ))}
      </nav>
    </div>
  );
}

function TreeItem({ item, result, selected, onClick }: { item: ItemSpec; result?: ItemResult; selected: boolean; onClick: () => void }) {
  const status = result?.status ?? "missing";
  const meta = STATUS_META[status];
  const Icon = meta.icon;
  return (
    <li>
      <button
        onClick={onClick}
        className={`group flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left transition-colors ${
          selected ? "bg-brand-50 ring-1 ring-brand-100" : "hover:bg-slate-100"
        }`}
      >
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${meta.text}`} />
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-[13px] ${selected ? "font-medium text-brand-900" : "text-slate-700"}`}>{item.label}</span>
          <span className="block truncate text-[11px] text-slate-400">{preview(item, result)}</span>
        </span>
        {result?.origin === "user" && <Pencil className="mt-1 h-3 w-3 shrink-0 text-brand-500" aria-label="Edited by you" />}
      </button>
    </li>
  );
}

function preview(item: ItemSpec, result?: ItemResult): React.ReactNode {
  if (!result || isEmptyValue(result.value)) {
    if (item.type === "signature") return "Signed on site";
    return result?.status === "missing" ? "Not found in photos or conversation" : "—";
  }
  if (item.type === "image" && Array.isArray(result.value)) {
    return (
      <span className="inline-flex items-center gap-1">
        <ImageIcon className="h-3 w-3" /> {result.value.length} photo{result.value.length === 1 ? "" : "s"}
      </span>
    );
  }
  return Array.isArray(result.value) ? result.value.join(", ") : result.value;
}
