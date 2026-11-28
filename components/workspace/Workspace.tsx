"use client";

import { ArrowLeft, CircleCheck, Download, FileText, Flag as FlagIcon } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { groupChecklist, isFillable } from "@/lib/checklist/structure";
import type { Flag, ItemResult, ItemSpec, ItemStatus, ItemValue, Visit } from "@/lib/types";
import { STATUS_META, isEmptyValue } from "@/lib/ui/meta";
import { ChecklistTree } from "./ChecklistTree";
import { FlagsPanel, type FlagState } from "./FlagsPanel";
import { ItemDetail } from "./ItemDetail";
import { PhotoModal } from "./PhotoModal";
import { PhotoStrip } from "./PhotoStrip";
import type { UiPhoto } from "./PhotoView";
import { TranscriptPanel } from "./TranscriptPanel";

const asArray = (v: ItemValue | undefined): string[] => (Array.isArray(v) ? v : []);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const formatDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

export function Workspace({
  visit,
  checklist,
  photoSubjects,
}: {
  visit: Visit;
  checklist: ItemSpec[];
  photoSubjects: Record<string, string>;
}) {
  const blocks = useMemo(() => groupChecklist(checklist), [checklist]);
  const fillable = useMemo(() => checklist.filter(isFillable), [checklist]);
  const imageItems = useMemo(() => checklist.filter((i) => i.type === "image"), [checklist]);

  const [results, setResults] = useState<Record<string, ItemResult>>(visit.results);
  const [photos, setPhotos] = useState<UiPhoto[]>(() => visit.photos.map((p) => ({ ...p, subject: photoSubjects[p.id] })));
  const [acknowledged, setAcknowledged] = useState<Set<string>>(() => new Set());
  const [selectedId, setSelectedId] = useState<string>(
    () => fillable.find((i) => visit.results[i.id]?.status === "conflict")?.id ?? fillable[0]?.id,
  );
  const [rightTab, setRightTab] = useState<"flags" | "transcript">("flags");
  const [highlightSeg, setHighlightSeg] = useState<string | null>(null);
  const [activeFlagId, setActiveFlagId] = useState<string | null>(null);
  const [modal, setModal] = useState<{ photoId: string; factKey?: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // ---- derived state -------------------------------------------------------
  const stateOf = useCallback(
    (f: Flag): FlagState => {
      if (acknowledged.has(f.id)) return "acknowledged";
      if (f.kind === "missing" || f.kind === "conflict") {
        const done = f.itemIds.every((id) => results[id]?.status === "filled" && !isEmptyValue(results[id]?.value));
        if (done) return "resolved";
      }
      return "open";
    },
    [acknowledged, results],
  );
  const openFlags = visit.flags.filter((f) => stateOf(f) === "open");

  const counts = useMemo(() => {
    const c: Record<ItemStatus, number> = { filled: 0, missing: 0, conflict: 0, needs_human: 0 };
    for (const i of fillable) c[results[i.id]?.status ?? "missing"]++;
    return c;
  }, [fillable, results]);

  const usedSegmentIds = useMemo(
    () => new Set(Object.values(results).flatMap((r) => r.evidence.flatMap((e) => (e.type === "segment" ? [e.segmentId] : [])))),
    [results],
  );

  const slotsOf = useCallback(
    (photoId: string) => imageItems.filter((it) => asArray(results[it.id]?.value).includes(photoId)).map((it) => it.id),
    [imageItems, results],
  );

  // "Checklist updated" feedback whenever an edit closes flags
  const prevOpen = useRef(openFlags.length);
  useEffect(() => {
    const diff = prevOpen.current - openFlags.length;
    prevOpen.current = openFlags.length;
    if (diff > 0) {
      setToast(`Checklist updated · ${diff} flag${diff > 1 ? "s" : ""} resolved`);
      const t = setTimeout(() => setToast(null), 2500);
      return () => clearTimeout(t);
    }
  }, [openFlags.length]);

  // ---- actions --------------------------------------------------------------
  const setValue = (itemId: string, value: ItemValue) =>
    setResults((prev) => {
      const base: ItemResult = prev[itemId] ?? { itemId, value: null, status: "missing", confidence: 0, evidence: [], origin: "pipeline", updatedAt: "" };
      return {
        ...prev,
        [itemId]: { ...base, value, status: isEmptyValue(value) ? "missing" : "filled", origin: "user", confidence: 1, updatedAt: new Date().toISOString() },
      };
    });

  const confirm = (itemId: string) =>
    setResults((prev) => ({ ...prev, [itemId]: { ...prev[itemId], status: "filled", origin: "user", updatedAt: new Date().toISOString() } }));

  const revert = (itemId: string) =>
    setResults((prev) => {
      const next = { ...prev };
      if (visit.results[itemId]) next[itemId] = visit.results[itemId];
      else delete next[itemId];
      return next;
    });

  const toggleSlot = (photoId: string, slotId: string) => {
    const cur = asArray(results[slotId]?.value);
    setValue(slotId, cur.includes(photoId) ? cur.filter((x) => x !== photoId) : [...cur, photoId]);
  };

  const addPhotos = (files: FileList) => {
    const maxId = Math.max(0, ...photos.map((p) => Number(p.id.replace(/\D/g, "")) || 0));
    const added: UiPhoto[] = Array.from(files).map((f, i) => ({
      id: `p${String(maxId + i + 1).padStart(2, "0")}`,
      originalName: f.name,
      file: "",
      sha256: "",
      width: 0,
      height: 0,
      addedAt: new Date().toISOString(),
      url: URL.createObjectURL(f),
      subject: "other",
    }));
    setPhotos((p) => [...p, ...added]);
    if (added[0]) setModal({ photoId: added[0].id });
  };

  const selectFlag = (f: Flag) => {
    setActiveFlagId(f.id);
    if (f.itemIds[0]) setSelectedId(f.itemIds[0]);
  };

  const showSegment = (segmentId: string) => {
    setRightTab("transcript");
    setHighlightSeg(segmentId);
  };

  const exportJson = () => {
    const out = {
      visit: { id: visit.id, title: visit.title, checklist: visit.checklistId },
      items: Object.fromEntries(
        fillable.map((i) => {
          const r = results[i.id];
          return [i.id, r ? { value: r.value, status: r.status, confidence: r.confidence, origin: r.origin, evidence: r.evidence, note: r.note } : { value: null, status: "missing" }];
        }),
      ),
      flags: openFlags.map((f) => ({ level: f.level, kind: f.kind, text: f.text, items: f.itemIds })),
    };
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `checklist-${visit.id}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const selected = checklist.find((i) => i.id === selectedId);
  const modalPhoto = modal ? photos.find((p) => p.id === modal.photoId) : undefined;
  const transcriptSegments = visit.sources.reduce((n, s) => n + s.segments.length, 0);

  return (
    <div className="flex min-h-screen flex-col lg:h-screen lg:overflow-hidden">
      {/* Header */}
      <header className="flex h-16 shrink-0 items-center gap-4 border-b border-slate-200 bg-white px-4 lg:gap-6 lg:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/" className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Back">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <div className="truncate text-[15px] font-semibold text-slate-900">{visit.title}</div>
            <div className="text-xs text-slate-500">Site visit · {formatDate(visit.createdAt)}</div>
          </div>
        </div>

        <ol className="hidden items-center gap-1 xl:flex">
          {[
            `${photos.length} photos sorted`,
            `${transcriptSegments} segments read`,
            `${fillable.length} fields cross-checked`,
            `${visit.flags.length} flags raised`,
          ].map((label, i) => (
            <li key={label} className="flex items-center gap-1">
              {i > 0 && <span className="mx-1 h-px w-4 bg-slate-300" />}
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                <CircleCheck className="h-3.5 w-3.5" /> {label}
              </span>
            </li>
          ))}
        </ol>

        <div className="ml-auto flex items-center gap-4">
          <StatusSummary counts={counts} total={fillable.length} />
          <button
            onClick={exportJson}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
          >
            <Download className="h-4 w-4" /> Export
          </button>
        </div>
      </header>

      {/* Three panes */}
      <main className="grid flex-1 grid-cols-1 lg:min-h-0 lg:grid-cols-[250px_minmax(0,1fr)_320px] xl:grid-cols-[290px_minmax(0,1fr)_360px]">
        <aside className="max-h-80 min-h-0 border-b border-slate-200 bg-white lg:max-h-none lg:border-b-0 lg:border-r">
          <ChecklistTree blocks={blocks} results={results} selectedId={selectedId} onSelect={setSelectedId} />
        </aside>

        <section className="scroll-thin min-h-0 overflow-y-auto">
          {selected && (
            <ItemDetail
              key={selected.id}
              item={selected}
              result={results[selected.id]}
              photos={photos}
              observations={visit.observations}
              sources={visit.sources}
              flags={visit.flags.filter((f) => f.itemIds.includes(selected.id) && stateOf(f) === "open")}
              onChange={(v) => setValue(selected.id, v)}
              onConfirm={() => confirm(selected.id)}
              onRevert={results[selected.id]?.origin === "user" && visit.results[selected.id] ? () => revert(selected.id) : null}
              onOpenPhoto={(photoId, factKey) => setModal({ photoId, factKey })}
              onShowSegment={showSegment}
              onSelectFlag={(f) => {
                setRightTab("flags");
                selectFlag(f);
              }}
            />
          )}
        </section>

        <aside className="flex max-h-[70vh] min-h-0 flex-col border-t border-slate-200 bg-white lg:max-h-none lg:border-l lg:border-t-0">
          <div className="flex shrink-0 gap-1 border-b border-slate-200 px-3 py-2">
            <TabButton active={rightTab === "flags"} onClick={() => setRightTab("flags")}>
              <FlagIcon className="h-3.5 w-3.5" /> Flags
              <span className={`rounded-full px-1.5 text-[11px] ${openFlags.length ? "bg-rose-100 text-rose-700" : "bg-slate-200 text-slate-600"}`}>
                {openFlags.length}
              </span>
            </TabButton>
            <TabButton active={rightTab === "transcript"} onClick={() => setRightTab("transcript")}>
              <FileText className="h-3.5 w-3.5" /> Transcript
            </TabButton>
          </div>
          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
            {rightTab === "flags" ? (
              <FlagsPanel
                flags={visit.flags}
                stateOf={stateOf}
                activeFlagId={activeFlagId}
                onSelect={selectFlag}
                onAcknowledge={(f) => setAcknowledged((s) => new Set(s).add(f.id))}
              />
            ) : (
              <TranscriptPanel sources={visit.sources} usedSegmentIds={usedSegmentIds} highlightId={highlightSeg} />
            )}
          </div>
        </aside>
      </main>

      {/* Photo strip */}
      <footer className="h-[170px] shrink-0 border-t border-slate-200 bg-white">
        <PhotoStrip
          photos={photos}
          observations={visit.observations}
          slotsOf={slotsOf}
          imageItems={imageItems}
          onOpen={(photoId) => setModal({ photoId })}
          onAdd={addPhotos}
        />
      </footer>

      {modal && modalPhoto && (
        <PhotoModal
          photo={modalPhoto}
          observation={visit.observations[modalPhoto.id]}
          imageItems={imageItems}
          assignedSlots={slotsOf(modalPhoto.id)}
          focusFactKey={modal.factKey}
          onToggleSlot={(slotId) => toggleSlot(modalPhoto.id, slotId)}
          onClose={() => setModal(null)}
        />
      )}

      {toast && (
        <div className="fixed bottom-48 left-1/2 z-40 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
        active ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
      }`}
    >
      {children}
    </button>
  );
}

function StatusSummary({ counts, total }: { counts: Record<ItemStatus, number>; total: number }) {
  const order: ItemStatus[] = ["filled", "conflict", "needs_human", "missing"];
  return (
    <div className="hidden items-center gap-3 md:flex">
      <div className="flex h-2 w-36 overflow-hidden rounded-full bg-slate-100">
        {order.map((s) => (
          <span key={s} className={STATUS_META[s].dot} style={{ width: `${(counts[s] / total) * 100}%` }} />
        ))}
      </div>
      <div className="flex gap-2.5 text-xs text-slate-600">
        {order.map((s) =>
          counts[s] ? (
            <span key={s} className="inline-flex items-center gap-1" title={STATUS_META[s].label}>
              <span className={`h-2 w-2 rounded-full ${STATUS_META[s].dot}`} />
              <span className="tabular-nums">{counts[s]}</span>
              <span className="hidden 2xl:inline">{STATUS_META[s].label.toLowerCase()}</span>
            </span>
          ) : null,
        )}
      </div>
    </div>
  );
}
