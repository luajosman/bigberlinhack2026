import { ChevronLeft, Link2, LoaderCircle, Mic, RefreshCw } from "lucide-react";
import Link from "next/link";
import { Button, ButtonLink } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";

export type WorkspaceView = "checklist" | "photos";

/** Review progress and the export live in the ReviewBar at the bottom of the workspace. */
export function WorkspaceHeader({
  title,
  date,
  view,
  onViewChange,
  photoAlerts,
  onRun,
  running = false,
  liveHref,
  onShare,
}: {
  title: string;
  date: string;
  view: WorkspaceView;
  onViewChange: (view: WorkspaceView) => void;
  /** photos that are unassigned or have quality issues */
  photoAlerts: number;
  /** re-run the whole pipeline (stored visits only) */
  onRun?: () => void;
  running?: boolean;
  /** the on-site voice copilot for this visit (stored visits only) */
  liveHref?: string;
  /** create a read-only share link for this visit (stored visits only) */
  onShare?: () => void;
}) {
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

        <div className="flex min-w-8 items-center justify-end gap-2 sm:flex-1">
          {onShare && (
            <Button variant="secondary" size="sm" onClick={onShare} aria-label="Copy a read-only share link">
              <Link2 />
              <span className="hidden sm:inline">Share</span>
            </Button>
          )}
          {liveHref && (
            <ButtonLink href={liveHref} variant="secondary" size="sm" aria-label="Open the live copilot">
              <Mic />
              <span className="hidden sm:inline">Live</span>
            </ButtonLink>
          )}
          {onRun && (
            <Button variant="secondary" size="sm" onClick={onRun} disabled={running} aria-label="Run the pipeline again">
              {running ? <LoaderCircle className="animate-spin" /> : <RefreshCw />}
              <span className="hidden sm:inline">{running ? "Running…" : "Run again"}</span>
            </Button>
          )}
        </div>
      </div>
      {/* On phones the view switch gets its own full-width row. */}
      <div className="px-3 pb-2.5 sm:hidden">{viewSwitch(true)}</div>
    </header>
  );
}
