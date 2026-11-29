"use client";

import { useState } from "react";
import type { Box, Photo, PhotoObservation } from "@/lib/types";
import { coverFrame } from "@/lib/ui/photo-frame";
import { SUBJECT_META, cx } from "@/lib/ui/meta";

export type UiPhoto = Photo & { url?: string; subject?: string };

export type BoxOverlay = {
  box: Box;
  label?: string;
  active?: boolean;
  /** source number shown on the box, matching the numbered source list */
  marker?: number;
};

const TILE_ASPECT = 4 / 3;
/** a box whose top is this close to the visible top edge (in % of the view) gets its label inside */
const LABEL_INSIDE_BELOW = 12;

/**
 * A photo with optional bounding-box overlays (Gemini [ymin, xmin, ymax, xmax] in 0..1000).
 * The image and its boxes share one frame with the photo's own aspect ratio, so the boxes stay on
 * the evidence however the photo is cropped:
 * - "cover": a 4:3 tile, cropped like object-fit: cover; the crop follows the active box
 * - "contain": the whole photo at its own aspect ratio, no crop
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
  fit = "cover",
}: {
  photo: UiPhoto;
  observation?: PhotoObservation;
  boxes?: BoxOverlay[];
  className?: string;
  showLabel?: boolean;
  compact?: boolean;
  /** "active": only the highlighted box carries its label (avoids overlapping labels) */
  labels?: "all" | "active";
  fit?: "cover" | "contain";
}) {
  // local uploads that aren't saved yet have no dimensions; measure them once the image loads
  const [measured, setMeasured] = useState(0);
  const stored = photo.width > 0 && photo.height > 0 ? photo.width / photo.height : 0;
  const aspect = photo.url ? stored || measured : 0;

  const contain = fit === "contain" && aspect > 0;
  const frame = contain ? coverFrame(1, 1) : coverFrame(aspect, TILE_ASPECT, boxes.find((b) => b.active)?.box);

  const subject = SUBJECT_META[photo.subject ?? "other"] ?? SUBJECT_META.other;
  const Icon = subject.icon;
  const q = observation?.quality;
  const degrade = cx(q?.blurry && "blur-[2px]", q?.dark && "brightness-[.35]");

  return (
    <div
      className={cx("relative overflow-hidden rounded-lg bg-stone-100", !contain && "aspect-[4/3]", className)}
      style={
        contain
          ? { aspectRatio: aspect, width: `min(100%, calc(70vh * ${aspect}))` }
          : // as a flex item next to long text, stretch would override the 4:3 tile the crop is computed for
            { alignSelf: "flex-start" }
      }
    >
      <div
        className="absolute"
        style={{ left: `${frame.left}%`, top: `${frame.top}%`, width: `${frame.width}%`, height: `${frame.height}%` }}
      >
        {photo.url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photo.url}
            alt={observation?.caption ?? photo.originalName}
            onLoad={(e) => {
              const img = e.currentTarget;
              if (img.naturalWidth && img.naturalHeight) setMeasured(img.naturalWidth / img.naturalHeight);
            }}
            className={cx("absolute inset-0 h-full w-full object-cover", degrade)}
          />
        ) : (
          <div className={cx("flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-b from-stone-100 to-stone-200/80", degrade)}>
            <Icon className={cx(compact ? "size-6" : "size-10", "text-stone-400")} strokeWidth={1.25} />
            {showLabel && !compact && <span className="text-xs text-stone-500">{subject.label}</span>}
          </div>
        )}
        {q?.finger && !photo.url && (
          <div className="absolute -left-6 top-1/4 h-2/3 w-1/3 rounded-full bg-gradient-to-r from-orange-200/90 to-rose-200/70 blur-[3px]" />
        )}
        {boxes.map((b, i) => {
          const labelInside = frame.top + (b.box[0] / 1000) * frame.height < LABEL_INSIDE_BELOW;
          return (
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
                    "absolute flex items-center gap-1 whitespace-nowrap px-1.5 py-0.5 text-[10px] font-medium text-white",
                    labelInside ? "left-0 top-0 rounded-br" : "-top-px left-[-2px] -translate-y-full rounded-t",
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
          );
        })}
      </div>
    </div>
  );
}
