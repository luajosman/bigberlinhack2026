import { ArrowRight, Mic } from "lucide-react";
import Link from "next/link";
import { listVisits } from "@/lib/store";
import { formatDate } from "@/lib/ui/meta";

/** Visits stored under data/visits, newest first. Each opens the checklist; "Live" opens the voice copilot. */
export async function StoredVisits() {
  const visits = await listVisits();
  return visits.map((v) => (
    <li key={v.id} className="group relative -mx-3 rounded-xl px-3 transition-colors hover:bg-zinc-100/60">
      <div className="grid gap-x-8 gap-y-2 py-5 md:grid-cols-[minmax(0,1fr)_auto_auto_auto] md:items-center">
        <div className="min-w-0">
          {/* the title link covers the whole row; the Live link sits above it */}
          <Link href={`/visits/${v.id}`} className="text-[15px] font-medium text-ink after:absolute after:inset-0 after:content-['']">
            {v.title}
          </Link>
          <p className="mt-0.5 text-sm text-zinc-500">Reonic example checklist</p>
        </div>
        <p className="text-[13px] tabular-nums text-zinc-500">{v.photos} photos</p>
        <Link
          href={`/visits/${v.id}/live`}
          className="relative z-10 inline-flex w-fit items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-xs text-zinc-600 hover:border-zinc-400 hover:text-ink"
        >
          <Mic className="size-3" /> Live
        </Link>
        <div className="flex items-center gap-4 text-[13px] text-zinc-500">
          <span className="tabular-nums">{formatDate(v.createdAt)}</span>
          <ArrowRight className="size-4 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
        </div>
      </div>
    </li>
  ));
}
