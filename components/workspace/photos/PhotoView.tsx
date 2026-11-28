import type { Box, Photo, PhotoObservation } from "@/lib/types";
import { SUBJECT_META, cx } from "@/lib/ui/meta";

export type UiPhoto = Photo & { url?: string; subject?: string };

export type BoxOverlay = {
  box: Box;
  label?: string;
  active?: boolean;
  /** source number shown on the box, matching the numbered source list */
  marker?: number;
};

/**
 * A photo with optional bounding-box overlays (Gemini [ymin, xmin, ymax, xmax] in 0..1000).
 * Until real images exist, a neutral placeholder stands in, visibly blurred or darkened
 * when the quality check flagged the photo.
 */
export function PhotoView({
  photo,
  observation,
  boxes = [],
  className = "",
  showLabel = true,
  compact = false,
  labels = "all",
}: {
  photo: UiPhoto;
  observation?: PhotoObservation;
  boxes?: BoxOverlay[];
  className?: string;
  showLabel?: boolean;
  compact?: boolean;
  /** "active": only the highlighted box carries its label (avoids overlapping labels) */
  labels?: "all" | "active";
}) {
  const subject = SUBJECT_META[photo.subject ?? "other"] ?? SUBJECT_META.other;
  const Icon = subject.icon;
  const q = observation?.quality;
  const degrade = cx(q?.blurry && "blur-[2px]", q?.dark && "brightness-[.35]");

  return (
    <div className={cx("relative aspect-[4/3] overflow-hidden rounded-lg bg-stone-100", className)}>
      {photo.url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo.url} alt={observation?.caption ?? photo.originalName} className={cx("h-full w-full object-cover", degrade)} />
      ) : (
        <div className={cx("flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-b from-stone-100 to-stone-200/80", degrade)}>
          <Icon className={cx(compact ? "size-6" : "size-10", "text-stone-400")} strokeWidth={1.25} />
          {showLabel && !compact && <span className="text-xs text-stone-500">{subject.label}</span>}
        </div>
      )}
      {q?.finger && !photo.url && (
        <div className="absolute -left-6 top-1/4 h-2/3 w-1/3 rounded-full bg-gradient-to-r from-orange-200/90 to-rose-200/70 blur-[3px]" />
      )}
      {boxes.map((b, i) => (
        <div
          key={i}
          className={cx(
            "absolute rounded-sm border-2 transition-colors",
            b.active
              ? "border-accent-500 bg-accent-500/10 shadow-[0_0_0_9999px_rgba(24,24,27,0.35)]"
              : "border-white/90 shadow-[0_0_0_1px_rgba(24,24,27,0.3)]",
          )}
          style={{
            top: `${b.box[0] / 10}%`,
            left: `${b.box[1] / 10}%`,
            height: `${(b.box[2] - b.box[0]) / 10}%`,
            width: `${(b.box[3] - b.box[1]) / 10}%`,
          }}
        >
          {b.label && !compact && (labels === "all" || b.active) ? (
            <span
              className={cx(
                "absolute -top-px left-[-2px] flex -translate-y-full items-center gap-1 whitespace-nowrap rounded-t px-1.5 py-0.5 text-[10px] font-medium text-white",
                b.active ? "bg-accent-500" : "bg-ink/80",
              )}
            >
              {b.marker !== undefined && (
                <span className="flex size-3.5 items-center justify-center rounded-full bg-white text-[9px] font-semibold text-accent-600">{b.marker}</span>
              )}
              {b.label}
            </span>
          ) : (
            b.marker !== undefined && (
              <span className="absolute left-0.5 top-0.5 flex size-4 items-center justify-center rounded-full bg-accent-500 text-[10px] font-semibold text-white">
                {b.marker}
              </span>
            )
          )}
        </div>
      ))}
    </div>
  );
}
