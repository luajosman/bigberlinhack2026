import { useEffect, useRef } from "react";
import type { Source } from "@/lib/types";
import { cx, formatTime } from "@/lib/ui/meta";

const ROLE_LABEL = { consultant: "Consultant", homeowner: "Homeowner", other: "Other" } as const;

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
  const refs = useRef<Record<string, HTMLLIElement | null>>({});

  useEffect(() => {
    if (highlightId) refs.current[highlightId]?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlightId]);

  return (
    <div className="pb-4">
      {sources.map((src) => (
        <section key={src.id}>
          <div className="flex items-baseline justify-between px-5 pb-2 pt-4">
            <h3 className="text-xs font-medium text-zinc-500">{src.label}</h3>
            <span className="text-xs tabular-nums text-zinc-400">{src.segments.length} segments</span>
          </div>
          <ol>
            {src.segments.map((seg) => {
              const highlighted = seg.id === highlightId;
              // Reonic transcripts only name "Speaker 1"; the source pass infers who is who
              const role = src.speakerRoles?.[seg.speaker];
              const isConsultant = role === "consultant" || seg.speaker === "Consultant";
              return (
                <li
                  key={seg.id}
                  ref={(el) => {
                    refs.current[seg.id] = el;
                  }}
                  className={cx(
                    "px-5 py-2.5 transition-colors",
                    highlighted ? "bg-accent-50 shadow-[inset_2px_0_0_var(--color-accent-500)]" : "hover:bg-zinc-100/60",
                  )}
                >
                  <div className="flex items-center gap-2 text-xs">
                    <span className={cx("font-medium", isConsultant ? "text-ink" : "text-zinc-500")}>
                      {role ? ROLE_LABEL[role] : seg.speaker}
                    </span>
                    {role && <span className="text-zinc-400">{seg.speaker}</span>}
                    <span className="tabular-nums text-zinc-400">{formatTime(seg.start)}</span>
                    <span className="text-zinc-300">#{seg.id}</span>
                    {usedSegmentIds.has(seg.id) && (
                      <span className="ml-auto rounded-full border border-zinc-200 bg-white px-1.5 text-[10px] leading-4 text-zinc-500">evidence</span>
                    )}
                  </div>
                  <p className="mt-1 text-[13px] leading-relaxed text-zinc-700">{seg.text}</p>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
