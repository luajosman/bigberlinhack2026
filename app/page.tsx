import { ArrowRight, Camera, FileText, Flag, Mic, Sparkles, Upload } from "lucide-react";
import Link from "next/link";
import { demoChecklist, demoVisit } from "@/lib/demo/fixture";

const STAGES = [
  { n: "0", title: "Compile checklist", text: "Any checklist built from Reonic's blocks" },
  { n: "1", title: "Read photos", text: "Sort into slots, extract facts with boxes, check quality" },
  { n: "2", title: "Read conversation", text: "Claims with verified quotes and speakers" },
  { n: "3", title: "Cross-check", text: "Photo vs. conversation, per checklist segment" },
  { n: "4", title: "Validate", text: "No evidence, no answer" },
  { n: "5", title: "Flag", text: "Domain rules, coverage gaps, AI review" },
];

export default function Home() {
  const openFlags = demoVisit.flags.length;
  const segments = demoVisit.sources.reduce((n, s) => n + s.segments.length, 0);
  const fields = demoChecklist.filter((i) => i.type !== "title" && i.type !== "description").length;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex h-16 items-center gap-2.5 px-6">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
          <Sparkles className="h-4 w-4" />
        </span>
        <span className="text-[15px] font-semibold text-slate-900">Site Visit Copilot</span>
        <span className="ml-auto text-xs text-slate-500">Reonic track · Big Berlin Hack 2026</span>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 pb-16 pt-10">
        <h1 className="max-w-2xl text-4xl font-semibold leading-tight tracking-tight text-slate-900">
          From site-visit photos to a <span className="text-brand-600">filled-out checklist</span>.
        </h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-slate-600">
          Drop in the photos and the conversation. The copilot sorts the photos, fills every field with evidence, and flags what&apos;s
          missing, contradictory or easy to overlook.
        </p>

        <div className="mt-10 grid gap-5 md:grid-cols-2">
          <Link
            href="/visits/demo"
            className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md"
          >
            <span className="text-xs font-semibold uppercase tracking-wider text-brand-600">Demo visit</span>
            <span className="mt-2 text-xl font-semibold text-slate-900">{demoVisit.title}</span>
            <span className="mt-1 text-sm text-slate-500">1970s detached house · PV, battery and heat pump</span>
            <div className="mt-5 flex flex-wrap gap-2 text-xs text-slate-600">
              <Stat icon={<Camera className="h-3.5 w-3.5" />} label={`${demoVisit.photos.length} photos`} />
              <Stat icon={<FileText className="h-3.5 w-3.5" />} label={`${segments} transcript segments`} />
              <Stat icon={<Sparkles className="h-3.5 w-3.5" />} label={`${fields} fields`} />
              <Stat icon={<Flag className="h-3.5 w-3.5" />} label={`${openFlags} flags`} />
            </div>
            <span className="mt-6 inline-flex items-center gap-1.5 self-start rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white group-hover:bg-brand-700">
              Open checklist <ArrowRight className="h-4 w-4" />
            </span>
          </Link>

          <div className="flex flex-col rounded-2xl border border-dashed border-slate-300 bg-white/60 p-6">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">New visit</span>
            <span className="mt-2 text-xl font-semibold text-slate-900">Upload a site visit</span>
            <div className="mt-5 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center">
              <Upload className="h-6 w-6 text-slate-400" />
              <p className="mt-2 text-sm text-slate-600">Photos, a transcript (.json / .txt) or a voice note</p>
              <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">
                <Mic className="h-3 w-3" /> or record live on site
              </p>
            </div>
            <p className="mt-3 text-xs text-slate-400">Available once the pipeline is connected.</p>
          </div>
        </div>

        <section className="mt-14">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">How it works</h2>
          <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {STAGES.map((s) => (
              <li key={s.n} className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">{s.n}</span>
                  <span className="text-sm font-semibold text-slate-900">{s.title}</span>
                </div>
                <p className="mt-1.5 text-sm text-slate-500">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>
    </div>
  );
}

function Stat({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1">
      {icon}
      {label}
    </span>
  );
}
