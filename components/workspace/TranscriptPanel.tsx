import { useEffect, useRef } from "react";
import type { Source } from "@/lib/types";
import { formatTime } from "@/lib/ui/meta";

export function TranscriptPanel({
  sources,
  usedSegmentIds,
  highlightId,
}: {
  sources: Source[];
  /** segments cited as evidence anywhere in the checklist */
  usedSegmentIds: Set<string>;
  highlightId: string | null;
}) {
  const refs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (highlightId) refs.current[highlightId]?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlightId]);

  return (
    <div className="p-3">
      {sources.map((src) => (
        <div key={src.id}>
          <div className="px-1 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {src.label} · {src.segments.length} segments
          </div>
          <div className="space-y-1">
            {src.segments.map((seg) => {
              const consultant = seg.speaker === "Consultant";
              const highlighted = seg.id === highlightId;
              return (
                <div
                  key={seg.id}
                  ref={(el) => {
                    refs.current[seg.id] = el;
                  }}
                  className={`rounded-lg px-3 py-2 transition-colors ${highlighted ? "bg-amber-50 ring-1 ring-amber-300" : "hover:bg-slate-50"}`}
                >
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className={`font-semibold ${consultant ? "text-brand-600" : "text-slate-700"}`}>{seg.speaker}</span>
                    <span className="tabular-nums text-slate-400">{formatTime(seg.start)}</span>
                    <span className="text-slate-300">#{seg.id}</span>
                    {usedSegmentIds.has(seg.id) && (
                      <span className="ml-auto rounded bg-emerald-50 px-1.5 text-[10px] font-medium text-emerald-700">used as evidence</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-slate-700">{seg.text}</p>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
