import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { listVisits } from "@/lib/store";
import { formatDate } from "@/lib/ui/meta";

/** Visits stored under data/visits, newest first. */
export async function StoredVisits() {
  const visits = await listVisits();
  return visits.map((v) => (
    <li key={v.id}>
      <Link
        href={`/visits/${v.id}`}
        className="group -mx-3 grid gap-x-8 gap-y-2 rounded-xl px-3 py-5 transition-colors hover:bg-zinc-100/60 md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-center"
      >
        <div className="min-w-0">
          <span className="text-[15px] font-medium text-ink">{v.title}</span>
          <p className="mt-0.5 text-sm text-zinc-500">Reonic example checklist</p>
        </div>
        <p className="text-[13px] tabular-nums text-zinc-500">{v.photos} photos</p>
        <div className="flex items-center gap-4 text-[13px] text-zinc-500">
          <span className="tabular-nums">{formatDate(v.createdAt)}</span>
          <ArrowRight className="size-4 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
        </div>
      </Link>
    </li>
  ));
}
