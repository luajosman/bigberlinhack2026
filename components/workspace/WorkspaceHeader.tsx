import { ChevronLeft, Download, LoaderCircle, RefreshCw } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import type { ItemStatus } from "@/lib/types";
import { STATUS_META } from "@/lib/ui/meta";

export type WorkspaceView = "checklist" | "photos";

export function WorkspaceHeader({
  title,
  date,
  view,
  onViewChange,
  photoAlerts,
  counts,
  total,
  onExport,
  onRun,
  running = false,
}: {
  title: string;
  date: string;
  view: WorkspaceView;
  onViewChange: (view: WorkspaceView) => void;
  /** photos that are unassigned or have quality issues */
  photoAlerts: number;
  counts: Record<ItemStatus, number>;
  total: number;
  onExport: () => void;
  /** re-run the whole pipeline (stored visits only) */
  onRun?: () => void;
  running?: boolean;
}) {
  const done = counts.filled;
  const breakdown = (["filled", "conflict", "needs_human", "missing"] as ItemStatus[])
    .filter((s) => counts[s])
    .map((s) => `${counts[s]} ${STATUS_META[s].label.toLowerCase()}`)
    .join(" · ");

  const viewSwitch = (stretch: boolean) => (
    <SegmentedControl
      label="View"
      stretch={stretch}
      value={view}
      onChange={onViewChange}
      options={[
        { value: "checklist", label: "Checklist" },
        { value: "photos", label: "Photos", count: photoAlerts || undefined, countTone: "alert" },
      ]}
    />
  );

  return (
    <header className="shrink-0 border-b border-zinc-200 bg-white">
      <div className="flex h-14 items-center gap-3 px-2 sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
          <Link
            href="/"
            aria-label="All visits"
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-ink"
          >
            <ChevronLeft className="size-4" />
          </Link>
          <span className="hidden h-5 w-px bg-zinc-200 sm:block" />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-sm font-medium text-ink">{title}</div>
            <div className="hidden truncate text-xs text-zinc-500 sm:block">Site visit · {date}</div>
          </div>
        </div>

        <div className="hidden sm:block">{viewSwitch(false)}</div>

        <div className="flex items-center justify-end gap-5 sm:flex-1">
          <div className="hidden items-center gap-2.5 md:flex" title={breakdown}>
            <span className="text-[13px] tabular-nums text-zinc-500">
              <span className="font-medium text-ink">{done}</span> / {total} complete
            </span>
            <span className="h-1 w-20 overflow-hidden rounded-full bg-zinc-200">
              <span className="block h-full rounded-full bg-ink transition-[width] duration-500" style={{ width: `${(done / total) * 100}%` }} />
            </span>
          </div>
          {onRun && (
            <Button variant="secondary" size="sm" onClick={onRun} disabled={running} aria-label="Run the pipeline again">
              {running ? <LoaderCircle className="animate-spin" /> : <RefreshCw />}
              <span className="hidden sm:inline">{running ? "Running…" : "Run again"}</span>
            </Button>
          )}
          <Button size="sm" onClick={onExport} aria-label="Export checklist as JSON">
            <Download />
            <span className="hidden sm:inline">Export</span>
          </Button>
        </div>
      </div>
      {/* On phones the view switch gets its own full-width row. */}
      <div className="px-3 pb-2.5 sm:hidden">{viewSwitch(true)}</div>
    </header>
  );
}
