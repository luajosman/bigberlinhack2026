import { useEffect, useRef } from "react";
import type { Source } from "@/lib/types";
import { cx, formatTime } from "@/lib/ui/meta";

const ROLE_LABEL = { consultant: "Consultant", homeowner: "Homeowner", other: "Other" } as const;

export type SegmentMarker = { n: number; quote: string };

export function TranscriptPanel({
  sources,
  usedSegmentIds,
  highlightId,
  markers = {},
  activeMarker = null,
  onHoverMarker,
  onSelectMarker,
}: {
  sources: Source[];
  /** segments cited as evidence anywhere in the checklist */
  usedSegmentIds: Set<string>;
  highlightId: string | null;
  /** numbered sources of the selected item, keyed by segment id */
  markers?: Record<string, SegmentMarker[]>;
  activeMarker?: number | null;
  onHoverMarker?: (n: number | null) => void;
  onSelectMarker?: (n: number) => void;
}) {
  const refs = useRef<Record<string, HTMLLIElement | null>>({});

  // Bring the selected item's first source into view; an explicit "Show in transcript" below wins.
  const firstMarked = Object.entries(markers).sort((a, b) => a[1][0].n - b[1][0].n)[0]?.[0];
  useEffect(() => {
    if (firstMarked) refs.current[firstMarked]?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [firstMarked]);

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
              const segMarkers = markers[seg.id];
              const active = !!segMarkers?.some((m) => m.n === activeMarker);
              return (
                <li
                  key={seg.id}
                  ref={(el) => {
                    refs.current[seg.id] = el;
                  }}
                  onMouseEnter={segMarkers ? () => onHoverMarker?.(segMarkers[0].n) : undefined}
                  onMouseLeave={segMarkers ? () => onHoverMarker?.(null) : undefined}
                  className={cx(
                    "px-5 py-2.5 transition-colors",
                    highlighted || active
                      ? "bg-accent-50 shadow-[inset_2px_0_0_var(--color-accent-500)]"
                      : segMarkers
                        ? "bg-accent-50/40"
                        : "hover:bg-zinc-100/60",
                  )}
                >
                  <div className="flex items-center gap-2 text-xs">
                    {segMarkers?.map((m) => (
                      <button
                        key={m.n}
                        type="button"
                        onClick={() => onSelectMarker?.(m.n)}
                        aria-label={`Go to source ${m.n}`}
                        className={cx(
                          "flex size-[18px] shrink-0 items-center justify-center rounded-full text-[10px] font-medium tabular-nums transition-colors",
                          m.n === activeMarker ? "bg-accent-500 text-white" : "bg-accent-100 text-accent-700 hover:bg-accent-200",
                        )}
                      >
                        {m.n}
                      </button>
                    ))}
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
                  <p className="mt-1 text-[13px] leading-relaxed text-zinc-700">
                    {segMarkers ? <QuoteHighlight text={seg.text} quotes={segMarkers.map((m) => m.quote)} /> : seg.text}
                  </p>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}

/** Marks the quoted passages inside a segment; falls back to plain text when a quote isn't verbatim. */
function QuoteHighlight({ text, quotes }: { text: string; quotes: string[] }) {
  const lower = text.toLowerCase();
  const ranges = quotes
    .map((q) => q.trim().replace(/^["“”']+|["“”'.]+$/g, ""))
    .filter((q) => q.length > 2)
    .map((q) => {
      const start = lower.indexOf(q.toLowerCase());
      return start < 0 ? null : ([start, start + q.length] as const);
    })
    .filter((r) => r !== null)
    .sort((a, b) => a[0] - b[0]);
  if (ranges.length === 0) return <>{text}</>;

  const parts: React.ReactNode[] = [];
  let at = 0;
  for (const [start, end] of ranges) {
    if (start < at) continue; // overlapping quotes: keep the first
    if (start > at) parts.push(text.slice(at, start));
    parts.push(
      <mark key={start} className="rounded-sm bg-accent-100 px-0.5 text-ink">
        {text.slice(start, end)}
      </mark>,
    );
    at = end;
  }
  if (at < text.length) parts.push(text.slice(at));
  return <>{parts}</>;
}
