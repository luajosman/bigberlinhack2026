import { ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";

export const metadata: Metadata = {
  title: "Not found · Site Visit Copilot",
};

/**
 * 404 for unknown URLs and for visits that don't exist (notFound() in /visits/[id]).
 * Shipped with every route, so it stays a Server Component with plain links.
 */
export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center px-4 sm:px-6">
        <Logo />
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 pb-24 sm:px-6">
        <EmptyFrame />
        <p className="mt-8 font-mono text-xs tabular-nums text-zinc-400">404</p>
        <h1 className="mt-3 text-[40px] font-normal leading-[1.06] tracking-[-0.035em] text-ink sm:text-[52px]">Nothing in frame.</h1>
        <p className="mt-4 max-w-md text-lg leading-relaxed text-zinc-600">
          This page doesn&apos;t exist. The link may be outdated, or the visit was removed.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-2">
          <ButtonLink href="/">Back to site visits</ButtonLink>
          <ButtonLink href="/visits/demo" variant="ghost">
            Open demo visit <ArrowUpRight />
          </ButtonLink>
        </div>
      </main>
    </div>
  );
}

/** The logo's viewfinder with nothing in it: four corners, no subject. */
function EmptyFrame() {
  return (
    <svg
      viewBox="0 0 64 64"
      className="size-14 text-zinc-300"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
    >
      <path d="M6 20V10a4 4 0 0 1 4-4h10M44 6h10a4 4 0 0 1 4 4v10M58 44v10a4 4 0 0 1-4 4H44M20 58H10a4 4 0 0 1-4-4V44" />
    </svg>
  );
}
