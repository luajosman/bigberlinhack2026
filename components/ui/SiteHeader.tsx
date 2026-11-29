import Link from "next/link";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { cx } from "@/lib/ui/meta";
import { Logo } from "./Logo";

export type SiteSection = "visits" | "insights" | "eval";

const SECTIONS: { id: SiteSection; href: string; label: string }[] = [
  { id: "visits", href: "/", label: "Visits" },
  { id: "insights", href: "/insights", label: "Insights" },
  { id: "eval", href: "/eval", label: "Eval" },
];

/**
 * Top bar of the overview pages: logo, the three sections with the current one marked, sign out.
 * The visit workspace and the live copilot keep their own focused headers.
 */
export function SiteHeader({ current, tagline }: { current: SiteSection; tagline?: string }) {
  return (
    <header className="sticky top-0 z-30 border-b border-transparent bg-canvas/85 backdrop-blur supports-[backdrop-filter]:bg-canvas/70">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
      <Logo compact />
      <div className="flex min-w-0 items-center gap-1 sm:gap-2">
        {tagline && <span className="mr-3 hidden text-[13px] text-zinc-500 lg:block">{tagline}</span>}
        <nav aria-label="Sections" className="flex items-center gap-0.5">
          {SECTIONS.map((s) => {
            const active = s.id === current;
            return (
              <Link
                key={s.id}
                href={s.href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "rounded-full px-3 py-1 text-[13px] transition-colors",
                  active ? "bg-zinc-100 font-medium text-ink" : "text-zinc-500 hover:bg-zinc-100 hover:text-ink",
                )}
              >
                {s.label}
              </Link>
            );
          })}
        </nav>
        <span className="mx-1 h-4 w-px bg-zinc-200" aria-hidden="true" />
        <SignOutButton />
      </div>
      </div>
    </header>
  );
}
