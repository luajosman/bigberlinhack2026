import { ArrowRight, Check, Pencil, Undo2 } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { StatusIcon } from "@/components/ui/StatusIcon";
import type { Flag, ItemResult, ItemSpec, ItemStatus, ItemValue, PhotoObservation, Source } from "@/lib/types";
import { FLAG_KIND_LABEL, FLAG_LEVEL_META, STATUS_META, cx, isEmptyValue, shortSegmentTitle } from "@/lib/ui/meta";
import type { UiPhoto } from "../photos/PhotoView";
import { EvidenceList } from "./EvidenceList";
import { ValueEditor } from "./ValueEditor";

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
  const hasValue = !!result && !isEmptyValue(result.value);
  const canConfirm = hasValue && result.origin !== "user";

  return (
    <article className="mx-auto max-w-[680px] px-5 py-8 lg:px-10 lg:py-10">
      <div className="text-[13px] text-zinc-400">
        {item.blockTitle}
        <span className="mx-1.5 text-zinc-300">/</span>
        {shortSegmentTitle(item.segmentTitle)}
      </div>
      <h1 className="mt-2 text-2xl font-medium leading-snug tracking-[-0.02em] text-ink">{item.label}</h1>

      <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-zinc-500">
        <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700">
          <StatusIcon status={status} />
          {STATUS_META[status].label}
        </span>
        {result?.origin === "user" ? (
          <>
            <Dot />
            <span className="inline-flex items-center gap-1.5">
              <Pencil className="size-3" /> Set by you
            </span>
          </>
        ) : hasValue ? (
          <>
            <Dot />
            <AiFilled confidence={result.confidence} />
          </>
        ) : null}
        {item.required && (
          <>
            <Dot />
            <span>Required</span>
          </>
        )}
      </div>

      {item.hint && <p className="mt-5 text-sm leading-relaxed text-zinc-500">{item.hint}</p>}
      {result?.note && <Note status={status} note={result.note} />}

      <section className="mt-8">
        <SectionTitle>Answer</SectionTitle>
        <div className="mt-3 overflow-hidden rounded-xl border border-zinc-200 bg-white transition-colors has-[textarea:focus]:border-zinc-400">
          <ValueEditor {...props} />
          <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 bg-canvas px-4 py-2.5">
            {canConfirm && (
              <Button size="xs" onClick={props.onConfirm}>
                <Check /> Confirm
              </Button>
            )}
            {props.onRevert && (
              <Button size="xs" variant="ghost" onClick={props.onRevert}>
                <Undo2 /> Back to AI answer
              </Button>
            )}
            <span className="ml-auto py-1 text-xs text-zinc-400">Edits are locked: re-runs never overwrite them.</span>
          </div>
        </div>
      </section>

      <section className="mt-10">
        <SectionTitle count={result?.evidence.length ?? 0}>Evidence</SectionTitle>
        <EvidenceList {...props} />
      </section>

      {flags.length > 0 && (
        <section className="mt-10">
          <SectionTitle count={flags.length}>Flags on this item</SectionTitle>
          <ul className="mt-3 divide-y divide-zinc-100 border-y border-zinc-100">
            {flags.map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  onClick={() => props.onSelectFlag(f)}
                  className="group -mx-2 flex w-[calc(100%+1rem)] items-start gap-3 rounded-md px-2 py-3 text-left text-sm transition-colors hover:bg-zinc-50"
                >
                  <span className={cx("mt-[7px] size-1.5 shrink-0 rounded-full", FLAG_LEVEL_META[f.level].dot)} />
                  <span className="min-w-0 flex-1 leading-relaxed text-zinc-700">
                    <span className="mr-2 text-xs text-zinc-400">{FLAG_KIND_LABEL[f.kind]}</span>
                    {f.text}
                  </span>
                  <ArrowRight className="mt-1 size-3.5 shrink-0 text-zinc-300 transition-colors group-hover:text-ink" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

function SectionTitle({ children, count }: { children: ReactNode; count?: number }) {
  return (
    <h2 className="text-sm font-medium text-ink">
      {children}
      {count !== undefined && <span className="ml-1.5 font-normal tabular-nums text-zinc-400">{count}</span>}
    </h2>
  );
}

function Dot() {
  return <span className="text-zinc-300">·</span>;
}

function AiFilled({ confidence }: { confidence: number }) {
  const pct = Math.round(confidence * 100);
  return (
    <span className="inline-flex items-center gap-2" title={`Model confidence ${pct}%`}>
      <span className="inline-flex items-center gap-1.5">
        <span className="bg-ai-gradient size-1.5 rounded-full" />
        AI-filled
      </span>
      <span className="h-1 w-8 overflow-hidden rounded-full bg-zinc-200">
        <span className="bg-ai-gradient block h-full rounded-full" style={{ width: `${pct}%` }} />
      </span>
      <span className={cx("tabular-nums", pct < 60 && "text-accent-700")}>{pct}%</span>
    </span>
  );
}

function Note({ status, note }: { status: ItemStatus; note: string }) {
  const conflict = status === "conflict";
  return (
    <div
      className={cx(
        "mt-5 border-l-2 pl-4 text-sm leading-relaxed",
        conflict ? "rounded-r-lg border-accent-500 bg-accent-50/70 py-3 pr-4 text-zinc-700" : "py-1 text-zinc-600",
        status === "needs_human" && "border-sky-500",
        (status === "missing" || status === "filled") && "border-zinc-300",
      )}
    >
      {conflict && <span className="font-medium text-ink">Sources disagree. </span>}
      {note}
      {conflict && <span className="mt-1 block text-zinc-500">Pick the correct value below to resolve it.</span>}
    </div>
  );
}
