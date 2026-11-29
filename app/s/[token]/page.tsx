import { Eye } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Workspace } from "@/components/workspace/Workspace";
import { track } from "@/lib/analytics/clickhouse";
import { readShare } from "@/lib/auth/share";
import { loadVisit } from "@/lib/store";

export const metadata: Metadata = { title: "Shared visit · EasySite", robots: { index: false, follow: false } };

/**
 * A read-only view of one visit through a signed, expiring link (no sign-in).
 * Photos come from /api/share/<token>/photos; edits stay in the viewer's browser and are never saved.
 */
export default function SharedVisitPage({ params }: PageProps<"/s/[token]">) {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-zinc-500">Loading visit…</div>}>
      <SharedVisit params={params} />
    </Suspense>
  );
}

async function SharedVisit({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const share = await readShare(token);
  if (!share) notFound();
  const data = await loadVisit(share.visitId);
  if (!data) notFound();
  track("security_events", { event: "share_view", user: "share-link", ip_hash: "", ok: 1, details: share.visitId });

  const expires = share.expiresAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  return (
    <Workspace
      visit={data.visit}
      checklist={data.checklist}
      photoSubjects={{}}
      photoBase={`/api/share/${encodeURIComponent(token)}/photos`}
      readOnly
      banner={
        <div className="flex shrink-0 items-start gap-2 border-b border-accent-200 bg-accent-50 px-4 py-2.5 text-[13px] leading-relaxed text-zinc-700 sm:px-6">
          <Eye className="mt-0.5 size-4 shrink-0 text-accent-700" strokeWidth={1.75} />
          <p>
            <span className="font-medium text-ink">Read-only shared view.</span> Explore the answers, their evidence, the flags and the research. Edits stay in
            your browser and are never saved. Link valid until {expires}.
          </p>
        </div>
      }
    />
  );
}
