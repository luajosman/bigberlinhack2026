import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LiveCopilot } from "@/components/live/LiveCopilot";
import { progressOf } from "@/lib/pipeline/live";
import { loadVisit } from "@/lib/store";
import { gradiumConfigured } from "@/lib/voice/gradium";

export const metadata = { title: "Live · Site Visit Copilot" };

/** The on-site voice copilot: the consultant talks, the checklist fills, the copilot says what's still missing. */
export default function LivePage({ params }: PageProps<"/visits/[id]/live">) {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-zinc-500">Loading…</div>}>
      <Loader params={params} />
    </Suspense>
  );
}

async function Loader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id === "demo") notFound(); // the in-code sample visit has no server state
  const data = await loadVisit(id);
  if (!data) notFound();
  return <LiveCopilot visitId={id} title={data.visit.title} initialProgress={progressOf(data.visit, data.checklist)} gradium={gradiumConfigured()} />;
}
