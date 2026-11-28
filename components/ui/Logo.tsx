import Link from "next/link";
import { cx } from "@/lib/ui/meta";

/** Viewfinder corners (capture) around an orange dot (the AI accent). */
export function LogoMark({ className = "size-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="#18181b" />
      <path d="M7 11.5V8a1 1 0 0 1 1-1h3.5M17 12.5V16a1 1 0 0 1-1 1h-3.5" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="12" cy="12" r="1.9" fill="#e8692c" />
    </svg>
  );
}

/** Mark, name and "for Reonic". `compact` keeps only the mark on phones, for headers that also carry navigation. */
export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex shrink-0 items-center gap-2.5">
      <LogoMark />
      <span className={cx("text-[15px] font-medium tracking-[-0.01em] text-ink", compact && "hidden sm:inline")}>Site Visit Copilot</span>
      <span className="hidden text-[13px] text-zinc-400 sm:inline">for Reonic</span>
    </span>
  );
}

/** The wordmark as a link to all visits. */
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" aria-label="Site Visit Copilot, all visits" className="shrink-0 rounded-md">
      <Wordmark compact={compact} />
    </Link>
  );
}
