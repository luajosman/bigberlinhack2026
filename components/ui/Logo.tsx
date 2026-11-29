import Link from "next/link";
import { cx } from "@/lib/ui/meta";

/** Roof and check (the visit, the filled checklist) knocked out of an ink tile, in Reonic's monochrome style. Same drawing as app/icon.svg. */
export function LogoMark({ className = "size-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="15" fill="#1b1d20" />
      <path d="M14 30.5 32 15.5 50 30.5" fill="none" stroke="#fdfdfb" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M22.5 39 29.5 46 42.5 33" fill="none" stroke="#fdfdfb" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Mark, name and "for Reonic". `compact` keeps only the mark on phones, for headers that also carry navigation. */
export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex shrink-0 items-center gap-2.5">
      <LogoMark />
      <span className={cx("text-[15px] font-medium tracking-[-0.01em] text-ink", compact && "hidden sm:inline")}>
        EasySite
      </span>
      <span className="hidden text-[13px] text-zinc-400 sm:inline">for Reonic</span>
    </span>
  );
}

/** The wordmark as a link to all visits. */
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" aria-label="EasySite, all visits" className="shrink-0 rounded-md">
      <Wordmark compact={compact} />
    </Link>
  );
}
