import { ArrowRight } from "lucide-react";
import type { Evidence } from "@/lib/types";
import { formatTime, humanizeKey } from "@/lib/ui/meta";
import { PhotoView } from "../photos/PhotoView";
import type { ItemDetailProps } from "./ItemDetail";

export function EvidenceList(props: ItemDetailProps) {
  const { item, result } = props;

  if (!result || result.evidence.length === 0) {
    return (
      <p className="mt-3 rounded-xl border border-dashed border-zinc-300 px-6 py-8 text-center text-sm leading-relaxed text-zinc-500">
        {item.type === "signature"
          ? "Signatures are never filled automatically."
          : "Nothing in the photos or the conversation answers this. It is left empty instead of guessed."}
      </p>
    );
  }

  return (
    <ul className="mt-3 divide-y divide-zinc-100 border-y border-zinc-100">
      {result.evidence.map((ev, i) => (
        <li key={i}>
          <EvidenceRow evidence={ev} {...props} />
        </li>
      ))}
    </ul>
  );
}

function EvidenceRow({ evidence, photos, observations, sources, onOpenPhoto, onShowSegment }: { evidence: Evidence } & ItemDetailProps) {
  if (evidence.type === "photo") {
    const photo = photos.find((p) => p.id === evidence.photoId);
    const obs = observations[evidence.photoId];
    if (!photo) return null;
    const fact = evidence.factKey
      ? obs?.facts.find((f) => f.key === evidence.factKey && (!evidence.box || f.box?.join() === evidence.box.join()))
      : undefined;
    return (
      <button type="button" onClick={() => onOpenPhoto(evidence.photoId, evidence.factKey)} className="group flex w-full gap-4 py-4 text-left">
        <PhotoView
          photo={photo}
          observation={obs}
          className="w-28 shrink-0 ring-1 ring-zinc-200 transition group-hover:ring-zinc-400 sm:w-40"
          boxes={evidence.box ? [{ box: evidence.box, label: fact?.value ?? evidence.factKey, active: true }] : []}
        />
        <div className="min-w-0 flex-1">
          <div className="text-xs text-zinc-400">Photo · {photo.originalName}</div>
          {fact && (
            <div className="mt-1 text-sm">
              <span className="text-zinc-500">{humanizeKey(fact.key)}</span> <span className="font-medium text-ink">{fact.value}</span>
              <span className="ml-1.5 text-xs tabular-nums text-zinc-400">{Math.round(fact.confidence * 100)}%</span>
            </div>
          )}
          {obs?.caption && <p className="mt-1 text-sm leading-relaxed text-zinc-600">{obs.caption}</p>}
          {obs && obs.quality.issues.length > 0 && (
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-red-700">
              <span className="size-1.5 rounded-full bg-red-600" />
              {obs.quality.issues.join(" · ")}
            </p>
          )}
        </div>
      </button>
    );
  }

  const source = sources.find((s) => s.id === evidence.sourceId);
  const seg = source?.segments.find((s) => s.id === evidence.segmentId);
  return (
    <div className="py-4">
      <blockquote className="text-[15px] leading-relaxed text-ink">&ldquo;{evidence.quote}&rdquo;</blockquote>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
        <span className="font-medium text-zinc-700">{evidence.speaker}</span>
        {seg?.start !== undefined && <span className="tabular-nums">{formatTime(seg.start)}</span>}
        {source && <span>· {source.label}</span>}
        <button
          type="button"
          onClick={() => onShowSegment(evidence.segmentId)}
          className="ml-auto inline-flex items-center gap-1 rounded font-medium text-ink underline-offset-2 hover:underline"
        >
          Show in transcript <ArrowRight className="size-3" />
        </button>
      </div>
    </div>
  );
}
