import { ArrowRight, Check, ChevronDown, MessageSquare, Send } from "lucide-react";
import { useState } from "react";
import type { Flag } from "@/lib/types";
import { FLAG_KIND_LABEL, FLAG_LEVEL_META, FLAG_ORIGIN_LABEL } from "@/lib/ui/meta";

export type FlagState = "open" | "resolved" | "acknowledged";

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
  const open = flags.filter((f) => stateOf(f) === "open");
  const closed = flags.filter((f) => stateOf(f) !== "open");
  const order = { high: 0, medium: 1, low: 2 } as const;
  open.sort((a, b) => order[a.level] - order[b.level]);

  return (
    <div className="space-y-2.5 p-3">
      {open.length === 0 && (
        <div className="rounded-lg bg-emerald-50 px-4 py-6 text-center text-sm text-emerald-800">All flags are resolved or acknowledged.</div>
      )}
      {open.map((f) => (
        <FlagCard key={f.id} flag={f} active={f.id === activeFlagId} onSelect={() => onSelect(f)} onAcknowledge={() => onAcknowledge(f)} />
      ))}
      {closed.length > 0 && (
        <div className="pt-2">
          <button
            onClick={() => setShowClosed((s) => !s)}
            className="flex items-center gap-1 px-1 text-xs font-medium text-slate-500 hover:text-slate-700"
          >
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showClosed ? "" : "-rotate-90"}`} />
            Resolved & acknowledged · {closed.length}
          </button>
          {showClosed && (
            <div className="mt-2 space-y-2">
              {closed.map((f) => (
                <button
                  key={f.id}
                  onClick={() => onSelect(f)}
                  className="flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left text-xs text-slate-500 hover:bg-slate-100"
                >
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  <span>
                    <span className="line-through decoration-slate-300">{f.text}</span>
                    <span className="ml-1.5 font-medium text-slate-400">{stateOf(f) === "resolved" ? "resolved" : "acknowledged"}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function FlagCard({ flag, active, onSelect, onAcknowledge }: { flag: Flag; active: boolean; onSelect: () => void; onAcknowledge: () => void }) {
  const [asking, setAsking] = useState(false);
  const [copied, setCopied] = useState(false);
  const level = FLAG_LEVEL_META[flag.level];
  return (
    <div
      className={`relative overflow-hidden rounded-xl border bg-white shadow-sm transition-colors ${
        active ? "border-brand-500 ring-2 ring-brand-100" : "border-slate-200"
      }`}
    >
      <span className={`absolute inset-y-0 left-0 w-1 ${level.bar}`} />
      <div className="py-3 pl-4 pr-3">
        <div className="flex items-center gap-1.5 text-[11px]">
          <span className={`rounded px-1.5 py-0.5 font-semibold ring-1 ${level.chip}`}>{level.label}</span>
          <span className="font-medium text-slate-500">{FLAG_KIND_LABEL[flag.kind]}</span>
          <span className="ml-auto text-slate-400">{FLAG_ORIGIN_LABEL[flag.origin]}</span>
        </div>
        <button onClick={onSelect} className="mt-1.5 block text-left text-sm font-medium leading-snug text-slate-900 hover:text-brand-700">
          {flag.text}
        </button>
        {flag.suggestedAction && (
          <p className="mt-1.5 flex gap-1.5 text-xs leading-relaxed text-slate-600">
            <ArrowRight className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
            {flag.suggestedAction}
          </p>
        )}
        {flag.sources && flag.sources.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {flag.sources.map((s) => (
              <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600 hover:underline">
                {s.title}
              </a>
            ))}
          </div>
        )}
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <button onClick={onSelect} className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-200">
            Go to item
          </button>
          {flag.askHomeowner && (
            <button
              onClick={() => setAsking((a) => !a)}
              className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-2 py-1 text-[11px] font-medium text-brand-700 hover:bg-brand-100"
            >
              <MessageSquare className="h-3 w-3" /> Ask homeowner
            </button>
          )}
          {(flag.kind === "overlooked" || flag.kind === "quality") && (
            <button onClick={onAcknowledge} className="rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100">
              Acknowledge
            </button>
          )}
        </div>
        {asking && flag.askHomeowner && (
          <div className="mt-2.5 rounded-lg bg-slate-50 p-2.5">
            <p className="text-xs leading-relaxed text-slate-700">{flag.askHomeowner}</p>
            <div className="mt-2 flex gap-1.5">
              <button
                onClick={() => {
                  void navigator.clipboard?.writeText(flag.askHomeowner ?? "");
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="rounded-md bg-white px-2 py-1 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
              >
                {copied ? "Copied" : "Copy"}
              </button>
              <button
                disabled
                title="SMS via Vonage is not connected yet"
                className="inline-flex cursor-not-allowed items-center gap-1 rounded-md bg-slate-200 px-2 py-1 text-[11px] font-medium text-slate-400"
              >
                <Send className="h-3 w-3" /> Send SMS
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
