import { Plus } from "lucide-react";
import { useRef } from "react";
import type { ItemSpec, PhotoObservation } from "@/lib/types";
import { PhotoView, type UiPhoto } from "./PhotoView";

export function PhotoStrip({
  photos,
  observations,
  slotsOf,
  imageItems,
  onOpen,
  onAdd,
}: {
  photos: UiPhoto[];
  observations: Record<string, PhotoObservation>;
  /** slot item ids each photo is currently assigned to */
  slotsOf: (photoId: string) => string[];
  imageItems: ItemSpec[];
  onOpen: (photoId: string) => void;
  onAdd: (files: FileList) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const unassigned = photos.filter((p) => slotsOf(p.id).length === 0).length;
  const withIssues = photos.filter((p) => (observations[p.id]?.quality.issues.length ?? 0) > 0).length;
  const label = (id: string) => {
    const s = imageItems.find((i) => i.id === id)?.label.replace(/^(Photos? of the |Close-up of the )/i, "") ?? id;
    return s.charAt(0).toUpperCase() + s.slice(1);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-4 pt-2.5 text-xs">
        <span className="font-semibold text-slate-900">Photos</span>
        <span className="text-slate-500">{photos.length} total</span>
        {unassigned > 0 && <span className="font-medium text-amber-600">{unassigned} unassigned</span>}
        {withIssues > 0 && <span className="font-medium text-rose-600">{withIssues} with quality issues</span>}
      </div>
      <div className="scroll-thin flex flex-1 items-center gap-3 overflow-x-auto px-4 pb-2.5 pt-2">
        {photos.map((p) => {
          const slots = slotsOf(p.id);
          const issues = observations[p.id]?.quality.issues ?? [];
          return (
            <button key={p.id} onClick={() => onOpen(p.id)} className="group relative w-36 shrink-0 text-left">
              <PhotoView photo={p} observation={observations[p.id]} compact className="ring-brand-500 group-hover:ring-2" />
              {issues.length > 0 && (
                <span className="absolute left-1.5 top-1.5 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold text-white" title={issues.join(", ")}>
                  {qualityLabel(observations[p.id])}
                </span>
              )}
              <span
                className={`mt-1 block truncate text-[11px] font-medium ${slots.length ? "text-slate-600" : "text-amber-600"}`}
                title={slots.map(label).join(", ")}
              >
                {slots.length ? slots.map(label).join(", ") : "Unassigned"}
              </span>
            </button>
          );
        })}
        <button
          onClick={() => input.current?.click()}
          className="flex aspect-[4/3] w-36 shrink-0 flex-col items-center justify-center gap-1 self-start rounded-lg border border-dashed border-slate-300 text-xs font-medium text-slate-500 hover:border-brand-500 hover:text-brand-600"
        >
          <Plus className="h-5 w-5" /> Add photos
        </button>
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) onAdd(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}

function qualityLabel(o?: PhotoObservation): string {
  if (!o) return "";
  if (o.quality.blurry) return "Blurry";
  if (o.quality.dark) return "Dark";
  if (o.quality.finger) return "Finger";
  if (o.quality.reflection) return "Reflection";
  if (o.quality.partial) return "Cut off";
  return "Issue";
}
