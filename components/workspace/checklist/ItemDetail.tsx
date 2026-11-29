import { ArrowRight, Check, CheckCheck, Flag as FlagIcon, Pencil, Undo2 } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Kbd, StatusIcon } from "@/components/ui/StatusIcon";
import type { Flag, ItemResult, ItemSpec, ItemStatus, ItemValue, PhotoObservation, Source } from "@/lib/types";
import { FLAG_KIND_LABEL, FLAG_LEVEL_META, STATUS_META, cx, isEmptyValue, reviewStateOf, shortSegmentTitle } from "@/lib/ui/meta";
import type { UiPhoto } from "../photos/PhotoView";
import { EvidenceList } from "./EvidenceList";
import { ValueDisplay, ValueEditor } from "./ValueEditor";

export type ItemDetailProps = {
  item: ItemSpec;
  result?: ItemResult;
  photos: UiPhoto[];
  observations: Record<string, PhotoObservation>;
  sources: Source[];
  flags: Flag[];
  onChange: (value: ItemValue) => void;
  onRevert: (() => void) | null;
  onOpenPhoto: (photoId: string, factKey?: string) => void;
  onShowSegment: (segmentId: string) => void;
  onSelectFlag: (flag: Flag) => void;
  /** marked by the reviewer for a follow-up with the homeowner */
  followUp: boolean;
  onToggleFollowUp: () => void;
  /** source number (1-based) currently highlighted here and in the transcript */
  activeEvidence: number | null;
  onHoverEvidence: (n: number | null) => void;
  /** false while a dialog is open, so A/E/F don't act behind it */
  shortcutsEnabled: boolean;
  /** accept this answer and move to the next item that still needs review */
  onAcceptNext: () => void;
  /** move to the next item that still needs review; null when nothing else is left */
  onNext: (() => void) | null;
  /** confident AI suggestions in this section that can be accepted together (2 or more) */
  sectionSuggestions: { section: string; count: number; threshold: number } | null;
  onAcceptSection: () => void;
};

export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

export function ItemDetail(props: ItemDetailProps) {
  const { item, result, flags, followUp, onToggleFollowUp, shortcutsEnabled } = props;
  const status = result?.status ?? "missing";
  const review = reviewStateOf(result);
  const hasValue = !!result && !isEmptyValue(result.value);
  const canAccept = hasValue && result?.origin !== "user";
  const isSignature = item.type === "signature";

  // Open answers (nothing yet, conflict, needs a human) start as a form; answers start read-only.
  // Signatures always render through the editor, which shows the "signed on site" placeholder.
  const [editing, setEditing] = useState(() => isSignature || !hasValue || status !== "filled");
  const [editRequested, setEditRequested] = useState(false);
  const startEdit = () => {
    setEditRequested(true);
    setEditing(true);
  };

  useEffect(() => {
    if (!shortcutsEnabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      const key = e.key.toLowerCase();
      if (key === "a" && canAccept) {
        e.preventDefault();
        props.onAcceptNext();
      } else if (key === "e" && !isSignature && !editing) {
        e.preventDefault();
        startEdit();
      } else if (key === "f") {
        e.preventDefault();
        onToggleFollowUp();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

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
          <StatusIcon status={status} accepted={review === "accepted"} />
          {review === "accepted" ? "Accepted" : review === "suggested" ? "AI suggestion" : STATUS_META[status].label}
        </span>
        {review === "suggested" && result && (
          <>
            <Dot />
            <Confidence value={result.confidence} />
          </>
        )}
        {review === "accepted" && (
          <>
            <Dot />
            <span>by you</span>
          </>
        )}
        {item.required && (
          <>
            <Dot />
            <span>Required</span>
          </>
        )}
        {followUp && (
          <>
            <Dot />
            <span className="inline-flex items-center gap-1 font-medium text-accent-600">
              <FlagIcon className="size-3" /> Follow-up
            </span>
          </>
        )}
      </div>

      {item.hint && <p className="mt-5 text-sm leading-relaxed text-zinc-500">{item.hint}</p>}
      {result?.note && <Note status={status} note={result.note} />}

      {props.sectionSuggestions && (
        <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-zinc-200 bg-canvas px-4 py-2.5 text-[13px] text-zinc-600">
          <CheckCheck className="size-4 shrink-0 text-emerald-600" />
          <span className="min-w-0 flex-1">
            <span className="font-medium text-ink">{props.sectionSuggestions.count} AI suggestions</span> in {props.sectionSuggestions.section} have{" "}
            {props.sectionSuggestions.threshold}% confidence or more.
          </span>
          <Button size="xs" variant="secondary" onClick={props.onAcceptSection}>
            Accept all {props.sectionSuggestions.count}
          </Button>
        </div>
      )}

      <section className="mt-8">
        <SectionTitle>Answer</SectionTitle>
        <div
          className={cx(
            "mt-3 overflow-hidden rounded-xl border bg-white transition-colors has-[textarea:focus]:border-zinc-400",
            review === "suggested" && !editing ? "border-accent-200" : "border-zinc-200",
          )}
        >
          {review === "suggested" && !editing && (
            <div className="flex items-center gap-2 border-b border-accent-100 bg-accent-50/60 px-4 py-2 text-xs text-zinc-600">
              <span className="bg-ai-gradient size-1.5 shrink-0 rounded-full" />
              Filled from the photos and the conversation. Check the sources below, then accept or edit.
            </div>
          )}

          {editing ? <ValueEditor {...props} autoFocus={editRequested} /> : <ValueDisplay {...props} />}

          <div className="flex flex-wrap items-center gap-1.5 border-t border-zinc-100 bg-canvas px-3 py-2.5">
            {canAccept && (
              <Button size="xs" onClick={props.onAcceptNext} title="Accept this answer and go to the next one to review">
                <Check /> Accept &amp; next <Kbd tone="dark">A</Kbd>
              </Button>
            )}
            {!isSignature && !editing && (
              <Button size="xs" variant="secondary" onClick={startEdit}>
                <Pencil /> Edit <Kbd>E</Kbd>
              </Button>
            )}
            {editing && !isSignature && (editRequested || review === "accepted") && (
              <Button size="xs" variant="secondary" onClick={() => setEditing(false)}>
                Done
              </Button>
            )}
            <Button
              size="xs"
              variant={followUp ? "secondary" : "ghost"}
              onClick={onToggleFollowUp}
              aria-pressed={followUp}
              className={cx(followUp && "border-accent-200 text-accent-700 hover:border-accent-400")}
            >
              <FlagIcon /> {followUp ? "Marked for follow-up" : "Follow up"} <Kbd>F</Kbd>
            </Button>
            {props.onRevert && (
              <Button size="xs" variant="ghost" onClick={props.onRevert}>
                <Undo2 /> Back to AI answer
              </Button>
            )}
            {props.onNext && (
              <Button size="xs" variant="ghost" onClick={props.onNext} className="ml-auto" title="Go to the next answer that still needs review">
                Next <ArrowRight />
              </Button>
            )}
          </div>
        </div>
        <p className="mt-2 px-1 text-xs text-zinc-500">{caption(review, status, isSignature)}</p>
      </section>

      <section className="mt-10">
        <SectionTitle count={result?.evidence.length ?? 0}>Sources</SectionTitle>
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

      <p className="mt-10 hidden text-xs text-zinc-400 pointer-fine:block">
        <kbd className="rounded border border-zinc-300 px-1 font-sans text-[10px] leading-4">J</kbd>{" "}
        <kbd className="rounded border border-zinc-300 px-1 font-sans text-[10px] leading-4">K</kbd> next and previous item
      </p>
    </article>
  );
}

function caption(review: ReturnType<typeof reviewStateOf>, status: ItemStatus, isSignature: boolean): string {
  if (isSignature) return "Signed on site, never filled automatically.";
  if (review === "accepted") return "Locked: re-runs never overwrite it.";
  if (review === "suggested") return "Nothing is final until you accept it.";
  if (status === "conflict") return "Pick the right answer, or accept the AI's pick.";
  return "Set it yourself, or mark it for follow-up.";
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

function Confidence({ value }: { value: number }) {
  const pct = Math.round(value * 100);
  return (
    <span className="inline-flex items-center gap-2" title={`Model confidence ${pct}%`}>
      <span className="h-1 w-8 overflow-hidden rounded-full bg-zinc-200">
        <span className="bg-ai-gradient block h-full rounded-full" style={{ width: `${pct}%` }} />
      </span>
      <span className={cx("tabular-nums", pct < 60 && "text-accent-700")}>{pct}% confidence</span>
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
