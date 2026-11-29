import type { PhotoObservation } from "@/lib/types";
import type { UiPhoto } from "./PhotoView";

/** What a photo shows, for labels and tooltips: the analysis caption, or the file name before analysis. */
export function photoLabel(photo: UiPhoto, observation?: PhotoObservation): string {
  return observation?.caption || photo.originalName;
}

/** The line under a photo tile: its caption (two lines at most), with the file name on hover. */
export function PhotoCaption({ photo, observation }: { photo: UiPhoto; observation?: PhotoObservation }) {
  return (
    <div title={photo.originalName} className="mt-1.5 line-clamp-2 text-xs leading-snug text-zinc-500 wrap-anywhere">
      {photoLabel(photo, observation)}
    </div>
  );
}
