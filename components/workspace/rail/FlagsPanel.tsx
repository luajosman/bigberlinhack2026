import { ArrowUpRight, Check, ChevronRight, CircleCheck, Copy, MessageSquare, Send } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/Button";
import type { Flag } from "@/lib/types";
import { FLAG_KIND_LABEL, FLAG_LEVEL_META, FLAG_ORIGIN_LABEL, cx } from "@/lib/ui/meta";

export type FlagState = "open" | "resolved" | "acknowledged";

const LEVEL_ORDER = { high: 0, medium: 1, low: 2 } as const;

type CopyState = "idle" | "copied" | "failed";

export function FlagsPanel({
  flags,
  stateOf,
  activeFlagId,
  onSelect,
  onAcknowledge,
}: {
  flags: Flag[];
  stateOf: (f: Flag) => FlagState;
  activeFlagId: string | null;
  onSelect: (f: Flag) => void;
  onAcknowledge: (f: Flag) => void;
}) {
  const [showClosed, setShowClosed] = useState(false);
  const open = flags.filter((f) => stateOf(f) === "open").sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
  const closed = flags.filter((f) => stateOf(f) !== "open");

  return (
    <div>
      {open.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <CircleCheck className="mx-auto size-5 text-emerald-600" strokeWidth={1.75} />
          <p className="mt-2 text-sm text-zinc-600">All flags are resolved or acknowledged.</p>
        </div>
      ) : (
        <ul className="divide-y divide-zinc-200/70">
          {open.map((f) => (
            <FlagRow key={f.id} flag={f} active={f.id === activeFlagId} onSelect={() => onSelect(f)} onAcknowledge={() => onAcknowledge(f)} />
          ))}
        </ul>
      )}

      {closed.length > 0 && (
        <div className="border-t border-zinc-200/70 px-3 py-3">
          <button
            type="button"
            aria-expanded={showClosed}
            onClick={() => setShowClosed((s) => !s)}
            className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-zinc-500 transition-colors hover:text-ink"
          >
            <ChevronRight className={cx("size-3.5 transition-transform", showClosed && "rotate-90")} />
            Resolved &amp; acknowledged
            <span className="tabular-nums text-zinc-500">{closed.length}</span>
          </button>
          {showClosed && (
            <ul className="mt-1 space-y-px">
              {closed.map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(f)}
                    className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-xs leading-relaxed text-zinc-500 transition-colors hover:bg-zinc-100"
                  >
                    <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                    <span>
                      <span className="line-through decoration-zinc-300">{f.text}</span>
                      <span className="ml-1.5 text-zinc-500">{stateOf(f)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function FlagRow({ flag, active, onSelect, onAcknowledge }: { flag: Flag; active: boolean; onSelect: () => void; onAcknowledge: () => void }) {
  const [asking, setAsking] = useState(false);
  const [copied, setCopied] = useState<CopyState>("idle");
  const level = FLAG_LEVEL_META[flag.level];

  return (
    <li className={cx("relative px-5 py-4 transition-colors", active && "bg-white")}>
      {active && <span className="absolute inset-y-0 left-0 w-0.5 bg-ink" />}

      <div className="flex items-center gap-1.5 text-xs">
        <span className={cx("size-1.5 rounded-full", level.dot)} />
        <span className={cx("font-medium", level.text)}>{level.label}</span>
        <span className="text-zinc-300">·</span>
        <span className="text-zinc-500">{FLAG_KIND_LABEL[flag.kind]}</span>
        <span className="ml-auto text-zinc-500">{FLAG_ORIGIN_LABEL[flag.origin]}</span>
      </div>

      <button
        type="button"
        onClick={onSelect}
        className="mt-2 block rounded text-left text-sm font-medium leading-snug text-ink decoration-zinc-300 underline-offset-2 hover:underline"
      >
        {flag.text}
      </button>
      {flag.suggestedAction && <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-600">{flag.suggestedAction}</p>}

      {flag.research && flag.research.points.length > 0 && (
        <details className="group/why mt-2 rounded-lg border border-zinc-200 bg-white">
          <summary className="flex cursor-pointer list-none items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-ink [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-3.5 shrink-0 transition-transform group-open/why:rotate-90" />
            Why it matters · {flag.research.points.length} point{flag.research.points.length === 1 ? "" : "s"} from web research
          </summary>
          <ul className="space-y-1 px-3 pb-2">
            {flag.research.points.map((p, i) => (
              <li key={i} className="text-[13px] leading-relaxed text-zinc-600">
                {p}
              </li>
            ))}
          </ul>
        </details>
      )}

      {flag.sources && flag.sources.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
          {flag.sources.map((s) => (
            <a
              key={s.url}
              href={s.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 rounded text-xs text-zinc-500 underline decoration-zinc-300 underline-offset-2 hover:text-ink"
            >
              {s.title}
              <ArrowUpRight className="size-3" />
            </a>
          ))}
        </div>
      )}

      <div className="-ml-2 mt-2.5 flex flex-wrap items-center gap-0.5">
        <TextAction onClick={onSelect}>Go to item</TextAction>
        {flag.askHomeowner && (
          <TextAction onClick={() => setAsking((a) => !a)} aria-expanded={asking}>
            <MessageSquare className="size-3.5" /> Ask homeowner
          </TextAction>
        )}
        {(flag.kind === "overlooked" || flag.kind === "quality") && <TextAction onClick={onAcknowledge}>Acknowledge</TextAction>}
      </div>

      {asking && flag.askHomeowner && (
        <div className="mt-2 rounded-lg border border-zinc-200 bg-white p-3">
          <p className="text-[13px] leading-relaxed text-zinc-700">{flag.askHomeowner}</p>
          <div className="mt-3 flex gap-2">
            <Button
              size="xs"
              variant="secondary"
              onClick={() => {
                const done = (state: CopyState) => {
                  setCopied(state);
                  setTimeout(() => setCopied("idle"), 1500);
                };
                if (!navigator.clipboard) return done("failed");
                navigator.clipboard.writeText(flag.askHomeowner ?? "").then(
                  () => done("copied"),
                  () => done("failed"),
                );
              }}
            >
              {copied === "copied" ? <Check /> : <Copy />}
              {copied === "copied" ? "Copied" : copied === "failed" ? "Copy blocked" : "Copy"}
            </Button>
            <Button size="xs" variant="secondary" disabled title="SMS via Vonage is not connected yet">
              <Send /> Send SMS
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

function TextAction({ className, ...rest }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cx(
        "inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-200/50 hover:text-ink",
        className,
      )}
      {...rest}
    />
  );
}
