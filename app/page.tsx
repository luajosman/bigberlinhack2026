import Link from "next/link";
import { Suspense } from "react";
import { HeroCard } from "@/components/home/HeroCard";
import { HomeActions } from "@/components/home/HomeActions";
import { VisitList } from "@/components/home/VisitList";
import { SiteHeader } from "@/components/ui/SiteHeader";

const STAGES = [
  { title: "Compile checklist", text: "Any checklist built from Reonic's blocks." },
  { title: "Read photos", text: "Sort into slots, extract facts with boxes, check quality." },
  { title: "Read conversation", text: "Claims with verified quotes and speakers." },
  { title: "Cross-check", text: "Photo against conversation, per checklist segment." },
  { title: "Validate", text: "No evidence, no answer." },
  { title: "Flag", text: "Domain rules, coverage gaps, AI review." },
];

/**
 * Home: the visits first, with where each review stands, then how it works.
 * Everyone here is signed in, so the work comes before the pitch.
 */
export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader current="visits" tagline="Reonic track · Big Berlin Hack 2026" />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6">
        <section className="pb-10 pt-10 sm:pt-14">
          <h1 className="text-[34px] font-normal leading-tight tracking-[-0.02em] text-ink sm:text-[44px]">Site visits</h1>
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-zinc-600">
            From site-visit photos to a <span className="text-ai-gradient font-medium">filled-out checklist</span>. Open a visit to review what
            the copilot filled in; every answer shows the photo or quote behind it.
          </p>
          <div className="mt-6">
            <HomeActions />
          </div>
        </section>

        <Suspense fallback={<p className="border-t border-zinc-200 py-8 text-sm text-zinc-500">Loading visits…</p>}>
          <VisitList />
        </Suspense>

        <section
          id="how-it-works"
          aria-labelledby="how-heading"
          className="grid scroll-mt-20 gap-12 py-20 sm:py-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] lg:items-start lg:gap-16"
        >
          <div className="min-w-0">
            <h2 id="how-heading" className="text-sm font-medium text-ink">
              How it works
            </h2>
            <p className="mt-1 text-sm text-zinc-500">
              Six stages. Every answer points back to a photo or a quote.{" "}
              <Link href="/eval" className="text-ink underline decoration-zinc-300 underline-offset-4 hover:decoration-ink">
                See how we test it
              </Link>
            </p>
            <ol className="mt-10 grid gap-x-10 gap-y-10 sm:grid-cols-2">
              {STAGES.map((s, i) => (
                <li key={s.title} className="border-t border-zinc-200 pt-4">
                  <span className="font-mono text-xs tabular-nums text-zinc-500">{String(i).padStart(2, "0")}</span>
                  <h3 className="mt-3 text-[15px] font-medium text-ink">{s.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-zinc-500">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
          <HeroCard />
        </section>
      </main>
    </div>
  );
}
