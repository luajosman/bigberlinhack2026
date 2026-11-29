"use client";

import { CircleHelp, Flag as FlagIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { StatusIcon } from "@/components/ui/StatusIcon";
import { cx } from "@/lib/ui/meta";

const STATUSES: { icon: ReactNode; label: string; text: string }[] = [
  { icon: <StatusIcon status="filled" />, label: "AI suggestion", text: "filled by the AI, not checked yet" },
  { icon: <StatusIcon status="filled" accepted />, label: "Accepted", text: "checked by you, kept on re-runs" },
  { icon: <StatusIcon status="missing" />, label: "Missing", text: "not in the photos or the conversation" },
  { icon: <StatusIcon status="conflict" />, label: "Conflict", text: "the sources disagree" },
  { icon: <StatusIcon status="needs_human" />, label: "Needs review", text: "left for a person to decide" },
  {
    icon: <FlagIcon className="size-3.5 shrink-0 text-accent-500" aria-hidden="true" />,
    label: "Follow-up",
    text: "to ask the homeowner",
  },
];

const SHORTCUTS: { keys: string[]; text: string }[] = [
  { keys: ["J", "K"], text: "Next and previous item" },
  { keys: ["A"], text: "Accept and go to the next" },
  { keys: ["E"], text: "Edit the answer" },
  { keys: ["F"], text: "Mark for follow-up" },
];

/** The "?" next to the checklist filter: what the status icons mean, and the review shortcuts. */
export function ReviewHelp() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="What the icons and shortcuts mean"
        title="What the icons and shortcuts mean"
        className={cx(
          "flex size-8 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-ink",
          open && "bg-zinc-100 text-ink",
        )}
      >
        <CircleHelp className="size-4" strokeWidth={1.75} />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Legend"
          className="absolute right-0 top-full z-40 mt-2 w-72 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xl lg:left-0 lg:right-auto"
        >
          <h3 className="text-xs font-medium text-zinc-500">Status</h3>
          <ul className="mt-2 space-y-2">
            {STATUSES.map((s) => (
              <li key={s.label} className="flex items-start gap-2.5 text-[13px] leading-snug">
                <span className="flex size-4 shrink-0 items-center justify-center pt-px">{s.icon}</span>
                <span className="min-w-0 text-zinc-600">
                  <span className="font-medium text-ink">{s.label}</span> · {s.text}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-4 hidden border-t border-zinc-100 pt-3 pointer-fine:block">
            <h3 className="text-xs font-medium text-zinc-500">Shortcuts</h3>
            <ul className="mt-2 space-y-1.5">
              {SHORTCUTS.map((s) => (
                <li key={s.text} className="flex items-center gap-2.5 text-[13px] text-zinc-600">
                  <span className="flex w-10 shrink-0 gap-1">
                    {s.keys.map((k) => (
                      <kbd key={k} className="rounded border border-zinc-300 px-1 font-sans text-[11px] font-medium leading-4 text-zinc-600">
                        {k}
                      </kbd>
                    ))}
                  </span>
                  {s.text}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
