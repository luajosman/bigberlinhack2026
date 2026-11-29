import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { SiteHeader } from "@/components/ui/SiteHeader";
import { getInsights, type Insights } from "@/lib/analytics/insights";
import { cx } from "@/lib/ui/meta";

export const metadata = { title: "Insights · EasySite" };

export default function InsightsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader current="insights" />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 sm:px-6">
        <Suspense fallback={<p className="py-16 text-sm text-zinc-500">Loading…</p>}>
          <Dashboard />
        </Suspense>
      </main>
    </div>
  );
}

const fmt = (n: number) => new Intl.NumberFormat("en-US").format(Math.round(n));
const pct = (x: number) => `${Math.round(x * 100)}%`;
const STATUS_LABEL: Record<string, string> = { filled: "Filled", missing: "Missing", conflict: "Conflict", needs_human: "Needs review" };
const STATUS_COLOR: Record<string, string> = { filled: "bg-emerald-500", missing: "bg-zinc-300", conflict: "bg-accent-500", needs_human: "bg-sky-500" };
const ACTION_LABEL: Record<string, string> = {
  item_set: "Fields corrected",
  item_confirm: "AI answers confirmed",
  item_revert: "Reverted to AI answer",
  photo_added: "Photos added later",
  flag_acknowledged: "Flags acknowledged",
  flag_reopened: "Flags reopened",
};
const SECURITY_LABEL: Record<string, string> = {
  login_password: "Password step",
  mfa_sent: "Codes sent (Vonage Verify)",
  mfa_check: "Code checks",
  mfa_resent: "Codes re-sent",
  login_rate_limited: "Blocked: too many logins",
  mfa_rate_limited: "Blocked: too many codes",
  share_created: "Read-only share links created",
  share_view: "Read-only share link views",
  logout: "Sign-outs",
};

async function Dashboard() {
  // live data on every visit: never prerender the ClickHouse queries at build time
  await connection();
  const d: Insights = await getInsights();
  const calls = d.llm.reduce((n, x) => n + x.calls, 0);
  const cached = d.llm.reduce((n, x) => n + x.calls * x.cacheHitRate, 0);
  const tokens = d.llm.reduce((n, x) => n + x.inputTokens + x.outputTokens, 0);
  const statusTotal = d.statusMix.reduce((n, x) => n + x.n, 0);

  return (
    <>
      <section className="pb-10 pt-12 sm:pt-16">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[34px] font-normal leading-tight tracking-[-0.03em] text-ink sm:text-[44px]">Insights</h1>
          <span
            className={cx(
              "rounded-full px-2.5 py-1 text-xs font-medium",
              d.source === "clickhouse" ? "bg-emerald-50 text-emerald-700" : "bg-zinc-100 text-zinc-600",
            )}
          >
            {d.source === "clickhouse" ? "Live from ClickHouse" : "Local events · ClickHouse not connected"}
          </span>
        </div>
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-zinc-600">
          Every model call, answer, flag, edit and sign-in is an event. Observe the AI pipeline, see what consultants miss most across
          visits, and audit access.
        </p>
        <dl className="mt-10 grid grid-cols-2 gap-x-8 gap-y-8 border-t border-zinc-200 pt-8 md:grid-cols-4">
          <Metric label="Pipeline runs" value={fmt(d.runs.runs)} sub={`${d.runs.visits} visits · avg ${d.runs.avgS.toFixed(0)} s · p95 ${d.runs.p95S.toFixed(0)} s`} />
          <Metric label="Model calls" value={fmt(calls)} sub={`${pct(calls ? cached / calls : 0)} served from cache`} />
          <Metric label="Tokens" value={fmt(tokens)} sub="input + output, Gemini" />
          <Metric label="Answers tracked" value={fmt(statusTotal)} sub="latest answer per field and visit" />
        </dl>
      </section>

      <Section title="Pipeline observability" note="Latency only counts real model calls, not cache hits.">
        {d.llm.length === 0 ? (
          <Empty>No model calls yet. They show up here after the first pipeline run.</Empty>
        ) : (
          <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[600px] text-left text-[13px]">
              <thead className="text-xs text-zinc-500">
                <tr className="border-b border-zinc-200">
                  <th className="py-2 font-normal">Stage</th>
                  <th className="py-2 font-normal">Model</th>
                  <th className="py-2 text-right font-normal">Calls</th>
                  <th className="py-2 text-right font-normal">Cache</th>
                  <th className="py-2 text-right font-normal">p50</th>
                  <th className="py-2 text-right font-normal">p95</th>
                  <th className="py-2 text-right font-normal">Tokens</th>
                  <th className="py-2 text-right font-normal">Errors</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {d.llm.map((x) => (
                  <tr key={`${x.stage}${x.model}`} className="border-b border-zinc-100">
                    <td className="py-2 text-ink">{x.stage}</td>
                    <td className="py-2 text-zinc-500">{x.model}</td>
                    <td className="py-2 text-right">{fmt(x.calls)}</td>
                    <td className="py-2 text-right">{pct(x.cacheHitRate)}</td>
                    <td className="py-2 text-right">{x.p50 ? `${(x.p50 / 1000).toFixed(1)} s` : "–"}</td>
                    <td className="py-2 text-right">{x.p95 ? `${(x.p95 / 1000).toFixed(1)} s` : "–"}</td>
                    <td className="py-2 text-right">{fmt(x.inputTokens + x.outputTokens)}</td>
                    <td className={cx("py-2 text-right", x.errors > 0 && "text-rose-700")}>{x.errors}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <div className="grid gap-x-12 md:grid-cols-2">
        <Section title="What consultants miss most" note="Flags in the latest run of each visit, by how many visits have them.">
          {d.topFlags.length === 0 ? (
            <Empty>No flags yet. Once visits have run, the most common gaps are listed here.</Empty>
          ) : (
            <ul className="space-y-2.5">
              {d.topFlags.map((f) => (
                <li key={f.flagId} className="flex gap-3 text-[13px]">
                  <span className="w-14 shrink-0 tabular-nums text-zinc-500">
                    {f.visits} visit{f.visits === 1 ? "" : "s"}
                  </span>
                  <span className={cx("mt-1.5 size-1.5 shrink-0 rounded-full", f.level === "high" ? "bg-rose-600" : f.level === "medium" ? "bg-accent-500" : "bg-zinc-400")} />
                  <span className="leading-snug text-zinc-700">
                    {/* the grouped flag's text lists one visit's fields; show the category across visits */}
                    {f.flagId.startsWith("missing-answers:") ? f.text.replace(/^\d+ required answers? missing in ("[^"]*")[\s\S]*$/, "Required answers missing in $1") : f.text}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <div>
          <Section title="Answer status">
            {statusTotal === 0 ? (
              <Empty>No answers yet.</Empty>
            ) : (
              <>
                <div className="flex h-2 overflow-hidden rounded-full bg-zinc-100">
                  {d.statusMix.map((s) => (
                    <span key={s.status} className={STATUS_COLOR[s.status] ?? "bg-zinc-400"} style={{ width: `${(s.n / Math.max(1, statusTotal)) * 100}%` }} />
                  ))}
                </div>
                <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-zinc-600">
                  {d.statusMix.map((s) => (
                    <li key={s.status} className="flex items-center gap-1.5">
                      <span className={cx("size-2 rounded-full", STATUS_COLOR[s.status] ?? "bg-zinc-400")} />
                      {STATUS_LABEL[s.status] ?? s.status} <span className="tabular-nums text-zinc-400">{fmt(s.n)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Section>

          <Section title="Consultant review">
            <Rows rows={d.actions.map((a) => [ACTION_LABEL[a.action] ?? a.action, `${fmt(a.n)} · ${a.visits} visit${a.visits === 1 ? "" : "s"}`])} empty="No edits yet." />
          </Section>

          <Section title="Access (last 7 days)" note="Sign-in needs a password and a Vonage Verify code. IPs are stored hashed.">
            <Rows
              rows={d.security.map((s) => [SECURITY_LABEL[s.event] ?? s.event, `${s.ok} ok${s.failed ? ` · ${s.failed} failed` : ""}`, s.failed > 0])}
              empty="No sign-ins yet."
            />
          </Section>
        </div>
      </div>

      {d.eval.length > 0 && (
        <Section title="Eval" note="Latest value per test case and metric.">
          <Rows rows={d.eval.map((e) => [`${e.caseId} · ${e.metric.replace(/_/g, " ")}`, e.metric.match(/accuracy|recall|precision/) ? pct(e.value) : fmt(e.value)])} empty="" />
          <Link href="/eval" className="mt-3 inline-block text-[13px] text-ink underline decoration-zinc-300 underline-offset-4">
            Details on /eval
          </Link>
        </Section>
      )}
    </>
  );
}

function Metric({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div>
      <dt className="text-[13px] text-zinc-500">{label}</dt>
      <dd className="mt-1 text-3xl font-normal tabular-nums tracking-[-0.02em] text-ink">{value}</dd>
      <dd className="mt-1 text-xs leading-snug text-zinc-500">{sub}</dd>
    </div>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-zinc-200 pb-10 pt-6">
      <h2 className="text-sm font-medium text-ink">{title}</h2>
      {note && <p className="mt-0.5 text-xs text-zinc-500">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** The same quiet line for every section that has nothing to show yet. */
function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-[13px] text-zinc-500">{children}</p>;
}

function Rows({ rows, empty }: { rows: (string | boolean)[][]; empty: string }) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <ul className="divide-y divide-zinc-100">
      {rows.map(([label, value, bad]) => (
        <li key={String(label)} className="flex justify-between py-1.5 text-[13px]">
          <span className="text-zinc-700">{label}</span>
          <span className={cx("tabular-nums", bad ? "text-rose-700" : "text-zinc-500")}>{value}</span>
        </li>
      ))}
    </ul>
  );
}
