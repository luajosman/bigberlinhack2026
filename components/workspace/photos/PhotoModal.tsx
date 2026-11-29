import { Check, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import type { ItemSpec, PhotoObservation } from "@/lib/types";
import { cx, humanizeKey } from "@/lib/ui/meta";
import { PhotoView, type UiPhoto } from "./PhotoView";

export function PhotoModal({
  photo,
  observation,
  imageItems,
  assignedSlots,
  focusFactKey,
  onToggleSlot,
  onClose,
}: {
  photo: UiPhoto;
  observation?: PhotoObservation;
  imageItems: ItemSpec[];
  assignedSlots: string[];
  focusFactKey?: string;
  onToggleSlot: (slotId: string) => void;
  onClose: () => void;
}) {
  const facts = observation?.facts ?? [];
  const firstFocus = facts.findIndex((f) => f.key === focusFactKey);
  const firstBox = facts.findIndex((f) => f.box);
  const [active, setActive] = useState<number | null>(firstFocus >= 0 ? firstFocus : firstBox >= 0 ? firstBox : null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const q = observation?.quality;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-3 sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Photo ${photo.originalName}`}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-full w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl md:flex-row"
      >
        <div className="flex min-w-0 shrink-0 items-center justify-center bg-zinc-950 p-4 sm:p-8 md:flex-1 md:shrink">
          <PhotoView
            photo={photo}
            observation={observation}
            className="w-full max-w-sm rounded-md md:max-w-none"
            fit="contain"
            labels="active"
            boxes={facts
              .map((f, i) => (f.box ? { box: f.box, label: `${humanizeKey(f.key)}: ${f.value}`, active: i === active } : null))
              .filter((b) => b !== null)}
          />
        </div>

        <aside className="scroll-thin flex min-h-0 w-full flex-col overflow-y-auto md:w-[380px] md:shrink-0">
          <header className="flex items-start gap-3 border-b border-zinc-100 px-5 py-4">
            <div className="min-w-0 flex-1">
              <div className="text-xs text-zinc-500">
                {photo.id} · {photo.originalName}
              </div>
              <p className="mt-1 text-sm leading-relaxed text-ink">{observation?.caption ?? "Not analyzed yet."}</p>
            </div>
            <button
              type="button"
              autoFocus
              onClick={onClose}
              aria-label="Close"
              className="-mr-1.5 rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-ink"
            >
              <X className="size-4" />
            </button>
          </header>

          <ModalSection title="Detected facts">
            {facts.length === 0 ? (
              <p className="text-sm text-zinc-500">No facts extracted.</p>
            ) : (
              <ul className="-mx-2 space-y-px">
                {facts.map((f, i) => (
                  <li key={i}>
                    <button
                      type="button"
                      onMouseEnter={() => setActive(i)}
                      onFocus={() => setActive(i)}
                      className={cx(
                        "flex w-full items-baseline gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors",
                        i === active ? "bg-accent-50" : "hover:bg-zinc-50",
                      )}
                    >
                      <span className="text-zinc-500">{humanizeKey(f.key)}</span>
                      <span className="font-medium text-ink">{f.value}</span>
                      <span className="ml-auto text-xs tabular-nums text-zinc-500">{Math.round(f.confidence * 100)}%</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {observation && observation.notVisible.length > 0 && (
              <p className="mt-3 text-xs leading-relaxed text-zinc-500">
                <span className="font-medium text-zinc-600">Not visible: </span>
                {observation.notVisible.join(" · ")}
              </p>
            )}
          </ModalSection>

          <ModalSection title="Photo quality">
            {q ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <Metric label="Sharpness" value={q.sharpness} bad={q.blurry} />
                  <Metric label="Brightness" value={q.brightness} bad={q.dark} />
                </div>
                {q.issues.length > 0 ? (
                  <p className="mt-3 inline-flex items-center gap-1.5 text-sm text-rose-700">
                    <span className="size-1.5 rounded-full bg-rose-600" />
                    {q.issues.join(" · ")}
                  </p>
                ) : (
                  <p className="mt-3 text-sm text-zinc-500">No issues found.</p>
                )}
              </>
            ) : (
              <p className="text-sm text-zinc-500">Checked once the photo is analyzed.</p>
            )}
          </ModalSection>

          <ModalSection title="Checklist slots" last>
            <div className="-mx-2 space-y-px">
              {imageItems.map((it) => {
                const on = assignedSlots.includes(it.id);
                return (
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    key={it.id}
                    onClick={() => onToggleSlot(it.id)}
                    className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-zinc-50"
                  >
                    <span className={cx("flex size-4 shrink-0 items-center justify-center rounded-[5px] border", on ? "border-ink bg-ink" : "border-zinc-300")}>
                      {on && <Check className="size-3 text-white" strokeWidth={3} />}
                    </span>
                    <span className={on ? "text-ink" : "text-zinc-600"}>{it.label}</span>
                  </button>
                );
              })}
            </div>
          </ModalSection>
        </aside>
      </div>
    </div>
  );
}

function ModalSection({ title, last = false, children }: { title: string; last?: boolean; children: ReactNode }) {
  return (
    <section className={cx("px-5 py-4", !last && "border-b border-zinc-100")}>
      <h3 className="mb-2 text-xs font-medium text-zinc-500">{title}</h3>
      {children}
    </section>
  );
}

function Metric({ label, value, bad }: { label: string; value?: number; bad: boolean }) {
  return (
    <div className="rounded-lg border border-zinc-200 px-3 py-2">
      <div className="text-xs text-zinc-500">{label}</div>
      <div className={cx("mt-0.5 inline-flex items-center gap-1.5 text-sm font-medium tabular-nums", bad ? "text-rose-700" : "text-ink")}>
        {bad && <span className="size-1.5 rounded-full bg-rose-600" />}
        {value ?? "–"}
      </div>
    </div>
  );
}
