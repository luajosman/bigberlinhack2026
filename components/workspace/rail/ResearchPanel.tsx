import { ArrowUpRight, Globe, LoaderCircle, Quote } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import type { Flag, Research, ResearchCheck, ResearchTopic } from "@/lib/types";
import { cx, formatDate } from "@/lib/ui/meta";

const VERDICT: Record<ResearchCheck["verdict"], { label: string; className: string }> = {
  supported: { label: "Matches sources", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  incomplete: { label: "Sources add more", className: "bg-sky-50 text-sky-700 ring-sky-200" },
  contradicted: { label: "Sources say otherwise", className: "bg-accent-50 text-accent-700 ring-accent-200" },
  unclear: { label: "Not settled", className: "bg-zinc-100 text-zinc-600 ring-zinc-200" },
};

/**
 * The planner research brief (Tavily): rules, limits and subsidies for the topics this visit raises,
 * each point with numbered web sources, plus conversation statements checked against them.
 */
export function ResearchPanel({
  research,
  flags,
  enabled,
  running,
  onRun,
  onSelectFlag,
  onShowSegment,
}: {
  research: Research | undefined;
  flags: Flag[];
  /** stored visits only; the in-code demo visit has no server */
  enabled: boolean;
  running: boolean;
  onRun: (location: string) => void;
  onSelectFlag: (f: Flag) => void;
  onShowSegment: (segmentId: string) => void;
}) {
  const [location, setLocation] = useState(research?.location ?? "");
  const topics = (research?.topics ?? []).filter((t) => t.points.length > 0 || t.checks.length > 0);
  const empty = (research?.topics ?? []).filter((t) => t.points.length === 0 && t.checks.length === 0);

  return (
    <div>
      <form
        className="border-b border-zinc-200/70 px-5 py-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (enabled && !running) onRun(location);
        }}
      >
        <div className="flex items-center gap-1.5 text-sm font-medium text-ink">
          <Globe className="size-4 text-zinc-500" strokeWidth={1.75} />
          Planner research
        </div>
        <p className="mt-1 text-[13px] leading-relaxed text-zinc-600">
          Rules, limits and subsidies for what this visit raised, searched on the web with Tavily. Every point cites its sources.
        </p>
        <div className="mt-3 flex gap-2">
          <label className="sr-only" htmlFor="research-location">
            Postcode or town
          </label>
          <input
            id="research-location"
            value={location}
            maxLength={60}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Postcode or town (optional)"
            disabled={!enabled}
            className="h-8 min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-[13px] text-ink placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none disabled:opacity-60"
          />
          <Button size="sm" variant="secondary" type="submit" disabled={!enabled || running}>
            {running ? <LoaderCircle className="animate-spin" /> : null}
            {running ? "Researching" : research ? "Update" : "Research"}
          </Button>
        </div>
        <p className="mt-1.5 text-xs text-zinc-400">
          {enabled ? "Only the postcode or town is sent to the search, never names or street addresses." : "Research runs on stored visits."}
        </p>
      </form>

      {!research ? (
        <p className="px-5 py-10 text-center text-[13px] leading-relaxed text-zinc-500">
          No research yet. It runs with the checklist when a Tavily key is set, or start it here.
        </p>
      ) : (
        <>
          {topics.length === 0 && <p className="px-5 py-10 text-center text-[13px] text-zinc-500">No usable sources found for this visit&apos;s topics.</p>}
          <ul className="divide-y divide-zinc-200/70">
            {topics.map((t) => (
              <TopicRow key={t.id} topic={t} flags={flags} onSelectFlag={onSelectFlag} onShowSegment={onShowSegment} />
            ))}
          </ul>
          <p className="border-t border-zinc-200/70 px-5 py-3 text-xs text-zinc-400">
            {research.location ? `Near ${research.location}` : "Germany-wide"} · updated {formatDate(research.updatedAt)}
            {empty.length > 0 && ` · nothing usable on ${empty.map((t) => t.title.toLowerCase()).join(", ")}`}
          </p>
        </>
      )}
    </div>
  );
}

function TopicRow({ topic, flags, onSelectFlag, onShowSegment }: { topic: ResearchTopic; flags: Flag[]; onSelectFlag: (f: Flag) => void; onShowSegment: (segmentId: string) => void }) {
  const linked = flags.filter((f) => topic.flagIds.includes(f.id));
  const num = (id: string) => Number(id.replace(/\D/g, ""));
  const srcById = new Map(topic.sources.map((s) => [s.id, s]));
  const cited = topic.sources.filter((s) => topic.points.some((p) => p.sourceIds.includes(s.id)) || topic.checks.some((c) => c.sourceIds.includes(s.id)));

  const Refs = ({ ids }: { ids: string[] }) => (
    <span className="ml-1 inline-flex gap-0.5 align-baseline">
      {ids.map((id) => {
        const s = srcById.get(id);
        return s ? (
          <a
            key={id}
            href={s.url}
            target="_blank"
            rel="noreferrer"
            title={s.title}
            className="rounded bg-zinc-100 px-1 text-[11px] font-medium tabular-nums text-zinc-600 hover:bg-zinc-200 hover:text-ink"
          >
            {num(id)}
          </a>
        ) : null;
      })}
    </span>
  );

  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <h3 className="text-sm font-medium text-ink">{topic.title}</h3>
        {linked.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => onSelectFlag(f)}
            className="rounded text-xs text-zinc-500 underline decoration-zinc-300 underline-offset-2 hover:text-ink"
          >
            flag
          </button>
        ))}
      </div>

      {topic.points.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {topic.points.map((p, i) => (
            <li key={i} className="flex gap-2 text-[13px] leading-relaxed text-zinc-700">
              <span className="mt-2 size-1 shrink-0 rounded-full bg-zinc-400" />
              <span>
                {p.text}
                <Refs ids={p.sourceIds} />
              </span>
            </li>
          ))}
        </ul>
      )}

      {topic.checks.length > 0 && (
        <div className="mt-3 space-y-2">
          <p className="text-xs font-medium text-zinc-500">Said in the conversation</p>
          {topic.checks.map((c, i) => (
            <div key={i} className="rounded-lg border border-zinc-200 bg-white p-2.5">
              <button
                type="button"
                onClick={() => onShowSegment(c.segmentId)}
                className="flex w-full gap-1.5 text-left text-[13px] italic leading-relaxed text-zinc-600 hover:text-ink"
              >
                <Quote className="mt-0.5 size-3.5 shrink-0 text-zinc-300" />
                <span>
                  {c.speaker && <span className="mr-1 font-medium not-italic text-zinc-500 capitalize">{c.speaker}:</span>}
                  {c.quote}
                </span>
              </button>
              <div className="mt-2 flex flex-wrap items-start gap-1.5">
                <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset", VERDICT[c.verdict].className)}>{VERDICT[c.verdict].label}</span>
                <span className="min-w-0 flex-1 text-[13px] leading-relaxed text-zinc-700">
                  {c.note}
                  <Refs ids={c.sourceIds} />
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {cited.length > 0 && (
        <ol className="mt-3 space-y-0.5">
          {cited.map((s) => (
            <li key={s.id} className="flex gap-1.5 text-xs text-zinc-500">
              <span className="w-3 shrink-0 text-right tabular-nums text-zinc-400">{num(s.id)}</span>
              <a href={s.url} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-0.5 underline decoration-zinc-300 underline-offset-2 hover:text-ink">
                <span className="truncate">{s.title}</span>
                <ArrowUpRight className="size-3 shrink-0" />
              </a>
            </li>
          ))}
        </ol>
      )}
    </li>
  );
}
