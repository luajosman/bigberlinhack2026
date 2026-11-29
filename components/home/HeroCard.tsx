import { Check, Pencil, ScanSearch } from "lucide-react";

/**
 * The home page's product shot, in Reonic's style: one filled field with its evidence, floating on
 * the sunset mesh (the one AI surface on the page). Static and decorative; the data is the demo
 * visit's meter cabinet answer.
 */
export function HeroCard() {
  return (
    <div aria-hidden="true" className="bg-ai-mesh rounded-3xl p-5 sm:p-8">
      <div className="relative rounded-2xl bg-white p-5 shadow-float ring-1 ring-black/5 sm:p-6">
        <p className="text-[12px] text-zinc-500">PV · Meter cabinet</p>
        <p className="mt-1.5 text-[17px] font-semibold tracking-[-0.01em] text-ink">Meter cabinet replacement needed?</p>
        <div className="mt-3 flex items-center gap-3 text-[12px] text-zinc-500">
          <span className="inline-flex items-center gap-1.5">
            <Check className="size-3.5 text-zinc-500" strokeWidth={2} />
            AI suggestion
          </span>
          <span className="flex items-center gap-1.5">
            <span className="block h-1 w-14 overflow-hidden rounded-full bg-zinc-100">
              <span className="bg-ai-gradient block h-full w-[90%] rounded-full" />
            </span>
            90% confidence
          </span>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-accent-200 bg-accent-50/60 px-3.5 py-3">
          <span className="text-[15px] font-medium text-ink">Yes</span>
          <span className="flex items-center gap-1.5">
            <span className="inline-flex h-7 items-center gap-1 rounded-full bg-ink px-3 text-[12px] font-medium text-cream">
              <Check className="size-3.5" strokeWidth={2.5} /> Accept
            </span>
            <span className="inline-flex h-7 items-center gap-1 rounded-full bg-white px-3 text-[12px] font-medium text-ink ring-1 ring-zinc-200">
              <Pencil className="size-3" /> Edit
            </span>
          </span>
        </div>

        <p className="mt-5 text-[12px] font-medium text-zinc-500">Sources</p>
        <ol className="mt-2 space-y-3">
          <li className="flex gap-3">
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-accent-100 text-[11px] font-medium text-accent-700">1</span>
            <div className="min-w-0">
              <p className="font-serif text-[14px] leading-snug text-ink">&ldquo;It&apos;s the old one with the screw fuses.&rdquo;</p>
              <p className="mt-0.5 font-mono text-[11px] text-zinc-500">Homeowner · 06:12 · #10</p>
            </div>
          </li>
          <li className="flex gap-3">
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-accent-100 text-[11px] font-medium text-accent-700">2</span>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[13px] leading-snug text-ink">
                <ScanSearch className="size-3.5 shrink-0 text-accent-600" />
                Wooden board, screw-in fuses, no free meter space
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-zinc-500">Photo p04 · box 3 of 4</p>
            </div>
          </li>
        </ol>
      </div>

      <div className="relative mt-4 flex items-start gap-2.5 rounded-xl bg-white/90 px-4 py-3 text-[13px] shadow-sm ring-1 ring-black/5 backdrop-blur">
        <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-rose-600" />
        <p className="leading-snug text-zinc-700">
          <span className="font-medium text-ink">Easy to overlook:</span> garage roof looks like 1970s fibre cement. Test for asbestos before
          planning modules.
        </p>
      </div>
    </div>
  );
}
