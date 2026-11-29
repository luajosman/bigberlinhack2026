import { ArrowRight, ChevronRight, Mic } from "lucide-react";
import Link from "next/link";
import { cx, formatDate } from "@/lib/ui/meta";
import { listVisitSummaries, type VisitSummary } from "@/lib/visits/summary";

type ReviewStage = "unfilled" | "review" | "ready";

const STAGE: Record<ReviewStage, { label: string; className: string }> = {
  unfilled: { label: "Not filled yet", className: "bg-zinc-100 text-zinc-600" },
  review: { label: "Needs review", className: "bg-accent-50 text-accent-700" },
  ready: { label: "Ready for planning", className: "bg-emerald-50 text-emerald-700" },
};

const stageOf = (v: VisitSummary): ReviewStage => (!v.filled ? "unfilled" : v.total > 0 && v.accepted === v.total ? "ready" : "review");

/** The visits with where each review stands. Examples and eval test cases sit in their own folded group. */
export async function VisitList() {
  const { visits, examples } = await listVisitSummaries();

  return (
    <>
      <section aria-labelledby="visits-heading">
        <div className="flex items-baseline justify-between border-b border-zinc-200 pb-3">
          <h2 id="visits-heading" className="text-sm font-medium text-ink">
            Your visits <span className="ml-1 font-normal tabular-nums text-zinc-500">{visits.length}</span>
          </h2>
          <span className="hidden text-[13px] text-zinc-500 sm:block">Newest first</span>
        </div>
        {visits.length === 0 ? (
          <p className="border-b border-zinc-200 py-8 text-sm text-zinc-500">
            No visits yet. Upload the first one with New visit, or open the demo to see how a filled visit looks.
          </p>
        ) : (
          <ul className="divide-y divide-zinc-200 border-b border-zinc-200">
            {visits.map((v) => (
              <VisitRow key={v.id} v={v} />
            ))}
          </ul>
        )}
      </section>

      {examples.length > 0 && (
        <details className="group mt-8 border-b border-zinc-200">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-md pb-3 text-sm font-medium text-ink [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-4 text-zinc-500 transition-transform group-open:rotate-90" />
            Examples and test visits <span className="font-normal tabular-nums text-zinc-500">{examples.length}</span>
          </summary>
          <p className="pb-2 text-[13px] text-zinc-500">
            The sample visit is hand-written; the others are the test cases behind the{" "}
            <Link href="/eval" className="text-ink underline decoration-zinc-300 underline-offset-4 hover:decoration-ink">
              eval
            </Link>
            .
          </p>
          <ul className="divide-y divide-zinc-200 border-t border-zinc-200">
            {examples.map((v) => (
              <VisitRow key={v.id} v={v} />
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

function VisitRow({ v }: { v: VisitSummary }) {
  const stage = stageOf(v);
  const pct = (n: number) => (v.total ? (n / v.total) * 100 : 0);
  return (
    <li className="group/row relative -mx-3 rounded-xl px-3 transition-colors hover:bg-zinc-100/60">
      <div className="grid gap-x-8 gap-y-3 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,230px)_auto] md:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            {/* the title link covers the whole row; the live link sits above it */}
            <Link href={`/visits/${v.id}`} className="text-[15px] font-medium text-ink after:absolute after:inset-0 after:content-['']">
              {v.title}
            </Link>
            <span className={cx("rounded-full px-2 py-px text-[11px] font-medium", STAGE[stage].className)}>{STAGE[stage].label}</span>
          </div>
          <p className="mt-0.5 text-[13px] tabular-nums text-zinc-500">
            {v.photos} photo{v.photos === 1 ? "" : "s"} · {formatDate(v.createdAt)}
          </p>
        </div>

        {v.filled ? (
          <div className="min-w-0" title={`${v.accepted} accepted · ${v.suggested} AI suggestions · ${v.open} unanswered`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-1.5 w-full max-w-28 overflow-hidden rounded-full bg-zinc-200" aria-hidden="true">
                <span className="h-full bg-ink" style={{ width: `${pct(v.accepted)}%` }} />
                <span className="h-full bg-accent-400" style={{ width: `${pct(v.suggested)}%` }} />
              </div>
              <span className="shrink-0 text-[13px] tabular-nums text-zinc-600">
                <span className="font-medium text-ink">{v.accepted}</span>/{v.total} accepted
              </span>
            </div>
            <p className="mt-1 text-[12px] tabular-nums text-zinc-500">
              {v.flags === 0 ? "No open flags" : `${v.flags} open flag${v.flags === 1 ? "" : "s"}`}
              {v.highFlags > 0 && <span className="text-rose-700"> · {v.highFlags} high</span>}
            </p>
          </div>
        ) : (
          <p className="text-[13px] text-zinc-500">Fills itself when you open it</p>
        )}

        <div className="flex items-center gap-3">
          {v.stored && (
            <Link
              href={`/visits/${v.id}/live`}
              title="Open the voice copilot for this visit"
              className="relative z-10 inline-flex w-fit items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs text-zinc-600 ring-1 ring-zinc-200 hover:text-ink hover:ring-zinc-400"
            >
              <Mic className="size-3" /> Start live
            </Link>
          )}
          <ArrowRight className="ml-auto size-4 text-zinc-400 transition-transform group-hover/row:translate-x-0.5 group-hover/row:text-ink md:ml-0" />
        </div>
      </div>
    </li>
  );
}
