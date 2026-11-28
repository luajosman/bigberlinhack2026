import { Check, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { ItemSpec, PhotoObservation } from "@/lib/types";
import { humanizeKey } from "@/lib/ui/meta";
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-6 backdrop-blur-sm" onClick={onClose}>
      <div
        className="flex max-h-full w-full max-w-6xl overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`Photo ${photo.originalName}`}
      >
        <div className="flex min-w-0 flex-1 items-center bg-slate-950 p-6">
          <PhotoView
            photo={photo}
            observation={observation}
            className="w-full rounded-md"
            labels="active"
            boxes={facts
              .map((f, i) => (f.box ? { box: f.box, label: `${humanizeKey(f.key)}: ${f.value}`, active: i === active } : null))
              .filter((b) => b !== null)}
          />
        </div>
        <aside className="scroll-thin flex w-[380px] shrink-0 flex-col overflow-y-auto">
          <div className="flex items-start gap-3 border-b border-slate-100 p-5">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                {photo.id} · {photo.originalName}
              </div>
              <p className="mt-1 text-sm leading-relaxed text-slate-800">{observation?.caption ?? "Not analyzed yet."}</p>
            </div>
            <button onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close">
              <X className="h-5 w-5" />
            </button>
          </div>

          <section className="border-b border-slate-100 p-5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">What Gemini sees</h3>
            {facts.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No facts extracted.</p>
            ) : (
              <ul className="mt-2 space-y-1">
                {facts.map((f, i) => (
                  <li key={i}>
                    <button
                      onMouseEnter={() => setActive(i)}
                      onFocus={() => setActive(i)}
                      className={`flex w-full items-baseline gap-2 rounded-md px-2 py-1.5 text-left text-sm ${i === active ? "bg-amber-50" : "hover:bg-slate-50"}`}
                    >
                      <span className="text-slate-500">{humanizeKey(f.key)}</span>
                      <span className="font-medium text-slate-900">{f.value}</span>
                      <span className="ml-auto text-xs tabular-nums text-slate-400">{Math.round(f.confidence * 100)}%</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {observation && observation.notVisible.length > 0 && (
              <div className="mt-3 text-xs text-slate-500">
                <span className="font-medium text-slate-600">Not visible: </span>
                {observation.notVisible.join(" · ")}
              </div>
            )}
          </section>

          <section className="border-b border-slate-100 p-5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Photo quality</h3>
            {q ? (
              <>
                <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                  <Metric label="Sharpness" value={q.sharpness} bad={q.blurry} />
                  <Metric label="Brightness" value={q.brightness} bad={q.dark} />
                </div>
                {q.issues.length > 0 ? (
                  <p className="mt-2 text-sm font-medium text-rose-600">{q.issues.join(" · ")}</p>
                ) : (
                  <p className="mt-2 text-sm text-emerald-700">No issues found.</p>
                )}
              </>
            ) : (
              <p className="mt-2 text-sm text-slate-500">Checked once the photo is analyzed.</p>
            )}
          </section>

          <section className="p-5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Checklist slots</h3>
            <div className="mt-2 space-y-1">
              {imageItems.map((it) => {
                const on = assignedSlots.includes(it.id);
                return (
                  <button
                    key={it.id}
                    onClick={() => onToggleSlot(it.id)}
                    className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-slate-50"
                  >
                    <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded ${on ? "bg-brand-600" : "ring-1 ring-slate-300"}`}>
                      {on && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
                    </span>
                    <span className={on ? "text-slate-900" : "text-slate-600"}>{it.label}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Metric({ label, value, bad }: { label: string; value?: number; bad: boolean }) {
  return (
    <div className={`rounded-lg px-3 py-2 ${bad ? "bg-rose-50" : "bg-slate-50"}`}>
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className={`font-semibold tabular-nums ${bad ? "text-rose-700" : "text-slate-900"}`}>{value ?? "–"}</div>
    </div>
  );
}
