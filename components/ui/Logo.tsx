import Link from "next/link";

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

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5 rounded-md">
      <LogoMark />
      <span className="text-[15px] font-medium tracking-[-0.01em] text-ink">Site Visit Copilot</span>
      <span className="hidden text-[13px] text-zinc-400 sm:inline">for Reonic</span>
    </Link>
  );
}
