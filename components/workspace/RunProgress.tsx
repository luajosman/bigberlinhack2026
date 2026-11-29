import { Circle, CircleCheck, LoaderCircle, TriangleExclamationPoint, X } from "lucide-react";
import { cx } from "@/lib/ui/meta";

export type RunStage = "photos" | "sources" | "fuse" | "validate" | "flags" | "research";
export type RunState = {
  running: boolean;
  startedAt: number;
  stages: Partial<Record<RunStage, { status: "start" | "progress" | "done"; detail?: string }>>;
  error?: string;
  seconds?: number;
};

const STEPS: { stage: RunStage; label: string; sub: string }[] = [
  { stage: "photos", label: "Reading photos", sub: "Sort into slots, facts, quality" },
  { stage: "sources", label: "Reading the conversation", sub: "Speakers, statements, verified quotes" },
  { stage: "fuse", label: "Cross-checking", sub: "Photos against conversation, per section" },
  { stage: "validate", label: "Validating", sub: "No evidence, no answer" },
  { stage: "flags", label: "Flagging", sub: "Rules, gaps, AI review" },
  { stage: "research", label: "Researching", sub: "Rules and subsidies on the web, cited (Tavily)" },
];

/** Live progress of a pipeline run, fed by the server-sent events of /api/visits/[id]/run. */
export function RunProgress({ run, onClose }: { run: RunState; onClose: () => void }) {
  const finished = !run.running;
  return (
    <div role="status" aria-live="polite" className="fixed bottom-20 right-6 z-40 w-[340px] rounded-2xl border border-zinc-200 bg-white p-4 shadow-xl">
      <div className="flex items-center justify-between">
        <div className="text-sm font-medium text-ink">
          {run.error ? "Run failed" : finished ? `Checklist filled in ${run.seconds?.toFixed(0) ?? "?"} s` : "Filling the checklist…"}
        </div>
        {finished && (
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-ink">
            <X className="size-4" />
          </button>
        )}
      </div>
      {run.error && <p className="mt-1 text-[13px] text-rose-700">{run.error}</p>}
      <ol className="mt-3 space-y-2.5">
        {STEPS.map(({ stage, label, sub }) => {
          const s = run.stages[stage];
          const done = s?.status === "done";
          const active = s && !done;
          return (
            <li key={stage} className="flex items-start gap-2.5">
              {done ? (
                <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" />
              ) : active ? (
                <LoaderCircle className="mt-0.5 size-4 shrink-0 animate-spin text-accent-500" />
              ) : run.error ? (
                <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0 text-zinc-300" />
              ) : (
                <Circle className="mt-0.5 size-4 shrink-0 text-zinc-300" />
              )}
              <div className="min-w-0">
                <div className={cx("text-[13px]", s ? "text-ink" : "text-zinc-400")}>
                  {label}
                  {s?.detail && <span className="ml-1.5 tabular-nums text-zinc-500">{s.detail}</span>}
                </div>
                <div className="text-xs text-zinc-400">{sub}</div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
