import { ArrowRight, Check, Copy, Download, Flag as FlagIcon, MessageSquare, Send, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import type { Flag, ItemSpec } from "@/lib/types";
import { cx } from "@/lib/ui/meta";

export type ReviewCounts = { accepted: number; suggested: number; open: number; total: number };

type Popover = "ask" | "export" | null;

/**
 * The end of a visit: how much of the checklist a person has accepted, what still needs the homeowner,
 * and the export for planning.
 */
export function ReviewBar({
  counts,
  openFlags,
  requiredOpen,
  questions,
  followUps,
  onShowFlags,
  onSelectItem,
  onToggleFollowUp,
  onExport,
}: {
  counts: ReviewCounts;
  openFlags: number;
  /** required items without an accepted answer */
  requiredOpen: number;
  /** open flags that come with a message for the homeowner */
  questions: Flag[];
  /** items the reviewer marked for a follow-up */
  followUps: ItemSpec[];
  onShowFlags: () => void;
  onSelectItem: (itemId: string) => void;
  onToggleFollowUp: (itemId: string) => void;
  onExport: () => void;
}) {
  const [popover, setPopover] = useState<Popover>(null);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!popover) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setPopover(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPopover(null);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [popover]);

  const toggle = (p: Exclude<Popover, null>) => setPopover((cur) => (cur === p ? null : p));
  const pct = (n: number) => (counts.total ? (n / counts.total) * 100 : 0);
  const asks = questions.length + followUps.length;
  const unresolved = counts.suggested > 0 || requiredOpen > 0 || openFlags > 0;

  const exportNow = () => {
    setPopover(null);
    onExport();
  };

  return (
    <footer ref={ref} className="sticky bottom-0 z-30 shrink-0 border-t border-zinc-200 bg-white">
      <div className="relative flex h-14 items-center gap-4 px-3 sm:px-4">
        <div
          className="flex min-w-0 items-center gap-3"
          title={`${counts.accepted} accepted · ${counts.suggested} AI suggestions · ${counts.open} unanswered`}
        >
          <div className="flex h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-zinc-200 sm:w-32" aria-hidden="true">
            <span className="h-full bg-ink transition-[width] duration-500" style={{ width: `${pct(counts.accepted)}%` }} />
            <span className="h-full bg-accent-400 transition-[width] duration-500" style={{ width: `${pct(counts.suggested)}%` }} />
          </div>
          <p className="truncate text-[13px] tabular-nums text-zinc-500">
            <span className="font-medium text-ink">{counts.accepted}</span>
            <span className="md:hidden"> / {counts.total}</span>
            <span className="hidden md:inline">
              {" "}
              accepted <Sep /> {counts.suggested} AI suggestion{counts.suggested === 1 ? "" : "s"} <Sep /> {counts.open} unanswered
            </span>
          </p>
        </div>

        <div className="hidden items-center gap-0.5 xl:flex">
          <span className="mr-1 h-4 w-px bg-zinc-200" />
          <BarLink onClick={onShowFlags} alert={openFlags > 0}>
            {openFlags} open flag{openFlags === 1 ? "" : "s"}
          </BarLink>
          <BarLink onClick={() => toggle("ask")} alert={followUps.length > 0}>
            {followUps.length} to follow up
          </BarLink>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => toggle("ask")} aria-expanded={popover === "ask"} aria-label="Questions for the homeowner">
            <MessageSquare />
            <span className="hidden sm:inline">Ask homeowner</span>
            {asks > 0 && <span className="text-xs tabular-nums text-accent-600">{asks}</span>}
          </Button>
          <Button
            size="sm"
            onClick={() => (unresolved ? toggle("export") : exportNow())}
            aria-expanded={popover === "export"}
            aria-label="Export for planning"
          >
            <Download />
            Export<span className="hidden sm:inline"> for planning</span>
          </Button>
        </div>

        {popover === "ask" && (
          <AskPopover
            questions={questions}
            followUps={followUps}
            onClose={() => setPopover(null)}
            onSelectItem={(id) => {
              setPopover(null);
              onSelectItem(id);
            }}
            onToggleFollowUp={onToggleFollowUp}
          />
        )}

        {popover === "export" && (
          <PopoverShell title="Ready for planning?" onClose={() => setPopover(null)}>
            <ul className="space-y-1.5 px-4 pt-3 text-sm text-zinc-700">
              {counts.suggested > 0 && (
                <Blocker tone="accent">
                  {counts.suggested} AI suggestion{counts.suggested === 1 ? "" : "s"} not accepted yet
                </Blocker>
              )}
              {requiredOpen > 0 && (
                <Blocker tone="zinc">
                  {requiredOpen} required item{requiredOpen === 1 ? "" : "s"} without an accepted answer
                </Blocker>
              )}
              {openFlags > 0 && (
                <Blocker tone="red">
                  {openFlags} open flag{openFlags === 1 ? "" : "s"}
                </Blocker>
              )}
            </ul>
            <p className="px-4 pb-1 pt-3 text-[13px] leading-relaxed text-zinc-500">
              Accepted answers are marked as checked by you. AI suggestions and open flags go out as they are, so the planner sees
              what is unresolved.
            </p>
            <div className="flex justify-end gap-2 px-4 pb-4 pt-3">
              <Button size="sm" variant="ghost" onClick={() => setPopover(null)}>
                Keep reviewing
              </Button>
              <Button size="sm" onClick={exportNow}>
                <Download /> Export anyway
              </Button>
            </div>
          </PopoverShell>
        )}
      </div>
    </footer>
  );
}

function AskPopover({
  questions,
  followUps,
  onClose,
  onSelectItem,
  onToggleFollowUp,
}: {
  questions: Flag[];
  followUps: ItemSpec[];
  onClose: () => void;
  onSelectItem: (itemId: string) => void;
  onToggleFollowUp: (itemId: string) => void;
}) {
  const all = [
    ...questions.map((q) => q.askHomeowner ?? ""),
    ...(followUps.length ? [`Still to clarify: ${followUps.map((i) => i.label).join("; ")}`] : []),
  ].join("\n\n");

  return (
    <PopoverShell title="Questions for the homeowner" onClose={onClose}>
      <div className="scroll-thin max-h-[50vh] overflow-y-auto">
        {questions.length === 0 && followUps.length === 0 && (
          <p className="px-4 py-6 text-center text-sm leading-relaxed text-zinc-500">
            Nothing to ask yet. Mark an answer with Follow up to collect it here.
          </p>
        )}

        {questions.length > 0 && (
          <ul className="divide-y divide-zinc-100">
            {questions.map((q) => (
              <li key={q.id} className="px-4 py-3">
                <p className="text-xs text-zinc-500">{q.text}</p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-700">{q.askHomeowner}</p>
                <CopyButton text={q.askHomeowner ?? ""} className="mt-2" />
              </li>
            ))}
          </ul>
        )}

        {followUps.length > 0 && (
          <section className={cx("px-4 py-3", questions.length > 0 && "border-t border-zinc-100")}>
            <h4 className="mb-1.5 text-xs font-medium text-zinc-500">Marked for follow-up</h4>
            <ul className="-mx-2 space-y-px">
              {followUps.map((item) => (
                <li key={item.id} className="group flex items-center gap-1 rounded-md hover:bg-zinc-50">
                  <button
                    type="button"
                    onClick={() => onSelectItem(item.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-zinc-700"
                  >
                    <FlagIcon className="size-3 shrink-0 text-accent-500" />
                    <span className="truncate">{item.label}</span>
                    <ArrowRight className="ml-auto size-3 shrink-0 text-zinc-300 group-hover:text-ink" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleFollowUp(item.id)}
                    aria-label={`Remove ${item.label} from follow-ups`}
                    className="mr-1 rounded p-1 text-zinc-500 hover:bg-zinc-200/60 hover:text-ink"
                  >
                    <X className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {(questions.length > 0 || followUps.length > 0) && (
        <div className="flex gap-2 border-t border-zinc-100 px-4 py-3">
          <CopyButton text={all} label="Copy all" />
          <Button size="xs" variant="secondary" disabled title="SMS via Vonage is not connected yet">
            <Send /> Send SMS
          </Button>
        </div>
      )}
    </PopoverShell>
  );
}

function PopoverShell({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div
      role="dialog"
      aria-label={title}
      className="absolute bottom-full right-3 mb-2 w-[400px] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
        <h3 className="text-sm font-medium text-ink">{title}</h3>
        <button type="button" onClick={onClose} aria-label="Close" className="-mr-1.5 rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 hover:text-ink">
          <X className="size-4" />
        </button>
      </div>
      {children}
    </div>
  );
}

function CopyButton({ text, label = "Copy", className }: { text: string; label?: string; className?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const done = (s: "copied" | "failed") => {
    setState(s);
    setTimeout(() => setState("idle"), 1500);
  };
  return (
    <Button
      size="xs"
      variant="secondary"
      className={className}
      onClick={() => {
        if (!navigator.clipboard) return done("failed");
        navigator.clipboard.writeText(text).then(
          () => done("copied"),
          () => done("failed"),
        );
      }}
    >
      {state === "copied" ? <Check /> : <Copy />}
      {state === "copied" ? "Copied" : state === "failed" ? "Copy blocked" : label}
    </Button>
  );
}

function Blocker({ tone, children }: { tone: "accent" | "zinc" | "red"; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      <span className={cx("size-1.5 shrink-0 rounded-full", tone === "accent" ? "bg-accent-500" : tone === "red" ? "bg-rose-600" : "bg-zinc-400")} />
      {children}
    </li>
  );
}

function BarLink({ onClick, alert, children }: { onClick: () => void; alert: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "rounded-md px-2 py-1 text-[13px] tabular-nums transition-colors hover:bg-zinc-100",
        alert ? "text-zinc-700 hover:text-ink" : "text-zinc-500",
      )}
    >
      {children}
    </button>
  );
}

function Sep() {
  return <span className="text-zinc-300">·</span>;
}
