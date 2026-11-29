import { Check, Plus, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import type { ItemValue, PhotoObservation } from "@/lib/types";
import { cx } from "@/lib/ui/meta";
import { PhotoCaption, photoLabel } from "../photos/PhotoCaption";
import { PhotoView, type UiPhoto } from "../photos/PhotoView";
import type { ItemDetailProps } from "./ItemDetail";

/** The answer, read-only: what the reviewer accepts or decides to edit. */
export function ValueDisplay({ item, result, photos, observations, onOpenPhoto }: ItemDetailProps) {
  const value = result?.value ?? null;

  if (item.type === "image") {
    const ids = Array.isArray(value) ? value : [];
    return (
      <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3">
        {ids.map((id) => {
          const photo = photos.find((p) => p.id === id);
          if (!photo) return null;
          return (
            <button type="button" key={id} onClick={() => onOpenPhoto(id)} className="group rounded-lg text-left">
              <PhotoView photo={photo} observation={observations[id]} className="ring-1 ring-zinc-200 transition group-hover:ring-zinc-400" />
              <PhotoCaption photo={photo} observation={observations[id]} />
            </button>
          );
        })}
      </div>
    );
  }

  if (Array.isArray(value)) {
    return (
      <ul className="space-y-1.5 px-4 py-4">
        {value.map((v) => (
          <li key={v} className="flex items-center gap-2.5 text-[15px] font-medium text-ink">
            <Check className="size-4 shrink-0 text-zinc-400" strokeWidth={2.25} />
            {v}
          </li>
        ))}
      </ul>
    );
  }

  return <p className="whitespace-pre-wrap px-4 py-4 text-[15px] font-medium leading-relaxed text-ink">{value}</p>;
}

export function ValueEditor({ item, result, photos, observations, onChange, onOpenPhoto, autoFocus = false }: ItemDetailProps & { autoFocus?: boolean }) {
  const value = result?.value ?? null;

  if (item.type === "radio") {
    return (
      <div role="radiogroup" aria-label={item.label} className="flex flex-col p-1.5">
        {item.options?.map((opt) => {
          const on = value === opt;
          return (
            <OptionRow key={opt} role="radio" checked={on} onClick={() => onChange(on ? null : opt)}>
              <span className={cx("flex size-4 shrink-0 items-center justify-center rounded-full border", on ? "border-ink bg-ink" : "border-zinc-300 bg-white")}>
                {on && <span className="size-1.5 rounded-full bg-white" />}
              </span>
              {opt}
            </OptionRow>
          );
        })}
      </div>
    );
  }

  if (item.type === "checkbox") {
    const selected = Array.isArray(value) ? value : [];
    return (
      <div role="group" aria-label={item.label} className="flex flex-col p-1.5">
        {item.options?.map((opt) => {
          const on = selected.includes(opt);
          return (
            <OptionRow
              key={opt}
              role="checkbox"
              checked={on}
              onClick={() => onChange(on ? selected.filter((v) => v !== opt) : [...selected, opt])}
            >
              <span className={cx("flex size-4 shrink-0 items-center justify-center rounded-[5px] border", on ? "border-ink bg-ink" : "border-zinc-300 bg-white")}>
                {on && <Check className="size-3 text-white" strokeWidth={3} />}
              </span>
              {opt}
            </OptionRow>
          );
        })}
      </div>
    );
  }

  if (item.type === "freetext") {
    return (
      <FreetextEditor
        key={item.id + String(value)}
        label={item.label}
        value={typeof value === "string" ? value : ""}
        autoFocus={autoFocus}
        onSave={(v) => onChange(v || null)}
      />
    );
  }

  if (item.type === "image") {
    const assigned = Array.isArray(value) ? value : [];
    return <ImageSlotEditor assigned={assigned} photos={photos} observations={observations} onChange={onChange} onOpenPhoto={onOpenPhoto} />;
  }

  if (item.type === "signature") {
    return (
      <div className="p-4">
        <div className="flex h-24 items-center justify-center rounded-lg border border-dashed border-zinc-300 text-sm text-zinc-500">
          Signed on site by the consultant
        </div>
      </div>
    );
  }
  return null;
}

function OptionRow({
  role,
  checked,
  onClick,
  children,
}: {
  role: "radio" | "checkbox";
  checked: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={checked}
      onClick={onClick}
      className={cx(
        "flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors",
        checked ? "bg-zinc-100 font-medium text-ink" : "text-zinc-700 hover:bg-zinc-50",
      )}
    >
      {children}
    </button>
  );
}

function FreetextEditor({ label, value, autoFocus, onSave }: { label: string; value: string; autoFocus: boolean; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  const dirty = draft !== value;
  return (
    <div>
      <textarea
        autoFocus={autoFocus}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        rows={3}
        aria-label={label}
        placeholder="No answer yet"
        className="block w-full resize-y bg-transparent px-4 py-3.5 text-sm leading-relaxed text-ink outline-none placeholder:text-zinc-400 focus-visible:outline-none"
      />
      {dirty && (
        <div className="flex gap-2 px-4 pb-3">
          <Button size="xs" onClick={() => onSave(draft.trim())}>
            Save
          </Button>
          <Button size="xs" variant="ghost" onClick={() => setDraft(value)}>
            Cancel
          </Button>
        </div>
      )}
    </div>
  );
}

function ImageSlotEditor({
  assigned,
  photos,
  observations,
  onChange,
  onOpenPhoto,
}: {
  assigned: string[];
  photos: UiPhoto[];
  observations: Record<string, PhotoObservation>;
  onChange: (v: ItemValue) => void;
  onOpenPhoto: (id: string) => void;
}) {
  const [picking, setPicking] = useState(false);
  const candidates = photos.filter((p) => !assigned.includes(p.id));
  return (
    <div>
      <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3">
        {assigned.map((id) => {
          const photo = photos.find((p) => p.id === id);
          if (!photo) return null;
          return (
            <div key={id} className="group relative">
              <button type="button" onClick={() => onOpenPhoto(id)} className="block w-full rounded-lg">
                <PhotoView photo={photo} observation={observations[id]} className="ring-1 ring-zinc-200 transition group-hover:ring-zinc-400" />
              </button>
              <button
                type="button"
                onClick={() => onChange(assigned.filter((x) => x !== id))}
                className="absolute right-1.5 top-1.5 rounded-full bg-white p-1 text-zinc-500 shadow-sm ring-1 ring-zinc-200 transition hover:text-rose-600 focus-visible:opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100"
                aria-label={`Remove ${photoLabel(photo, observations[id])} from this slot`}
              >
                <X className="size-3.5" />
              </button>
              <PhotoCaption photo={photo} observation={observations[id]} />
            </div>
          );
        })}
        <button
          type="button"
          onClick={() => setPicking((p) => !p)}
          aria-expanded={picking}
          className="flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-zinc-300 text-xs font-medium text-zinc-500 transition-colors hover:border-zinc-500 hover:text-ink"
        >
          <Plus className="size-4" /> Add photo
        </button>
      </div>
      {picking && (
        <div className="border-t border-zinc-100 bg-canvas p-4">
          <div className="mb-3 text-xs text-zinc-500">Pick a photo from this visit, or upload new ones in the Photos view.</div>
          {candidates.length === 0 ? (
            <p className="text-sm text-zinc-500">Every photo is already in this slot.</p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {candidates.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => {
                    onChange([...assigned, p.id]);
                    setPicking(false);
                  }}
                  className="rounded-lg ring-1 ring-zinc-200 transition hover:ring-2 hover:ring-ink"
                  title={photoLabel(p, observations[p.id])}
                >
                  <PhotoView photo={p} observation={observations[p.id]} compact />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
