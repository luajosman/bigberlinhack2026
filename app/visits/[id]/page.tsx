import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Workspace } from "@/components/workspace/Workspace";
import { demoPhotoSubjects } from "@/lib/demo/fixture";
import { loadVisit } from "@/lib/store";

export default function VisitPage({ params }: PageProps<"/visits/[id]">) {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading visit…</div>}>
      <VisitLoader params={params} />
    </Suspense>
  );
}

async function VisitLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadVisit(id);
  if (!data) notFound();
  const isDemo = id === "demo";
  return (
    <Workspace
      visit={data.visit}
      checklist={data.checklist}
      photoSubjects={isDemo ? demoPhotoSubjects : {}}
      photoBase={isDemo ? undefined : `/api/visits/${id}/photos`}
    />
  );
}
