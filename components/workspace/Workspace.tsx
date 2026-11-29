"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { groupChecklist, isFillable } from "@/lib/checklist/structure";
import { toReonicFormat } from "@/lib/export/reonic";
import type { Flag, ItemResult, ItemSpec, ItemValue, Visit } from "@/lib/types";
import { cx, formatDate, isEmptyValue, isReviewable, reviewStateOf, shortSegmentTitle } from "@/lib/ui/meta";
import { ChecklistNav } from "./checklist/ChecklistNav";
import { evidenceDomId } from "./checklist/EvidenceList";
import { ItemDetail, isTypingTarget } from "./checklist/ItemDetail";
import { PhotoModal } from "./photos/PhotoModal";
import { PhotosView } from "./photos/PhotosView";
import type { UiPhoto } from "./photos/PhotoView";
import { FlagsPanel, type FlagState } from "./rail/FlagsPanel";
import { ResearchPanel } from "./rail/ResearchPanel";
import { TranscriptPanel, type SegmentMarker } from "./rail/TranscriptPanel";
import { ReviewBar, type ReviewCounts } from "./ReviewBar";
import { RunProgress, type RunStage, type RunState } from "./RunProgress";
import { WorkspaceHeader, type WorkspaceView } from "./WorkspaceHeader";

const asArray = (v: ItemValue | undefined): string[] => (Array.isArray(v) ? v : []);

/** AI suggestions at or above this confidence can be accepted for a whole section at once. */
const HIGH_CONFIDENCE = 0.9;

/**
 * The checklist workspace. Two modes:
 * - stored visits (photoBase set): every edit, photo and acknowledgement goes through the API; the server
 *   recomputes the flags and returns them, so what you see is what the planner gets
 * - the in-code demo visit: everything stays local in the browser
 */
export function Workspace({
  visit: initialVisit,
  checklist,
  photoSubjects,
  photoBase,
  readOnly = false,
  banner,
}: {
  visit: Visit;
  checklist: ItemSpec[];
  photoSubjects: Record<string, string>;
  /** URL prefix for stored photos, e.g. /api/visits/<id>/photos; absent for the in-code demo visit */
  photoBase?: string;
  /** a shared view: photos still load from photoBase, but nothing goes to the server and edits stay in the browser */
  readOnly?: boolean;
  /** shown between the header and the workspace, e.g. what a shared view allows */
  banner?: ReactNode;
}) {
  const persisted = !!photoBase && !readOnly;
  const apiBase = `/api/visits/${initialVisit.id}`;
  const blocks = useMemo(() => groupChecklist(checklist), [checklist]);
  const fillable = useMemo(() => checklist.filter(isFillable), [checklist]);
  const imageItems = useMemo(() => checklist.filter((i) => i.type === "image"), [checklist]);
  const toUiPhotos = useCallback(
    (v: Visit): UiPhoto[] => v.photos.map((p) => ({ ...p, subject: photoSubjects[p.id], url: photoBase && p.file ? `${photoBase}/${p.id}` : undefined })),
    [photoBase, photoSubjects],
  );

  const [visit, setVisit] = useState<Visit>(initialVisit);
  const [view, setView] = useState<WorkspaceView>("checklist");
  const [results, setResults] = useState<Record<string, ItemResult>>(initialVisit.results);
  const [photos, setPhotos] = useState<UiPhoto[]>(() => toUiPhotos(initialVisit));
  const [acknowledged, setAcknowledged] = useState<Set<string>>(() => new Set(initialVisit.acknowledgedFlagIds ?? []));
  /** flags that disappeared after a server update: shown as resolved */
  const [resolvedFlags, setResolvedFlags] = useState<Flag[]>([]);
  const [selectedId, setSelectedId] = useState<string>(
    () => fillable.find((i) => initialVisit.results[i.id]?.status === "conflict")?.id ?? fillable[0]?.id,
  );
  const [rightTab, setRightTab] = useState<"flags" | "research" | "transcript">("flags");
  const [researching, setResearching] = useState(false);
  const [highlightSeg, setHighlightSeg] = useState<string | null>(null);
  const [activeFlagId, setActiveFlagId] = useState<string | null>(null);
  const [modal, setModal] = useState<{ photoId: string; factKey?: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [run, setRun] = useState<RunState | null>(null);
  /** items the reviewer wants to clarify with the homeowner; kept per visit in this browser */
  const [followUps, setFollowUps] = useState<Set<string> | null>(null);
  /** numbered source hovered in the item detail or the transcript, scoped to the item it belongs to */
  const [hoveredSource, setHoveredSource] = useState<{ itemId: string; n: number } | null>(null);

  const showToast = useCallback((text: string, ms = 2800) => {
    setToast(text);
    window.setTimeout(() => setToast((t) => (t === text ? null : t)), ms);
  }, []);

  // ---- derived state -------------------------------------------------------
  const resolvedIds = useMemo(() => new Set(resolvedFlags.map((f) => f.id)), [resolvedFlags]);
  const allFlags = useMemo(() => [...visit.flags, ...resolvedFlags.filter((r) => !visit.flags.some((f) => f.id === r.id))], [visit.flags, resolvedFlags]);
  const stateOf = useCallback(
    (f: Flag): FlagState => {
      if (acknowledged.has(f.id)) return "acknowledged";
      if (persisted) return resolvedIds.has(f.id) ? "resolved" : "open";
      if (f.kind === "missing" || f.kind === "conflict") {
        const done = f.itemIds.every((id) => results[id]?.status === "filled" && !isEmptyValue(results[id]?.value));
        if (done) return "resolved";
      }
      return "open";
    },
    [acknowledged, persisted, resolvedIds, results],
  );
  const openFlags = allFlags.filter((f) => stateOf(f) === "open");

  const reviewItems = useMemo(() => checklist.filter(isReviewable), [checklist]);
  const reviewCounts = useMemo<ReviewCounts>(() => {
    const c = { accepted: 0, suggested: 0, open: 0, total: reviewItems.length };
    for (const i of reviewItems) c[reviewStateOf(results[i.id])]++;
    return c;
  }, [reviewItems, results]);
  const requiredOpen = reviewItems.filter((i) => i.required && reviewStateOf(results[i.id]) !== "accepted").length;

  // Follow-up marks live in localStorage until the visit model has a place for them.
  // null = not read yet, so the first save can't overwrite what is stored.
  const followUpKey = `svc:follow-ups:${initialVisit.id}`;
  useEffect(() => {
    let saved: string[] = [];
    try {
      const parsed = JSON.parse(window.localStorage.getItem(followUpKey) ?? "[]");
      if (Array.isArray(parsed)) saved = parsed.filter((x): x is string => typeof x === "string");
    } catch {
      /* storage unavailable: start empty */
    }
    setFollowUps(new Set(saved)); // browser-only storage, read once after hydration
  }, [followUpKey]);
  useEffect(() => {
    if (!followUps) return;
    try {
      window.localStorage.setItem(followUpKey, JSON.stringify([...followUps]));
    } catch {
      /* storage unavailable: marks last for this session only */
    }
  }, [followUpKey, followUps]);
  const followUpIds = useMemo(() => followUps ?? new Set<string>(), [followUps]);
  const toggleFollowUp = useCallback((itemId: string) => {
    setFollowUps((s) => {
      const next = new Set(s ?? []);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  }, []);

  const usedSegmentIds = useMemo(
    () => new Set(Object.values(results).flatMap((r) => r.evidence.flatMap((e) => (e.type === "segment" ? [e.segmentId] : [])))),
    [results],
  );

  const slotsOf = useCallback(
    (photoId: string) => imageItems.filter((it) => asArray(results[it.id]?.value).includes(photoId)).map((it) => it.id),
    [imageItems, results],
  );

  const photoAlerts = photos.filter((p) => slotsOf(p.id).length === 0 || (visit.observations[p.id]?.quality.issues.length ?? 0) > 0).length;

  // "Checklist updated" feedback whenever an edit closes flags
  const prevOpen = useRef(openFlags.length);
  useEffect(() => {
    const diff = prevOpen.current - openFlags.length;
    prevOpen.current = openFlags.length;
    if (diff > 0 && !run?.running) showToast(`Checklist updated · ${diff} flag${diff > 1 ? "s" : ""} resolved`);
  }, [openFlags.length, run?.running, showToast]);

  // ---- server sync ----------------------------------------------------------
  const visitRef = useRef(visit);
  useEffect(() => {
    visitRef.current = visit;
  }, [visit]);

  const applyServerFlags = useCallback((next: Flag[]) => {
    const removed = visitRef.current.flags.filter((f) => !next.some((n) => n.id === f.id));
    setResolvedFlags((r) => {
      const byId = new Map(r.map((f) => [f.id, f]));
      for (const f of removed) byId.set(f.id, f);
      for (const n of next) byId.delete(n.id);
      return [...byId.values()];
    });
    setVisit((prev) => ({ ...prev, flags: next }));
  }, []);

  const loadFromServer = useCallback(
    (v: Visit) => {
      setVisit(v);
      setResults(v.results);
      setPhotos(toUiPhotos(v));
      setAcknowledged(new Set(v.acknowledgedFlagIds ?? []));
      setResolvedFlags([]);
    },
    [toUiPhotos],
  );

  const patchItem = useCallback(
    async (itemId: string, body: { action: "set"; value: ItemValue } | { action: "confirm" } | { action: "revert" }) => {
      try {
        const res = await fetch(`${apiBase}/items/${encodeURIComponent(itemId)}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? res.statusText);
        const out = (await res.json()) as { results: Record<string, ItemResult>; flags: Flag[] };
        setResults((prev) => ({ ...prev, ...out.results }));
        applyServerFlags(out.flags);
      } catch (err) {
        showToast(`Could not save: ${(err as Error).message}`, 4000);
      }
    },
    [apiBase, applyServerFlags, showToast],
  );

  const startRun = useCallback(async () => {
    const startedAt = Date.now();
    setRun({ running: true, startedAt, stages: {} });
    try {
      const res = await fetch(`${apiBase}/run`, { method: "POST" });
      if (!res.ok || !res.body) throw new Error(res.statusText);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let failed: string | undefined;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const events = buf.split("\n\n");
        buf = events.pop() ?? "";
        for (const chunk of events) {
          const line = chunk.split("\n").find((l) => l.startsWith("data: "));
          if (!line) continue;
          const e = JSON.parse(line.slice(6)) as { stage: string; status: "start" | "progress" | "done"; detail?: string };
          if (e.stage === "error") failed = e.detail;
          else if (e.stage !== "save") {
            setRun((r) => (r ? { ...r, stages: { ...r.stages, [e.stage as RunStage]: { status: e.status, detail: e.detail ?? r.stages[e.stage as RunStage]?.detail } } } : r));
          }
        }
      }
      if (failed) throw new Error(failed);
      const data = (await (await fetch(apiBase)).json()) as { visit: Visit };
      loadFromServer(data.visit);
      setRun((r) => (r ? { ...r, running: false, seconds: (Date.now() - startedAt) / 1000 } : r));
    } catch (err) {
      setRun((r) => (r ? { ...r, running: false, error: (err as Error).message } : r));
    }
  }, [apiBase, loadFromServer]);

  // A stored visit that never ran fills itself as soon as it's opened.
  const autoRan = useRef(false);
  useEffect(() => {
    if (persisted && !initialVisit.lastRunId && !autoRan.current) {
      autoRan.current = true;
      void startRun();
    }
  }, [persisted, initialVisit.lastRunId, startRun]);

  // ---- actions --------------------------------------------------------------
  const setValue = (itemId: string, value: ItemValue) => {
    setResults((prev) => {
      const base: ItemResult = prev[itemId] ?? { itemId, value: null, status: "missing", confidence: 0, evidence: [], origin: "pipeline", updatedAt: "" };
      return {
        ...prev,
        [itemId]: { ...base, value, status: isEmptyValue(value) ? "missing" : "filled", origin: "user", confidence: 1, updatedAt: new Date().toISOString() },
      };
    });
    if (persisted) void patchItem(itemId, { action: "set", value });
  };

  const confirm = (itemId: string) => {
    setResults((prev) => ({ ...prev, [itemId]: { ...prev[itemId], status: "filled", origin: "user", updatedAt: new Date().toISOString() } }));
    if (persisted) void patchItem(itemId, { action: "confirm" });
  };

  const revert = (itemId: string) => {
    if (persisted) {
      void patchItem(itemId, { action: "revert" });
      return;
    }
    setResults((prev) => {
      const next = { ...prev };
      if (initialVisit.results[itemId]) next[itemId] = initialVisit.results[itemId];
      else delete next[itemId];
      return next;
    });
  };

  const toggleSlot = (photoId: string, slotId: string) => {
    const cur = asArray(results[slotId]?.value);
    setValue(slotId, cur.includes(photoId) ? cur.filter((x) => x !== photoId) : [...cur, photoId]);
  };

  const addPhotos = async (files: FileList) => {
    if (!persisted) {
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
      return;
    }
    const form = new FormData();
    for (const f of Array.from(files)) form.append("photos", f);
    setToast(`Analysing ${files.length} photo${files.length > 1 ? "s" : ""}…`);
    try {
      const res = await fetch(`${apiBase}/photos`, { method: "POST", body: form });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? res.statusText);
      const out = (await res.json()) as { visit: Visit; added: string[] };
      setResults(out.visit.results);
      setPhotos(toUiPhotos(out.visit));
      setVisit((prev) => ({ ...out.visit, flags: prev.flags }));
      applyServerFlags(out.visit.flags);
      setToast(null);
      if (out.added[0]) setModal({ photoId: out.added[0] });
    } catch (err) {
      showToast(`Upload failed: ${(err as Error).message}`, 4000);
    }
  };

  const acknowledge = (f: Flag) => {
    setAcknowledged((s) => new Set(s).add(f.id));
    if (persisted) {
      void fetch(`${apiBase}/flags/${encodeURIComponent(f.id)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ acknowledged: true }),
      }).catch(() => showToast("Could not save the acknowledgement", 4000));
    }
  };

  const selectItem = (itemId: string) => {
    setSelectedId(itemId);
    setView("checklist");
  };

  // ---- moving through the review ---------------------------------------------
  /** Next item a person still has to look at, after `fromId` in checklist order (wrapping around). */
  const nextToReview = (fromId: string, justAccepted?: string) => {
    const i = reviewItems.findIndex((it) => it.id === fromId);
    const order = i < 0 ? reviewItems : [...reviewItems.slice(i + 1), ...reviewItems.slice(0, i)];
    return order.find((it) => it.id !== justAccepted && reviewStateOf(results[it.id]) !== "accepted") ?? null;
  };

  const acceptAndNext = (itemId: string) => {
    confirm(itemId);
    const next = nextToReview(itemId, itemId);
    if (next) setSelectedId(next.id);
    else showToast("Every answer is accepted. Ready to export for planning.");
  };

  /** Accepts several AI suggestions at once. Stored visits save them one after another, so the flags returned last are current. */
  const acceptMany = async (itemIds: string[]) => {
    if (!itemIds.length) return;
    const now = new Date().toISOString();
    setResults((prev) => {
      const next = { ...prev };
      for (const id of itemIds) if (next[id]) next[id] = { ...next[id], status: "filled", origin: "user", updatedAt: now };
      return next;
    });
    showToast(`Accepted ${itemIds.length} answer${itemIds.length === 1 ? "" : "s"}`);
    if (persisted) for (const id of itemIds) await patchItem(id, { action: "confirm" });
  };

  const selectFlag = (f: Flag) => {
    setActiveFlagId(f.id);
    setRightTab("flags");
    if (f.itemIds[0]) selectItem(f.itemIds[0]);
  };

  const runResearch = async (location: string) => {
    setResearching(true);
    try {
      const res = await fetch(`${apiBase}/research`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ location }) });
      const out = (await res.json()) as { research?: Visit["research"]; flags?: Flag[]; error?: string };
      if (!res.ok || !out.research || !out.flags) throw new Error(out.error ?? res.statusText);
      setVisit((prev) => ({ ...prev, research: out.research }));
      applyServerFlags(out.flags);
      showToast(`Research updated · ${out.research.topics.filter((t) => t.points.length > 0).length} topics`);
    } catch (err) {
      showToast((err as Error).message || "Research failed", 5000);
    } finally {
      setResearching(false);
    }
  };

  const shareVisit = async () => {
    try {
      const res = await fetch(`${apiBase}/share`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      const out = (await res.json()) as { url?: string; expiresAt?: string; error?: string };
      if (!res.ok || !out.url) throw new Error(out.error ?? res.statusText);
      const until = out.expiresAt ? new Date(out.expiresAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "";
      try {
        await navigator.clipboard.writeText(out.url);
        showToast(`Read-only link copied${until ? ` · valid until ${until}` : ""}`, 4000);
      } catch {
        window.prompt("Read-only link (copy it):", out.url);
      }
    } catch (err) {
      showToast((err as Error).message || "Could not create a share link", 5000);
    }
  };

  const showSegment = (segmentId: string) => {
    setRightTab("transcript");
    setHighlightSeg(segmentId);
  };

  const exportJson = () => {
    // Acknowledged flags stay in the export: the planner still needs to know about them.
    const out = toReonicFormat({
      visit,
      checklist,
      results,
      photos,
      observations: visit.observations,
      flags: allFlags.filter((f) => stateOf(f) !== "resolved"),
      acknowledgedFlagIds: acknowledged,
      exportedAt: new Date().toISOString(),
    });
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `checklist-${visit.id}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast(`Exported checklist-${visit.id}.json for planning`);
  };

  const selected = checklist.find((i) => i.id === selectedId);
  const modalPhoto = modal ? photos.find((p) => p.id === modal.photoId) : undefined;
  const nextItem = selected ? nextToReview(selected.id) : null;
  // AI suggestions in the selected item's section that are confident enough to accept in one go
  const sectionConfident = selected
    ? reviewItems.filter(
        (it) =>
          it.segmentId === selected.segmentId &&
          reviewStateOf(results[it.id]) === "suggested" &&
          (results[it.id]?.confidence ?? 0) >= HIGH_CONFIDENCE,
      )
    : [];

  // ---- numbered sources of the selected item ---------------------------------
  const selectedResult = selected ? results[selected.id] : undefined;
  const activeSource = hoveredSource && hoveredSource.itemId === selectedId ? hoveredSource.n : null;
  const markers = useMemo(() => {
    const out: Record<string, SegmentMarker[]> = {};
    selectedResult?.evidence.forEach((ev, i) => {
      if (ev.type === "segment") (out[ev.segmentId] ??= []).push({ n: i + 1, quote: ev.quote });
    });
    return out;
  }, [selectedResult]);
  const markerCount = Object.values(markers).reduce((n, m) => n + m.length, 0);
  const setActiveSource = useCallback(
    (n: number | null) => setHoveredSource(n === null || !selectedId ? null : { itemId: selectedId, n }),
    [selectedId],
  );
  const goToSource = useCallback(
    (n: number) => {
      setActiveSource(n);
      document.getElementById(evidenceDomId(n))?.scrollIntoView({ behavior: "smooth", block: "center" });
    },
    [setActiveSource],
  );

  // ---- J / K: walk the checklist ----------------------------------------------
  const shortcutsEnabled = view === "checklist" && !modal;
  useEffect(() => {
    if (!shortcutsEnabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      const key = e.key.toLowerCase();
      if (key !== "j" && key !== "k") return;
      const i = fillable.findIndex((it) => it.id === selectedId);
      const next = fillable[key === "j" ? Math.min(i + 1, fillable.length - 1) : Math.max(i - 1, 0)];
      if (next) {
        e.preventDefault();
        setSelectedId(next.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcutsEnabled, fillable, selectedId]);

  return (
    <div className="flex min-h-screen flex-col lg:h-screen lg:overflow-hidden">
      <WorkspaceHeader
        title={visit.title}
        date={formatDate(visit.createdAt)}
        view={view}
        onViewChange={setView}
        photoAlerts={photoAlerts}
        onRun={persisted ? () => void startRun() : undefined}
        running={!!run?.running}
        liveHref={persisted ? `/visits/${encodeURIComponent(visit.id)}/live` : undefined}
        onShare={persisted ? () => void shareVisit() : undefined}
      />
      {banner}

      {/* Both views stay mounted so filters, collapsed sections and scroll positions survive switching. */}
      <main
        className={cx(
          view === "checklist" ? "grid" : "hidden",
          "flex-1 grid-cols-1 lg:min-h-0 lg:grid-cols-[272px_minmax(0,1fr)_360px]",
        )}
      >
        <aside aria-label="Checklist" className="max-h-80 min-h-0 border-b border-zinc-200 bg-canvas-muted lg:max-h-none lg:border-b-0 lg:border-r">
          <ChecklistNav blocks={blocks} results={results} selectedId={selectedId} onSelect={setSelectedId} followUps={followUpIds} />
        </aside>

        <section className="scroll-thin min-h-0 overflow-y-auto bg-white">
          {selected && (
            <ItemDetail
              key={selected.id}
              item={selected}
              result={results[selected.id]}
              photos={photos}
              observations={visit.observations}
              sources={visit.sources}
              flags={allFlags.filter((f) => f.itemIds.includes(selected.id) && stateOf(f) === "open")}
              onChange={(v) => setValue(selected.id, v)}
              onAcceptNext={() => acceptAndNext(selected.id)}
              onNext={nextItem ? () => setSelectedId(nextItem.id) : null}
              sectionSuggestions={
                sectionConfident.length >= 2
                  ? { section: shortSegmentTitle(selected.segmentTitle), count: sectionConfident.length, threshold: Math.round(HIGH_CONFIDENCE * 100) }
                  : null
              }
              onAcceptSection={() => void acceptMany(sectionConfident.map((it) => it.id))}
              onRevert={results[selected.id]?.origin === "user" && (persisted || initialVisit.results[selected.id]) ? () => revert(selected.id) : null}
              onOpenPhoto={(photoId, factKey) => setModal({ photoId, factKey })}
              onShowSegment={showSegment}
              onSelectFlag={selectFlag}
              followUp={followUpIds.has(selected.id)}
              onToggleFollowUp={() => toggleFollowUp(selected.id)}
              activeEvidence={activeSource}
              onHoverEvidence={setActiveSource}
              shortcutsEnabled={shortcutsEnabled}
            />
          )}
        </section>

        <aside
          aria-label="Flags and transcript"
          className="flex max-h-[70vh] min-h-0 flex-col border-t border-zinc-200 bg-canvas-muted lg:max-h-none lg:border-l lg:border-t-0"
        >
          <div className="shrink-0 border-b border-zinc-200 px-4 py-3">
            <SegmentedControl
              stretch
              label="Side panel"
              value={rightTab}
              onChange={setRightTab}
              options={[
                { value: "flags", label: "Flags", count: openFlags.length, countTone: "alert" },
                { value: "research", label: "Research", count: visit.research?.topics.filter((t) => t.points.length > 0).length || undefined },
                { value: "transcript", label: "Transcript", count: markerCount || undefined },
              ]}
            />
          </div>
          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
            {rightTab === "flags" ? (
              <FlagsPanel flags={allFlags} stateOf={stateOf} activeFlagId={activeFlagId} onSelect={selectFlag} onAcknowledge={acknowledge} />
            ) : rightTab === "research" ? (
              <ResearchPanel
                research={visit.research}
                flags={openFlags}
                enabled={persisted}
                running={researching}
                onRun={(loc) => void runResearch(loc)}
                onSelectFlag={selectFlag}
                onShowSegment={showSegment}
              />
            ) : (
              <TranscriptPanel
                sources={visit.sources}
                usedSegmentIds={usedSegmentIds}
                highlightId={highlightSeg}
                markers={markers}
                activeMarker={activeSource}
                onHoverMarker={setActiveSource}
                onSelectMarker={goToSource}
              />
            )}
          </div>
        </aside>
      </main>

      <main className={cx(view === "photos" ? "block" : "hidden", "scroll-thin flex-1 lg:min-h-0 lg:overflow-y-auto")}>
        <PhotosView
          photos={photos}
          observations={visit.observations}
          imageItems={imageItems}
          results={results}
          slotsOf={slotsOf}
          onOpen={(photoId) => setModal({ photoId })}
          onAdd={(files) => void addPhotos(files)}
        />
      </main>

      <ReviewBar
        counts={reviewCounts}
        openFlags={openFlags.length}
        requiredOpen={requiredOpen}
        questions={openFlags.filter((f) => f.askHomeowner)}
        followUps={checklist.filter((i) => followUpIds.has(i.id))}
        onShowFlags={() => {
          setView("checklist");
          setRightTab("flags");
        }}
        onSelectItem={selectItem}
        onToggleFollowUp={toggleFollowUp}
        onExport={exportJson}
      />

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

      {run && <RunProgress run={run} onClose={() => setRun(null)} />}

      {toast && (
        <div role="status" className="fixed bottom-20 left-1/2 z-40 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm font-medium text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
