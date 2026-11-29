import { ImagePlus } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/Button";
import { StatusIcon } from "@/components/ui/StatusIcon";
import type { ItemResult, ItemSpec, ItemStatus, PhotoObservation } from "@/lib/types";
import { cx, reviewStateOf } from "@/lib/ui/meta";
import { PhotoCaption, photoLabel } from "./PhotoCaption";
import { PhotoView, type UiPhoto } from "./PhotoView";

/** All photos of the visit, grouped by the checklist slot they fill. */
export function PhotosView({
  photos,
  observations,
  imageItems,
  results,
  slotsOf,
  onOpen,
  onAdd,
}: {
  photos: UiPhoto[];
  observations: Record<string, PhotoObservation>;
  imageItems: ItemSpec[];
  results: Record<string, ItemResult>;
  /** slot item ids each photo is currently assigned to */
  slotsOf: (photoId: string) => string[];
  onOpen: (photoId: string) => void;
  onAdd: (files: FileList) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const byId = new Map(photos.map((p) => [p.id, p]));
  const unassigned = photos.filter((p) => slotsOf(p.id).length === 0);
  const withIssues = photos.filter((p) => (observations[p.id]?.quality.issues.length ?? 0) > 0).length;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 pb-6">
        <div>
          <h1 className="text-2xl font-medium tracking-[-0.02em] text-ink">Photos</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {photos.length} photos
            <span className="mx-1.5 text-zinc-300">·</span>
            <span className={cx(unassigned.length > 0 && "text-accent-600")}>{unassigned.length} unassigned</span>
            <span className="mx-1.5 text-zinc-300">·</span>
            <span className={cx(withIssues > 0 && "text-rose-700")}>{withIssues} with quality issues</span>
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => input.current?.click()}>
          <ImagePlus /> Add photos
        </Button>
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

      {unassigned.length > 0 && (
        <PhotoSection title="Unassigned" note="Not sorted into a checklist slot yet. Open a photo to assign it." photos={unassigned} observations={observations} onOpen={onOpen} />
      )}

      {imageItems.map((item) => {
        const ids = results[item.id]?.value;
        const slotPhotos = (Array.isArray(ids) ? ids : []).flatMap((id) => byId.get(id) ?? []);
        return (
          <PhotoSection
            key={item.id}
            title={item.label}
            status={results[item.id]?.status ?? "missing"}
            accepted={reviewStateOf(results[item.id]) === "accepted"}
            note={item.required ? "Required" : undefined}
            photos={slotPhotos}
            observations={observations}
            onOpen={onOpen}
          />
        );
      })}
    </div>
  );
}

function PhotoSection({
  title,
  status,
  accepted = false,
  note,
  photos,
  observations,
  onOpen,
}: {
  title: string;
  status?: ItemStatus;
  accepted?: boolean;
  note?: string;
  photos: UiPhoto[];
  observations: Record<string, PhotoObservation>;
  onOpen: (photoId: string) => void;
}) {
  return (
    <section className="border-b border-zinc-200 py-7 last:border-b-0">
      <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1">
        {status && <StatusIcon status={status} accepted={accepted} />}
        <h2 className="text-sm font-medium text-ink">{title}</h2>
        <span className="text-sm tabular-nums text-zinc-500">{photos.length}</span>
        {note && <span className="text-xs text-zinc-500 sm:ml-auto">{note}</span>}
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {photos.map((p) => (
          <PhotoTile key={p.id} photo={p} observation={observations[p.id]} onOpen={() => onOpen(p.id)} />
        ))}
        {photos.length === 0 && (
          <div className="flex aspect-[4/3] items-center justify-center rounded-lg border border-dashed border-zinc-300 text-xs text-zinc-500">
            No photo yet
          </div>
        )}
      </div>
    </section>
  );
}

function PhotoTile({ photo, observation, onOpen }: { photo: UiPhoto; observation?: PhotoObservation; onOpen: () => void }) {
  const issues = observation?.quality.issues ?? [];
  return (
    <button type="button" onClick={onOpen} aria-label={`Open photo: ${photoLabel(photo, observation)}`} className="group rounded-lg text-left">
      <div className="relative">
        <PhotoView photo={photo} observation={observation} compact className="ring-1 ring-zinc-200 transition group-hover:ring-zinc-400" />
        {issues.length > 0 && (
          <span
            title={issues.join(", ")}
            className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-800 shadow-sm"
          >
            <span className="size-1.5 rounded-full bg-rose-600" />
            {qualityLabel(observation)}
          </span>
        )}
      </div>
      <PhotoCaption photo={photo} observation={observation} />
    </button>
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
