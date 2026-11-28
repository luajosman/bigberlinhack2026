import { Check, Info, Pencil, Plus, Quote, Sparkles, Undo2, X } from "lucide-react";
import { useState } from "react";
import type { Evidence, Flag, ItemResult, ItemSpec, ItemValue, PhotoObservation, Source } from "@/lib/types";
import { FLAG_KIND_LABEL, FLAG_LEVEL_META, STATUS_META, formatTime, humanizeKey, isEmptyValue } from "@/lib/ui/meta";
import { PhotoView, type UiPhoto } from "./PhotoView";

export type ItemDetailProps = {
  item: ItemSpec;
  result?: ItemResult;
  photos: UiPhoto[];
  observations: Record<string, PhotoObservation>;
  sources: Source[];
  flags: Flag[];
  onChange: (value: ItemValue) => void;
  onConfirm: () => void;
  onRevert: (() => void) | null;
  onOpenPhoto: (photoId: string, factKey?: string) => void;
  onShowSegment: (segmentId: string) => void;
  onSelectFlag: (flag: Flag) => void;
};

export function ItemDetail(props: ItemDetailProps) {
  const { item, result, flags } = props;
  const status = result?.status ?? "missing";
  const meta = STATUS_META[status];
  const StatusIcon = meta.icon;

  return (
    <div className="mx-auto max-w-3xl px-5 py-6 lg:px-8 lg:py-7">
      <div className="text-xs font-medium text-slate-400">
        {item.blockTitle} <span className="mx-1">›</span> {item.segmentTitle.replace(/^.*?:\s*/, "")}
      </div>
      <h1 className="mt-1.5 text-[22px] font-semibold leading-snug tracking-tight text-slate-900">{item.label}</h1>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${meta.chip}`}>
          <StatusIcon className="h-3.5 w-3.5" /> {meta.label}
        </span>
        {result?.origin === "user" ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700 ring-1 ring-brand-100">
            <Pencil className="h-3 w-3" /> Set by you
          </span>
        ) : result && !isEmptyValue(result.value) ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
            <Sparkles className="h-3 w-3" /> AI-filled
            <ConfidenceBar value={result.confidence} />
          </span>
        ) : null}
        {item.required && <span className="text-xs text-slate-400">Required</span>}
      </div>

      {item.hint && (
        <p className="mt-4 flex gap-2 text-sm text-slate-500">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /> {item.hint}
        </p>
      )}

      {result?.note && (
        <div
          className={`mt-4 rounded-lg px-4 py-3 text-sm leading-relaxed ${
            status === "conflict"
              ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200"
              : status === "missing"
                ? "bg-slate-100 text-slate-700"
                : status === "needs_human"
                  ? "bg-violet-50 text-violet-900"
                  : "bg-slate-50 text-slate-600"
          }`}
        >
          {status === "conflict" && <span className="font-semibold">Sources disagree. </span>}
          {result.note}
          {status === "conflict" && <span className="mt-1 block text-amber-700">Pick the correct value below to resolve it.</span>}
        </div>
      )}

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <ValueEditor {...props} />
        <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
          {result?.origin !== "user" && result && !isEmptyValue(result.value) && (
            <button
              onClick={props.onConfirm}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
            >
              <Check className="h-3.5 w-3.5" /> Confirm
            </button>
          )}
          {props.onRevert && (
            <button
              onClick={props.onRevert}
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              <Undo2 className="h-3.5 w-3.5" /> Back to AI answer
            </button>
          )}
          <span className="ml-auto text-[11px] text-slate-400">Edits lock the field: re-runs never overwrite them.</span>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-sm font-semibold text-slate-900">
          Evidence <span className="font-normal text-slate-400">· {result?.evidence.length ?? 0}</span>
        </h2>
        {!result || result.evidence.length === 0 ? (
          <p className="mt-2 rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
            {item.type === "signature"
              ? "Signatures are never filled automatically."
              : "Nothing in the photos or the conversation answers this. It is left empty instead of guessed."}
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {result.evidence.map((ev, i) => (
              <EvidenceCard key={i} evidence={ev} {...props} />
            ))}
          </div>
        )}
      </section>

      {flags.length > 0 && (
        <section className="mt-8">
          <h2 className="text-sm font-semibold text-slate-900">Flags on this item</h2>
          <div className="mt-3 space-y-2">
            {flags.map((f) => (
              <button
                key={f.id}
                onClick={() => props.onSelectFlag(f)}
                className="flex w-full items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-left text-sm hover:border-slate-300"
              >
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${FLAG_LEVEL_META[f.level].dot}`} />
                <span className="text-slate-700">
                  <span className="mr-1.5 text-xs font-medium text-slate-400">{FLAG_KIND_LABEL[f.kind]}</span>
                  {f.text}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function ConfidenceBar({ value }: { value: number }) {
  return (
    <span className="ml-1 inline-flex items-center gap-1" title={`Confidence ${Math.round(value * 100)}%`}>
      <span className="h-1.5 w-10 overflow-hidden rounded-full bg-slate-200">
        <span
          className={`block h-full rounded-full ${value >= 0.8 ? "bg-emerald-500" : value >= 0.6 ? "bg-amber-400" : "bg-rose-400"}`}
          style={{ width: `${Math.round(value * 100)}%` }}
        />
      </span>
      <span className="tabular-nums text-slate-500">{Math.round(value * 100)}%</span>
    </span>
  );
}

function ValueEditor({ item, result, photos, observations, onChange, onOpenPhoto }: ItemDetailProps) {
  const value = result?.value ?? null;

  if (item.type === "radio") {
    return (
      <div className="flex flex-wrap gap-2">
        {item.options?.map((opt) => {
          const on = value === opt;
          return (
            <button
              key={opt}
              onClick={() => onChange(on ? null : opt)}
              className={`rounded-lg px-3.5 py-2 text-sm font-medium ring-1 transition-colors ${
                on ? "bg-brand-600 text-white ring-brand-600" : "bg-white text-slate-700 ring-slate-200 hover:ring-slate-400"
              }`}
            >
              {opt}
            </button>
          );
        })}
      </div>
    );
  }

  if (item.type === "checkbox") {
    const selected = Array.isArray(value) ? value : [];
    return (
      <div className="flex flex-wrap gap-2">
        {item.options?.map((opt) => {
          const on = selected.includes(opt);
          return (
            <button
              key={opt}
              onClick={() => onChange(on ? selected.filter((v) => v !== opt) : [...selected, opt])}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium ring-1 transition-colors ${
                on ? "bg-brand-50 text-brand-700 ring-brand-500" : "bg-white text-slate-700 ring-slate-200 hover:ring-slate-400"
              }`}
            >
              <span className={`flex h-4 w-4 items-center justify-center rounded ${on ? "bg-brand-600" : "ring-1 ring-slate-300"}`}>
                {on && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
              </span>
              {opt}
            </button>
          );
        })}
      </div>
    );
  }

  if (item.type === "freetext") {
    return <FreetextEditor key={item.id + String(value)} value={typeof value === "string" ? value : ""} onSave={(v) => onChange(v || null)} />;
  }

  if (item.type === "image") {
    const assigned = Array.isArray(value) ? value : [];
    return <ImageSlotEditor assigned={assigned} photos={photos} observations={observations} onChange={onChange} onOpenPhoto={onOpenPhoto} />;
  }

  if (item.type === "signature") {
    return (
      <div className="flex h-24 items-center justify-center rounded-lg border border-dashed border-slate-300 text-sm text-slate-400">
        Signed on site by the consultant
      </div>
    );
  }
  return null;
}

function FreetextEditor({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  const dirty = draft !== value;
  return (
    <div>
      <textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        rows={3}
        placeholder="No answer yet"
        className="w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-sm leading-relaxed text-slate-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
      />
      {dirty && (
        <div className="mt-2 flex gap-2">
          <button onClick={() => onSave(draft.trim())} className="rounded-md bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-700">
            Save
          </button>
          <button onClick={() => setDraft(value)} className="rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100">
            Cancel
          </button>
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
      <div className="grid grid-cols-3 gap-3">
        {assigned.map((id) => {
          const photo = photos.find((p) => p.id === id);
          if (!photo) return null;
          return (
            <div key={id} className="group relative">
              <button onClick={() => onOpenPhoto(id)} className="block w-full">
                <PhotoView photo={photo} observation={observations[id]} />
              </button>
              <button
                onClick={() => onChange(assigned.filter((x) => x !== id))}
                className="absolute right-1.5 top-1.5 hidden rounded-full bg-white/90 p-1 text-slate-600 shadow group-hover:block hover:text-rose-600"
                aria-label="Remove from this slot"
              >
                <X className="h-3.5 w-3.5" />
              </button>
              <div className="mt-1 truncate text-[11px] text-slate-500">{photo.originalName}</div>
            </div>
          );
        })}
        <button
          onClick={() => setPicking((p) => !p)}
          className="flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 text-xs font-medium text-slate-500 hover:border-brand-500 hover:text-brand-600"
        >
          <Plus className="h-5 w-5" /> Add photo
        </button>
      </div>
      {picking && (
        <div className="mt-3 rounded-lg bg-slate-50 p-3">
          <div className="mb-2 text-xs font-medium text-slate-500">Pick a photo from this visit, or upload one in the photo strip below</div>
          <div className="grid grid-cols-5 gap-2">
            {candidates.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  onChange([...assigned, p.id]);
                  setPicking(false);
                }}
                className="rounded-md ring-brand-500 hover:ring-2"
                title={observations[p.id]?.caption ?? p.originalName}
              >
                <PhotoView photo={p} observation={observations[p.id]} compact />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function EvidenceCard({ evidence, photos, observations, sources, onOpenPhoto, onShowSegment }: { evidence: Evidence } & ItemDetailProps) {
  if (evidence.type === "photo") {
    const photo = photos.find((p) => p.id === evidence.photoId);
    const obs = observations[evidence.photoId];
    if (!photo) return null;
    const fact = evidence.factKey ? obs?.facts.find((f) => f.key === evidence.factKey && (!evidence.box || f.box?.join() === evidence.box.join())) : undefined;
    return (
      <button
        onClick={() => onOpenPhoto(evidence.photoId, evidence.factKey)}
        className="flex w-full gap-4 rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm transition-colors hover:border-slate-300"
      >
        <PhotoView
          photo={photo}
          observation={obs}
          className="w-52 shrink-0"
          boxes={evidence.box ? [{ box: evidence.box, label: fact?.value ?? evidence.factKey, active: true }] : []}
        />
        <div className="min-w-0 flex-1 py-0.5">
          <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
            Photo · {photo.originalName}
          </div>
          {fact && (
            <div className="mt-1.5 text-sm">
              <span className="text-slate-500">{humanizeKey(fact.key)}:</span>{" "}
              <span className="font-semibold text-slate-900">{fact.value}</span>
              <span className="ml-1.5 text-xs tabular-nums text-slate-400">{Math.round(fact.confidence * 100)}%</span>
            </div>
          )}
          {obs?.caption && <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{obs.caption}</p>}
          {obs && obs.quality.issues.length > 0 && (
            <p className="mt-2 text-xs font-medium text-rose-600">⚠ {obs.quality.issues.join(" · ")}</p>
          )}
        </div>
      </button>
    );
  }

  const source = sources.find((s) => s.id === evidence.sourceId);
  const seg = source?.segments.find((s) => s.id === evidence.segmentId);
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex gap-3">
        <Quote className="h-4 w-4 shrink-0 text-slate-300" />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] leading-relaxed text-slate-800">“{evidence.quote}”</p>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
            <span className={`font-medium ${evidence.speaker === "Consultant" ? "text-brand-600" : "text-slate-700"}`}>{evidence.speaker}</span>
            {seg?.start !== undefined && <span className="tabular-nums">{formatTime(seg.start)}</span>}
            <span>· {source?.label}</span>
            <button onClick={() => onShowSegment(evidence.segmentId)} className="ml-auto font-medium text-brand-600 hover:underline">
              Show in transcript
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
