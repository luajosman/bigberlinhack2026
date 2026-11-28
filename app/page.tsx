import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { NewVisitForm } from "@/components/home/NewVisitForm";
import { StoredVisits } from "@/components/home/StoredVisits";
import { ButtonLink } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";
import { demoChecklist, demoVisit } from "@/lib/demo/fixture";
import { formatDate } from "@/lib/ui/meta";

const STAGES = [
  { title: "Compile checklist", text: "Any checklist built from Reonic's blocks." },
  { title: "Read photos", text: "Sort into slots, extract facts with boxes, check quality." },
  { title: "Read conversation", text: "Claims with verified quotes and speakers." },
  { title: "Cross-check", text: "Photo against conversation, per checklist segment." },
  { title: "Validate", text: "No evidence, no answer." },
  { title: "Flag", text: "Domain rules, coverage gaps, AI review." },
];

export default function Home() {
  const segments = demoVisit.sources.reduce((n, s) => n + s.segments.length, 0);
  const fields = demoChecklist.filter((i) => i.type !== "title" && i.type !== "description").length;
  const stats = [`${demoVisit.photos.length} photos`, `${segments} segments`, `${fields} fields`, `${demoVisit.flags.length} flags`];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <div className="flex items-center gap-4">
          <span className="hidden text-[13px] text-zinc-500 md:block">Reonic track · Big Berlin Hack 2026</span>
          <Link href="/insights" className="text-[13px] text-zinc-500 hover:text-ink">
            Insights
          </Link>
          <Link href="/eval" className="text-[13px] text-zinc-500 hover:text-ink">
            Eval
          </Link>
          <SignOutButton />
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6">
        <section className="pb-16 pt-14 sm:pb-24 sm:pt-24">
          <h1 className="max-w-3xl text-[40px] font-normal leading-[1.06] tracking-[-0.035em] text-ink sm:text-[58px]">
            From site-visit photos to a <span className="text-ai-gradient">filled-out checklist</span>.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-zinc-600">
            Drop in the photos and the conversation. The copilot sorts the photos, fills every field with evidence, and flags
            what&apos;s missing, contradictory or easy to overlook.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-2">
            <ButtonLink href="/visits/demo">
              Open demo visit <ArrowUpRight />
            </ButtonLink>
            <ButtonLink href="#how-it-works" variant="ghost">
              How it works
            </ButtonLink>
          </div>
        </section>

        <section aria-labelledby="visits-heading">
          <div className="flex items-baseline justify-between border-b border-zinc-200 pb-3">
            <h2 id="visits-heading" className="text-sm font-medium text-ink">
              Site visits
            </h2>
            <span className="text-[13px] text-zinc-500">Demo + stored visits</span>
          </div>
          <ul className="divide-y divide-zinc-200 border-b border-zinc-200">
            <li>
              <Link
                href="/visits/demo"
                className="group -mx-3 grid gap-x-8 gap-y-2 rounded-xl px-3 py-5 transition-colors hover:bg-zinc-100/60 md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-center"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[15px] font-medium text-ink">{demoVisit.title}</span>
                    <span className="rounded-full border border-zinc-200 bg-white px-2 py-px text-[11px] text-zinc-500">Demo</span>
                  </div>
                  <p className="mt-0.5 text-sm text-zinc-500">Hand-written sample for the UI · no pipeline</p>
                </div>
                <p className="text-[13px] tabular-nums text-zinc-500">{stats.join(" · ")}</p>
                <div className="flex items-center gap-4 text-[13px] text-zinc-500">
                  <span className="tabular-nums">{formatDate(demoVisit.createdAt)}</span>
                  <ArrowRight className="size-4 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
                </div>
              </Link>
            </li>
            <Suspense fallback={null}>
              <StoredVisits />
            </Suspense>
          </ul>
          <div className="border-b border-zinc-200">
            <h3 className="pt-6 text-sm font-medium text-ink">New site visit</h3>
            <p className="mt-0.5 text-sm text-zinc-500">Upload the photos and the conversation. The checklist fills itself when the visit opens.</p>
            <NewVisitForm />
          </div>
        </section>

        <section id="how-it-works" aria-labelledby="how-heading" className="scroll-mt-8 py-20 sm:py-28">
          <h2 id="how-heading" className="text-sm font-medium text-ink">
            How it works
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            Six stages. Every answer points back to a photo or a quote.{" "}
            <Link href="/eval" className="text-ink underline decoration-zinc-300 underline-offset-4 hover:decoration-ink">
              See how we test it
            </Link>
          </p>
          <ol className="mt-10 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {STAGES.map((s, i) => (
              <li key={s.title} className="border-t border-zinc-200 pt-4">
                <span className="font-mono text-xs tabular-nums text-zinc-400">{String(i).padStart(2, "0")}</span>
                <h3 className="mt-3 text-[15px] font-medium text-ink">{s.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-zinc-500">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>
    </div>
  );
}
