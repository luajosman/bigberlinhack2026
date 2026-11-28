import { SUBJECT_META } from "@/lib/ui/meta";
import type { Box, Photo, PhotoObservation } from "@/lib/types";

export type UiPhoto = Photo & { url?: string; subject?: string };

export type BoxOverlay = { box: Box; label?: string; active?: boolean };

/**
 * A photo with optional bounding-box overlays (Gemini [ymin, xmin, ymax, xmax] in 0..1000).
 * Until real images exist, a tinted placeholder stands in, visibly blurred or darkened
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
  const degrade = [q?.blurry ? "blur-[2px]" : "", q?.dark ? "brightness-[.35]" : ""].join(" ");

  return (
    <div className={`relative aspect-[4/3] overflow-hidden rounded-lg bg-slate-200 ${className}`}>
      {photo.url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo.url} alt={observation?.caption ?? photo.originalName} className={`h-full w-full object-cover ${degrade}`} />
      ) : (
        <div className={`flex h-full w-full flex-col items-center justify-center gap-1 ${subject.bg} ${degrade}`}>
          <Icon className={`${compact ? "h-7 w-7" : "h-12 w-12"} ${subject.fg}`} strokeWidth={1.25} />
          {showLabel && !compact && <span className={`text-xs font-medium ${subject.fg}`}>{subject.label}</span>}
        </div>
      )}
      {q?.finger && !photo.url && (
        <div className="absolute -left-6 top-1/4 h-2/3 w-1/3 rounded-full bg-gradient-to-r from-rose-300/90 to-rose-200/70 blur-[3px]" />
      )}
      {boxes.map((b, i) => (
        <div
          key={i}
          className={`absolute rounded-sm border-2 transition-colors ${
            b.active ? "border-amber-400 bg-amber-300/10 shadow-[0_0_0_9999px_rgba(15,23,42,0.25)]" : "border-sky-400/90"
          }`}
          style={{
            top: `${b.box[0] / 10}%`,
            left: `${b.box[1] / 10}%`,
            height: `${(b.box[2] - b.box[0]) / 10}%`,
            width: `${(b.box[3] - b.box[1]) / 10}%`,
          }}
        >
          {b.label && !compact && (labels === "all" || b.active) && (
            <span
              className={`absolute -top-[1px] left-[-2px] -translate-y-full whitespace-nowrap rounded-t px-1.5 py-0.5 text-[10px] font-medium text-white ${
                b.active ? "bg-amber-500" : "bg-sky-500"
              }`}
            >
              {b.label}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
