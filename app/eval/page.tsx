import { readFile } from "node:fs/promises";
import path from "node:path";
import { ArrowUpRight, CircleCheck, CircleX } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/ui/Logo";
import type { PhotoBenchmark } from "@/lib/eval/photos";
import type { CaseExpect, CaseScore } from "@/lib/eval/score";
import { cx, formatDate } from "@/lib/ui/meta";

type EvalResults = {
  evalRunId: string;
  createdAt: string;
  models: { vision?: string; reasoning?: string };
  photos?: PhotoBenchmark;
  cases?: { id: string; title: string; story: string; photos: number[]; transcript: string; seconds: number; visitId: string; score: CaseScore; expect: CaseExpect }[];
};

const pct = (x: number) => `${Math.round(x * 100)}%`;

export default function EvalPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <Link href="/" className="text-[13px] text-zinc-500 hover:text-ink">
          All visits
        </Link>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 sm:px-6">
        <Suspense fallback={<p className="py-16 text-sm text-zinc-500">Loading results…</p>}>
          <Results />
        </Suspense>
      </main>
    </div>
  );
}

async function Results() {
  let data: EvalResults;
  try {
    data = JSON.parse(await readFile(path.join(process.cwd(), "eval", "results", "latest.json"), "utf8"));
  } catch {
    return (
      <section className="py-16">
        <h1 className="text-3xl font-normal tracking-[-0.03em] text-ink">How we know it works</h1>
        <p className="mt-3 text-zinc-600">
          No results yet. Run <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[13px]">npm run eval</code>.
        </p>
      </section>
    );
  }

  const cases = data.cases ?? [];
  const sum = (f: (s: CaseScore) => number) => cases.reduce((n, c) => n + f(c.score), 0);
  const fields = { ok: sum((s) => s.fields.correct), total: sum((s) => s.fields.total) };
  const flags = { hit: sum((s) => s.flags.hit), total: sum((s) => s.flags.expected) };
  const hallucinated = sum((s) => s.hallucination.filledAnyway.length);
  const expectedMissing = sum((s) => s.hallucination.expectedMissing);
  const falseAlarms = sum((s) => s.flags.falseAlarms.length);
  const answers = sum((s) => s.evidence.answers);
  const badEvidence = sum((s) => s.evidence.invalidRefs + s.evidence.uncited);
  const p = data.photos;

  const metrics = [
    { label: "Field accuracy", value: fields.total ? pct(fields.ok / fields.total) : "–", sub: `${fields.ok} of ${fields.total} expected answers` },
    { label: "Invented answers", value: String(hallucinated), sub: `of ${expectedMissing} fields nobody talked about`, good: hallucinated === 0 },
    { label: "Answers with valid evidence", value: answers ? pct((answers - badEvidence) / answers) : "–", sub: `${answers} answers checked against photos and quotes`, good: badEvidence === 0 },
    { label: "Planted issues flagged", value: flags.total ? pct(flags.hit / flags.total) : "–", sub: `${flags.hit} of ${flags.total} · ${falseAlarms} false alarms` },
    ...(p
      ? [
          { label: "Photos in the right slot", value: pct(p.slotAccuracy), sub: `${p.photos} photos · ${pct(p.slotPrecision)} of assignments correct` },
          { label: "Bad photos caught", value: `${p.quality.detected}/${p.quality.expected}`, sub: `${p.quality.falseAlarms} false alarms on ${p.quality.cleanPhotos} clean photos` },
          { label: "Key facts read", value: `${p.facts.found}/${p.facts.expected}`, sub: "fuses, fibre cement, 3 x 35 A, meter readings …" },
        ]
      : []),
  ];

  return (
    <>
      <section className="pb-12 pt-12 sm:pt-16">
        <h1 className="text-[34px] font-normal leading-tight tracking-[-0.03em] text-ink sm:text-[44px]">How we know it works</h1>
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-zinc-600">
          Test visits built from the challenge data with expected results written down <em>before</em> the run, plus a benchmark of all 48 photos.
          Every test visit runs the full pipeline from scratch. Last run {formatDate(data.createdAt)} · models {data.models.vision} / {data.models.reasoning}.
        </p>
        <dl className="mt-10 grid grid-cols-2 gap-x-8 gap-y-8 border-t border-zinc-200 pt-8 md:grid-cols-4">
          {metrics.map((m) => (
            <div key={m.label}>
              <dt className="text-[13px] text-zinc-500">{m.label}</dt>
              <dd className={cx("mt-1 text-3xl font-normal tabular-nums tracking-[-0.02em]", m.good === false ? "text-red-700" : "text-ink")}>{m.value}</dd>
              <dd className="mt-1 text-xs leading-snug text-zinc-500">{m.sub}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="cases-heading" className="border-t border-zinc-200 pt-8">
        <h2 id="cases-heading" className="text-sm font-medium text-ink">
          Test visits
        </h2>
        <ul className="mt-4 divide-y divide-zinc-200 border-y border-zinc-200">
          {cases.map((c) => {
            const s = c.score;
            const failures = [
              ...s.fields.checks.filter((f) => !f.ok).map((f) => `${f.label}: expected ${f.expected}, got ${f.got}`),
              ...s.hallucination.filledAnyway.map((l) => `Filled although never discussed: ${l}`),
              ...s.flags.missed.map((f) => `Missed flag: ${f}`),
              ...s.flags.falseAlarms.map((f) => `False alarm: ${f}`),
              ...s.evidence.examples.map((e) => `Evidence: ${e}`),
            ];
            return (
              <li key={c.id} className="grid gap-4 py-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[15px] font-medium text-ink">{c.title}</span>
                    <Link href={`/visits/${c.visitId}`} className="inline-flex items-center gap-0.5 text-xs text-zinc-500 hover:text-ink">
                      open <ArrowUpRight className="size-3" />
                    </Link>
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-zinc-500">{c.story}</p>
                  <p className="mt-2 text-xs text-zinc-400">
                    {c.transcript} · {c.photos.length} photos · {c.seconds < 1 ? "cached run" : `${c.seconds.toFixed(0)} s`}
                  </p>
                </div>
                <div>
                  <div className="grid grid-cols-4 gap-3 text-sm">
                    <Stat label="Fields" value={`${s.fields.correct}/${s.fields.total}`} ok={s.fields.correct === s.fields.total} />
                    <Stat label="Invented" value={`${s.hallucination.filledAnyway.length}`} ok={s.hallucination.filledAnyway.length === 0} />
                    <Stat label="Flags" value={`${s.flags.hit}/${s.flags.expected}`} ok={s.flags.hit === s.flags.expected && s.flags.falseAlarms.length === 0} />
                    <Stat label="Evidence" value={s.evidence.invalidRefs + s.evidence.uncited === 0 ? "valid" : `${s.evidence.invalidRefs + s.evidence.uncited} bad`} ok={s.evidence.invalidRefs + s.evidence.uncited === 0} />
                  </div>
                  {c.expect?.items
                    .filter((i) => i.revisedAfterRun)
                    .map((i) => (
                      <p key={i.label} className="mt-3 rounded-lg bg-accent-50 px-3 py-2 text-[13px] leading-snug text-accent-700">
                        <span className="font-medium">Our answer key was wrong, corrected after a run:</span> {i.revisedAfterRun}
                      </p>
                    ))}
                  {failures.length > 0 ? (
                    <ul className="mt-3 space-y-1">
                      {failures.map((f) => (
                        <li key={f} className="flex gap-2 text-[13px] leading-snug text-zinc-600">
                          <CircleX className="mt-0.5 size-3.5 shrink-0 text-red-600" />
                          {f}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 flex items-center gap-2 text-[13px] text-emerald-700">
                      <CircleCheck className="size-3.5" /> Everything as expected.
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {p && (
        <section aria-labelledby="photos-heading" className="pt-12">
          <h2 id="photos-heading" className="text-sm font-medium text-ink">
            Photo benchmark
          </h2>
          <p className="mt-1 text-sm text-zinc-500">All 48 challenge photos, labelled by us. Misses:</p>
          <ul className="mt-4 divide-y divide-zinc-200 border-y border-zinc-200">
            {p.results
              .filter((r) => !r.ok || r.missedIssues.length || r.falseIssues.length || r.facts.some((f) => !f.found))
              .map((r) => (
                <li key={r.n} className="grid gap-1 py-3 text-[13px] sm:grid-cols-[3rem_minmax(0,1fr)_minmax(0,1.4fr)] sm:gap-4">
                  <span className="font-mono tabular-nums text-zinc-400">#{r.n}</span>
                  <span className="text-ink">{r.what}</span>
                  <span className="text-zinc-600">
                    {[
                      !r.ok && `slot: ${r.got.join(" + ") || "none"} (expected ${r.accept.join(" / ")})`,
                      r.missedIssues.length > 0 && `missed: ${r.missedIssues.join(", ")}`,
                      r.falseIssues.length > 0 && `flagged on a clean photo: ${r.falseIssues.join(", ")}`,
                      r.facts.some((f) => !f.found) && `fact not read: ${r.facts.filter((f) => !f.found).map((f) => f.pattern).join(", ")}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </li>
              ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="limits-heading" className="pt-12">
        <h2 id="limits-heading" className="text-sm font-medium text-ink">
          Known limitations
        </h2>
        <ul className="mt-4 max-w-3xl list-disc space-y-2 pl-5 text-sm leading-relaxed text-zinc-600">
          <li>The challenge photos and transcripts are not from the same visits, so the test visits pair them by hand; some photos don&apos;t match the conversation exactly.</li>
          <li>Reading the conversation uses Gemini 4 Neon with low thinking (47 s instead of 143 s); it misses a few answers that full thinking finds.</li>
          <li>Several checklist slots accept the same photo (e.g. a house front fits both the roof and the scaffolding slot); the benchmark counts any acceptable slot as correct.</li>
          <li>Expected results were written by us from the transcripts; they are a small, honest sample, not a statistical test.</li>
        </ul>
      </section>
    </>
  );
}

function Stat({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <div>
      <div className="text-xs text-zinc-500">{label}</div>
      <div className={cx("mt-0.5 font-medium tabular-nums", ok ? "text-ink" : "text-red-700")}>{value}</div>
    </div>
  );
}
