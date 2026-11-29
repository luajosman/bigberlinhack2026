"use client";

import { ArrowUp, Camera, Check, ChevronLeft, LoaderCircle, Mic, MicOff, RotateCcw, TriangleAlert, Volume2, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { LogoMark } from "@/components/ui/Logo";
import { StatusIcon } from "@/components/ui/StatusIcon";
import type { AppliedChange } from "@/lib/pipeline/live";
import { cx } from "@/lib/ui/meta";
import { useDictation, type VoiceProblem } from "./useDictation";
import { Waveform } from "./Waveform";

type Progress = { filled: number; total: number; openHigh: number };
type Turn =
  | { id: number; role: "you"; text: string; note: string; photo?: boolean; failed?: boolean }
  | { id: number; role: "copilot"; text: string; applied: AppliedChange[] };
type Busy = "uploading" | "thinking" | "speaking" | null;
type Problem = VoiceProblem & { kind: "voice" | "photo" };

export function LiveCopilot({ visitId, title, initialProgress, gradium }: { visitId: string; title: string; initialProgress: Progress; gradium: boolean }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [progress, setProgress] = useState(initialProgress);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  const [problem, setProblem] = useState<Problem | null>(null);

  const ids = useRef(0);
  const asked = useRef<string[]>([]);
  const speech = useRef<AbortController | null>(null);
  const thread = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const submitRef = useRef<(note: string) => void>(() => {});

  const dictation = useDictation({
    onTurn: (text) => submitRef.current(text),
    // stopped mid-sentence: nothing is lost, the words wait in the box to be edited or sent
    onLeftover: (text) => setTyped((t) => (t.trim() ? `${t.trim()} ${text}` : text)),
    onProblem: (p) => setProblem({ ...p, kind: "voice" }),
  });
  const { pause } = dictation;

  // ---- talking back ------------------------------------------------------------------
  const speak = useCallback(
    async (text: string) => {
      speech.current?.abort();
      const ctrl = new AbortController();
      speech.current = ctrl;
      setBusy("speaking");
      pause(true); // don't transcribe our own voice
      try {
        await playSpeech(text, gradium, ctrl.signal);
      } finally {
        if (speech.current === ctrl) {
          speech.current = null;
          setBusy(null);
          pause(false);
        }
      }
    },
    [gradium, pause],
  );
  const skipSpeech = () => speech.current?.abort();

  // ---- one finished note -> checklist update -> next question ---------------------------
  const submit = useCallback(
    async (note: string, photo?: string) => {
      const text = note.trim();
      if (!text) return;
      const id = ++ids.current;
      setProblem(null);
      setTurns((t) => [...t, { id, role: "you", text: photo ?? text, note: text, photo: !!photo }]);
      setBusy("thinking");
      pause(true);
      try {
        const res = await fetch(`/api/visits/${visitId}/voice`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text, asked: asked.current }),
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(out.error ?? "update failed");
        const reply = ++ids.current;
        // one row per item: several claims in one note can touch the same item
        const applied = [...new Map(((out.applied ?? []) as AppliedChange[]).map((a) => [a.itemId, a])).values()];
        setTurns((t) => [...t, { id: reply, role: "copilot", text: out.say, applied }]);
        setProgress(out.progress);
        asked.current = [...asked.current, out.say].slice(-10);
        await speak(out.say);
      } catch {
        setTurns((t) => t.map((x) => (x.id === id ? { ...x, failed: true } : x)));
        setBusy(null);
        pause(false);
      }
    },
    [pause, speak, visitId],
  );
  useLayoutEffect(() => {
    submitRef.current = (note) => void submit(note);
  }, [submit]);

  const retry = (turn: Extract<Turn, { role: "you" }>) => {
    setTurns((t) => t.filter((x) => x.id !== turn.id));
    void submit(turn.note, turn.photo ? turn.text : undefined);
  };

  const talk = () => {
    setProblem(null);
    void dictation.start();
  };

  const addPhoto = async (files: FileList | null) => {
    if (!files?.length) return;
    const form = new FormData();
    for (const f of Array.from(files)) form.append("photos", f);
    setProblem(null);
    setBusy("uploading");
    pause(true);
    try {
      const res = await fetch(`/api/visits/${visitId}/photos`, { method: "POST", body: form });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error ?? "The upload failed.");
      await submit("I just took a photo. What's next?", files.length > 1 ? `Added ${files.length} photos` : "Added a photo");
    } catch (err) {
      setProblem({ kind: "photo", title: "Couldn't add the photo", detail: (err as Error).message });
      setBusy(null);
      pause(false);
    }
  };

  // keep the newest line in view, word by word
  useEffect(() => {
    const el = thread.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [turns, dictation.text, busy]);

  useEffect(() => () => speech.current?.abort(), []);

  // the note box grows with what's in it (a stopped dictation can leave a long sentence there)
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [typed, dictation.state, busy]);

  const sendTyped = () => {
    const t = typed;
    setTyped("");
    void submit(t);
  };

  const voiceOn = dictation.state !== "off";
  const hearing = (dictation.state === "on" || dictation.state === "closing") && !busy;
  const words = dictation.text ? dictation.text.split(" ") : [];
  const empty = turns.length === 0 && !hearing && !busy;
  const lastCopilot = turns.findLast((t) => t.role === "copilot")?.id;
  const pct = progress.total ? Math.round((progress.filled / progress.total) * 100) : 0;

  return (
    <div className="mx-auto flex h-dvh w-full max-w-md flex-col">
      <header className="shrink-0 px-4">
        <div className="flex h-14 items-center gap-2">
          <Link href={`/visits/${visitId}`} aria-label="Back to the checklist" className="-ml-1.5 flex size-8 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-ink">
            <ChevronLeft className="size-4" />
          </Link>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-ink">{title}</div>
            <div className="text-xs tabular-nums text-zinc-500">
              {progress.filled}/{progress.total} filled{progress.openHigh ? ` · ${progress.openHigh} high flags` : ""}
            </div>
          </div>
          <span className={cx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium", gradium ? "bg-white text-zinc-600 ring-1 ring-zinc-200" : "bg-zinc-100 text-zinc-500")}>
            <span className={cx("size-1.5 rounded-full", hearing ? "animate-pulse bg-accent-500" : gradium ? "bg-emerald-500" : "bg-zinc-400")} />
            {hearing ? "Listening" : gradium ? "Voice" : "Text mode"}
          </span>
        </div>
        <div className="h-0.5 overflow-hidden rounded-full bg-zinc-200/70" role="progressbar" aria-label="Checklist filled" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-ai-gradient transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} />
        </div>
      </header>

      <div ref={thread} className="scroll-thin flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-6">
        {empty ? (
          <div className="m-auto flex max-w-xs flex-col items-center text-center">
            <button
              type="button"
              onClick={talk}
              disabled={!gradium || voiceOn}
              aria-label="Start talking"
              className="relative flex size-24 items-center justify-center rounded-full bg-ink text-cream shadow-[0_14px_36px_rgb(27_29_32/0.22)] transition-transform duration-200 ease-out hover:scale-[1.03] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
            >
              <span aria-hidden className="absolute -inset-2.5 rounded-full ring-1 ring-zinc-200" />
              {voiceOn ? <LoaderCircle className="size-8 animate-spin" /> : <Mic className="size-8" />}
            </button>
            <h1 className="mt-8 text-lg font-medium tracking-tight text-ink">{gradium ? "Tap and talk as you walk" : "Type as you walk"}</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-500">
              {gradium
                ? "Say what you see, room by room. Your words appear as you speak, the checklist fills itself, and the copilot tells you what's still missing."
                : "Voice input isn't available here. Type your notes below and the checklist fills itself."}
            </p>
            <button type="button" onClick={() => void submit("What's still missing?")} className={buttonClass({ variant: "secondary", size: "sm" }, "mt-6")}>
              What&apos;s still missing?
            </button>
          </div>
        ) : (
          <div className="mt-auto space-y-6">
            <div role="log" aria-label="Conversation" className="space-y-6">
              {turns.map((t) =>
                t.role === "you" ? (
                  <div key={t.id} className="flex flex-col items-end">
                    <p className={cx("max-w-[85%] rounded-[20px] rounded-br-md px-3.5 py-2 text-[15px] leading-relaxed text-ink", t.failed ? "bg-rose-50" : "bg-zinc-100")}>
                      {t.photo && <Camera className="mr-1.5 inline size-4 -translate-y-px text-zinc-500" />}
                      {t.text}
                    </p>
                    {t.failed && (
                      <p className="mt-1.5 flex items-center gap-1 text-xs text-rose-700">
                        <TriangleAlert className="size-3" /> Not saved to the checklist ·
                        <button type="button" onClick={() => retry(t)} className="font-medium underline-offset-2 hover:underline">
                          Retry
                        </button>
                      </p>
                    )}
                  </div>
                ) : (
                  <div key={t.id} className="flex gap-3">
                    <LogoMark className="mt-0.5 size-6 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] leading-relaxed text-ink">{t.text}</p>
                      {t.applied.length > 0 && (
                        <ul className="mt-3 divide-y divide-zinc-100 overflow-hidden rounded-[14px] bg-white ring-1 ring-zinc-200">
                          {t.applied.map((a, i) => (
                            <li key={`${a.itemId}-${i}`} className="flex items-center gap-2.5 px-3 py-2 text-[13px]">
                              <StatusIcon status={a.status} />
                              <span className="min-w-0 flex-1 truncate text-zinc-600">{a.label}</span>
                              {/* a conflict keeps the old value, so show the conflict rather than a value you didn't say */}
                              <span className={cx("max-w-[45%] truncate text-right font-medium", a.status === "conflict" ? "text-accent-700" : "text-ink")}>
                                {a.status === "conflict" ? "Conflict · check it" : Array.isArray(a.value) ? a.value.join(", ") : a.value}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {t.id === lastCopilot && (
                        <button
                          type="button"
                          onClick={() => void speak(t.text)}
                          disabled={busy !== null}
                          className="mt-2 inline-flex items-center gap-1 rounded-full py-0.5 text-xs text-zinc-500 hover:text-ink disabled:opacity-40"
                        >
                          <RotateCcw className="size-3" /> Say it again
                        </button>
                      )}
                    </div>
                  </div>
                ),
              )}
            </div>

            {/* what you're saying right now, word by word */}
            {hearing && (
              <div className="flex justify-end">
                <p
                  className={cx(
                    "max-w-[85%] rounded-[20px] rounded-br-md border border-dashed px-3.5 py-2 text-[15px] leading-relaxed",
                    words.length ? "border-zinc-300 bg-white text-ink" : "border-zinc-200 text-zinc-400",
                  )}
                >
                  {words.length
                    ? words.map((w, i) => (
                        <span key={i} className="motion-safe:animate-word-in">
                          {i ? " " : ""}
                          {w}
                        </span>
                      ))
                    : "Listening…"}
                  <span aria-hidden className="ml-0.5 inline-block h-[1.05em] w-0.5 translate-y-[0.2em] animate-pulse rounded-full bg-accent-500" />
                </p>
              </div>
            )}

            {(busy === "thinking" || busy === "uploading") && (
              <div className="flex items-center gap-3">
                <LogoMark className="size-6 shrink-0" />
                <span className="flex gap-1" aria-hidden>
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="size-1.5 animate-pulse rounded-full bg-zinc-400" style={{ animationDelay: `${i * 160}ms` }} />
                  ))}
                </span>
                <span className="text-[13px] text-zinc-500">{busy === "uploading" ? "Uploading the photo…" : "Updating the checklist…"}</span>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="shrink-0 px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {problem && (
          <div role="alert" className="mb-2.5 flex items-start gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-zinc-200">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              {problem.kind === "voice" ? <MicOff className="size-4" /> : <TriangleAlert className="size-4" />}
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-sm font-medium text-ink">{problem.title}</p>
              {problem.detail && <p className="mt-0.5 text-[13px] leading-snug text-zinc-500">{problem.detail}</p>}
              {problem.kind === "voice" && !problem.permanent && (
                <Button size="xs" variant="secondary" onClick={talk} className="mt-2.5">
                  <RotateCcw /> Try again
                </Button>
              )}
            </div>
            <button type="button" onClick={() => setProblem(null)} aria-label="Dismiss" className="-mt-1 -mr-1 flex size-7 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-100 hover:text-ink">
              <X className="size-4" />
            </button>
          </div>
        )}

        {voiceOn || busy ? (
          <LiveBar
            phase={busy === "speaking" ? "speaking" : busy ? busy : dictation.state === "on" ? "listening" : dictation.state === "closing" ? "closing" : "connecting"}
            voiceOn={voiceOn}
            analyser={dictation.analyser}
            canSend={!!dictation.text && !dictation.sending}
            sending={dictation.sending}
            onStop={() => {
              skipSpeech();
              void dictation.stop();
            }}
            onSend={dictation.sendNow}
            onSkip={skipSpeech}
          />
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendTyped();
            }}
            className="flex items-end gap-2"
          >
            <label
              title="Add a photo"
              className="flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-zinc-600 shadow-sm ring-1 ring-zinc-200 transition-colors hover:text-ink hover:ring-zinc-300"
            >
              <Camera className="size-[18px]" />
              <span className="sr-only">Add a photo</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                onChange={(e) => {
                  void addPhoto(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
            <div className="flex min-h-12 min-w-0 flex-1 items-end gap-1 rounded-3xl bg-white py-1.5 pr-1.5 pl-4 shadow-sm ring-1 ring-zinc-200 transition-shadow focus-within:ring-zinc-400">
              <textarea
                ref={input}
                rows={1}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    sendTyped();
                  }
                }}
                placeholder="Type a note or a question"
                enterKeyHint="send"
                aria-label="Note"
                className="scroll-thin min-w-0 flex-1 resize-none bg-transparent py-[7px] text-[15px] leading-[22px] text-ink outline-none placeholder:text-zinc-400 focus-visible:outline-none"
              />
              {typed.trim() || !gradium ? (
                <button type="submit" disabled={!typed.trim()} aria-label="Send note" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-cream transition-opacity disabled:opacity-25">
                  <ArrowUp className="size-[18px]" />
                </button>
              ) : (
                <button type="button" onClick={talk} aria-label="Talk" title="Talk" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-cream hover:bg-zinc-800">
                  <Mic className="size-[18px]" />
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

type Phase = "connecting" | "listening" | "closing" | "uploading" | "thinking" | "speaking";
const PHASE_LABEL: Record<Exclude<Phase, "listening">, string> = {
  connecting: "Starting the microphone…",
  closing: "Catching your last words…",
  uploading: "Uploading the photo…",
  thinking: "Updating the checklist…",
  speaking: "Copilot is speaking",
};

/** The dock while voice is on or the copilot is busy: stop · waveform or status · send now / skip. */
function LiveBar({
  phase,
  voiceOn,
  analyser,
  canSend,
  sending,
  onStop,
  onSend,
  onSkip,
}: {
  phase: Phase;
  voiceOn: boolean;
  analyser: AnalyserNode | null;
  canSend: boolean;
  sending: boolean;
  onStop: () => void;
  onSend: () => void;
  onSkip: () => void;
}) {
  return (
    <div className="flex h-14 items-center gap-2 rounded-full bg-ink p-1.5 text-cream shadow-[0_12px_32px_rgb(27_29_32/0.22)]">
      {voiceOn ? (
        <button
          type="button"
          onClick={onStop}
          disabled={phase === "closing"}
          aria-label="Stop listening"
          title="Stop listening"
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20 disabled:opacity-40"
        >
          <X className="size-5" />
        </button>
      ) : (
        <span className="w-2" />
      )}

      <div className="flex min-w-0 flex-1 items-center gap-2.5 px-1 text-sm text-cream/75">
        {phase === "listening" ? (
          <>
            <span aria-hidden className="size-2 shrink-0 animate-pulse rounded-full bg-accent-500" />
            <Waveform analyser={analyser} className="h-7 min-w-0 flex-1 text-cream/85" />
            <span className="sr-only">Listening</span>
          </>
        ) : (
          <>
            {phase === "speaking" ? <Volume2 className="size-4 shrink-0 animate-pulse" /> : <LoaderCircle className="size-4 shrink-0 animate-spin" />}
            <span className="truncate">{PHASE_LABEL[phase]}</span>
          </>
        )}
      </div>

      {phase === "listening" ? (
        <button
          type="button"
          onClick={onSend}
          disabled={!canSend}
          aria-label="Send now"
          title="Send now"
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-cream text-ink transition-opacity disabled:opacity-30"
        >
          {sending ? <LoaderCircle className="size-5 animate-spin" /> : <Check className="size-5" strokeWidth={2.25} />}
        </button>
      ) : phase === "speaking" ? (
        <button type="button" onClick={onSkip} className="h-11 shrink-0 rounded-full bg-white/10 px-4 text-sm font-medium transition-colors hover:bg-white/20">
          Skip
        </button>
      ) : (
        <span className="w-2" />
      )}
    </div>
  );
}

/** The copilot's answer, in Gradium's voice; the browser's own voice without Gradium. Stops on abort. */
async function playSpeech(text: string, useGradium: boolean, signal: AbortSignal): Promise<void> {
  if (useGradium) {
    try {
      const res = await fetch("/api/voice/tts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }), signal });
      if (res.ok) {
        const url = URL.createObjectURL(await res.blob());
        try {
          const audio = new Audio(url);
          await new Promise<void>((resolve) => {
            audio.onended = () => resolve();
            audio.onerror = () => resolve();
            signal.addEventListener("abort", () => (audio.pause(), resolve()), { once: true });
            void audio.play().catch(() => resolve());
          });
        } finally {
          URL.revokeObjectURL(url);
        }
        return;
      }
    } catch {
      if (signal.aborted) return;
    }
  }
  if (signal.aborted || !("speechSynthesis" in window)) return;
  await new Promise<void>((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    u.onend = () => resolve();
    u.onerror = () => resolve();
    signal.addEventListener("abort", () => (speechSynthesis.cancel(), resolve()), { once: true });
    speechSynthesis.speak(u);
  });
}
