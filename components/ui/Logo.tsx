import Link from "next/link";
import { cx } from "@/lib/ui/meta";
import { ReonicWordmark } from "./ReonicWordmark";

/** Reonic's squircle tile (same superellipse corners as their mark), scaled to 64. */
const SQUIRCLE =
  "M32 0C44.33 0 50.49 0 55.02 2.77C57.55 4.33 59.67 6.45 61.23 8.98C64 13.51 64 19.67 64 32C64 44.32 64 50.48 61.23 55.01C59.67 57.54 57.55 59.67 55.02 61.22C50.49 63.99 44.33 64 32 64C19.68 64 13.52 63.99 8.99 61.22C6.46 59.67 4.33 57.54 2.78 55.01C0 50.49 0 44.33 0 32C0 19.68 0 13.51 2.77 8.98C4.33 6.45 6.45 4.33 8.98 2.77C13.51 0 19.67 0 32 0Z";

/**
 * Roof and check (the visit, the filled checklist) knocked out of an ink squircle, monochrome like
 * Reonic's own logo. Same drawing as app/icon.svg and design-system/logo/easysite-mark.svg.
 */
export function LogoMark({ className = "size-6", onDark = false }: { className?: string; onDark?: boolean }) {
  const tile = onDark ? "#fffdf7" : "#1b1d20";
  const glyph = onDark ? "#1b1d20" : "#fffdf7";
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path d={SQUIRCLE} fill={tile} />
      <path d="M14 30.5 32 15.5 50 30.5" fill="none" stroke={glyph} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M22.5 39 29.5 46 42.5 33" fill="none" stroke={glyph} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Mark, name and the "for Reonic" endorsement. `compact` keeps only the mark on phones, for headers
 * that also carry navigation.
 */
export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex shrink-0 items-center gap-2.5">
      <LogoMark />
      <span className={cx("text-[15px] font-medium tracking-[-0.02em] text-ink", compact && "hidden sm:inline")}>EasySite</span>
      <span className="hidden items-center gap-2 text-zinc-400 sm:flex">
        <span className="h-3.5 w-px bg-zinc-300" aria-hidden="true" />
        <span className="text-[12px]">for</span>
        <ReonicWordmark className="h-[11px] w-auto translate-y-[0.5px]" />
      </span>
    </span>
  );
}

/** The wordmark as a link to all visits. */
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" aria-label="EasySite for Reonic, all visits" className="shrink-0 rounded-md">
      <Wordmark compact={compact} />
    </Link>
  );
}
