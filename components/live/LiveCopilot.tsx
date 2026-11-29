"use client";

import { Camera, ChevronLeft, LoaderCircle, Mic, MicOff, RotateCcw, Send, Volume2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { cx } from "@/lib/ui/meta";

type Progress = { filled: number; total: number; openHigh: number };
type Applied = { itemId: string; label: string; value: string | string[] | null; status: string };
type Status = "idle" | "connecting" | "listening" | "thinking" | "speaking";

/** 24 kHz mono, 80 ms chunks, as Gradium's STT expects for input_format "pcm". */
const SAMPLE_RATE = 24000;
const CHUNK = 1920;
/** End of turn: the 2 s-horizon inactivity probability above this (Gradium's suggested starting point is 0.5). */
const END_OF_TURN = 0.6;

const WORKLET = `class Capture extends AudioWorkletProcessor {
  process(inputs) { const ch = inputs[0] && inputs[0][0]; if (ch) this.port.postMessage(ch.slice(0)); return true; }
}
registerProcessor("capture", Capture);`;

function toBase64Pcm16(samples: Float32Array): string {
  const buf = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  let bin = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function LiveCopilot({ visitId, title, initialProgress, gradium }: { visitId: string; title: string; initialProgress: Progress; gradium: boolean }) {
  const [status, setStatus] = useState<Status>("idle");
  const [partial, setPartial] = useState("");
  const [say, setSay] = useState<string | null>(null);
  const [applied, setApplied] = useState<Applied[]>([]);
  const [progress, setProgress] = useState(initialProgress);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);

  const ws = useRef<WebSocket | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const pending = useRef<Float32Array[]>([]);
  const utterance = useRef("");
  const lastTextAt = useRef(0);
  const muted = useRef(false);
  const asked = useRef<string[]>([]);
  const statusRef = useRef<Status>("idle");
  const setS = (s: Status) => {
    statusRef.current = s;
    setStatus(s);
  };

  // ---- talking back ------------------------------------------------------------------
  const speak = useCallback(
    async (text: string) => {
      setS("speaking");
      muted.current = true; // don't transcribe our own voice
      try {
        if (!gradium) throw new Error("fallback");
        const res = await fetch("/api/voice/tts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
        if (!res.ok) throw new Error("tts failed");
        const url = URL.createObjectURL(await res.blob());
        const audio = new Audio(url);
        await new Promise<void>((resolve) => {
          audio.onended = () => resolve();
          audio.onerror = () => resolve();
          void audio.play().catch(() => resolve());
        });
        URL.revokeObjectURL(url);
      } catch {
        // without Gradium: the browser's own voice, so the loop can still be tried
        if ("speechSynthesis" in window) {
          await new Promise<void>((resolve) => {
            const u = new SpeechSynthesisUtterance(text);
            u.lang = "en-US";
            u.onend = () => resolve();
            u.onerror = () => resolve();
            speechSynthesis.speak(u);
          });
        }
      } finally {
        muted.current = false;
        utterance.current = "";
        setPartial("");
        setS(ws.current?.readyState === WebSocket.OPEN ? "listening" : "idle");
      }
    },
    [gradium],
  );

  // ---- one finished utterance -> checklist update -> next question ------------------------
  const submit = useCallback(
    async (text: string) => {
      const note = text.trim();
      if (!note) return;
      setS("thinking");
      muted.current = true;
      setNotes((n) => [...n.slice(-5), note]);
      setError(null);
      try {
        const res = await fetch(`/api/visits/${visitId}/voice`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text: note, asked: asked.current }),
        });
        const out = await res.json();
        if (!res.ok) throw new Error(out.error ?? "update failed");
        setApplied((a) => [...out.applied, ...a].slice(0, 8));
        setProgress(out.progress);
        setSay(out.say);
        asked.current = [...asked.current, out.say].slice(-10);
        await speak(out.say);
      } catch (err) {
        setError((err as Error).message);
        muted.current = false;
        setS(ws.current?.readyState === WebSocket.OPEN ? "listening" : "idle");
      }
    },
    [speak, visitId],
  );

  // ---- listening: microphone -> Gradium STT websocket -------------------------------------
  const stop = useCallback(() => {
    try {
      ws.current?.send(JSON.stringify({ type: "end_of_stream" }));
    } catch {
      /* socket already closed */
    }
    ws.current?.close();
    ws.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    void audioCtx.current?.close();
    audioCtx.current = null;
    pending.current = [];
    setS("idle");
  }, []);

  const start = useCallback(async () => {
    setError(null);
    setS("connecting");
    try {
      const tok = await fetch("/api/voice/token", { cache: "no-store" });
      if (!tok.ok) throw new Error(tok.status === 503 ? "Voice input isn't available here. Type your notes below." : "Could not start voice input.");
      const { token, wsUrl } = (await tok.json()) as { token: string; wsUrl: string };

      const media = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      stream.current = media;
      const ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
      audioCtx.current = ctx;
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" })));
      const node = new AudioWorkletNode(ctx, "capture");
      ctx.createMediaStreamSource(media).connect(node);

      const socket = new WebSocket(`${wsUrl}?token=${encodeURIComponent(token)}`);
      ws.current = socket;
      socket.onopen = () => {
        socket.send(JSON.stringify({ type: "setup", model_name: "default", input_format: "pcm", json_config: { language: "en" } }));
        setS("listening");
      };
      socket.onmessage = (ev) => {
        const msg = JSON.parse(String(ev.data)) as { type: string; text?: string; message?: string; vad?: { horizon_s: number; inactivity_prob: number }[] };
        if (msg.type === "text" && msg.text && !muted.current) {
          utterance.current = `${utterance.current} ${msg.text}`.trim();
          lastTextAt.current = Date.now();
          setPartial(utterance.current);
        } else if ((msg.type === "step" || msg.type === "vad") && msg.vad?.length) {
          const longest = msg.vad.reduce((a, b) => (b.horizon_s > a.horizon_s ? b : a));
          const quietFor = Date.now() - lastTextAt.current;
          if (longest.inactivity_prob > END_OF_TURN && utterance.current && quietFor > 700 && statusRef.current === "listening") {
            const text = utterance.current;
            utterance.current = "";
            void submit(text);
          }
        } else if (msg.type === "error") {
          setError(`Voice input: ${msg.message}`);
          stop();
        }
      };
      socket.onclose = () => {
        if (statusRef.current === "listening") setS("idle");
      };

      node.port.onmessage = (e: MessageEvent<Float32Array>) => {
        if (muted.current || socket.readyState !== WebSocket.OPEN) return;
        pending.current.push(e.data);
        const total = pending.current.reduce((n, a) => n + a.length, 0);
        if (total < CHUNK) return;
        const merged = new Float32Array(total);
        let off = 0;
        for (const a of pending.current) {
          merged.set(a, off);
          off += a.length;
        }
        pending.current = [];
        socket.send(JSON.stringify({ type: "audio", audio: toBase64Pcm16(merged) }));
      };
    } catch (err) {
      setError((err as Error).message);
      stop();
    }
  }, [stop, submit]);

  useEffect(() => () => stop(), [stop]);

  const addPhoto = async (files: FileList | null) => {
    if (!files?.length) return;
    const form = new FormData();
    for (const f of Array.from(files)) form.append("photos", f);
    setS("thinking");
    try {
      const res = await fetch(`/api/visits/${visitId}/photos`, { method: "POST", body: form });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error ?? "upload failed");
      await submit("I just took a photo. What's next?");
    } catch (err) {
      setError((err as Error).message);
      setS(ws.current ? "listening" : "idle");
    }
  };

  const listening = status === "listening" || status === "connecting";
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col px-4 pb-8">
      <header className="flex h-14 items-center gap-2">
        <Link href={`/visits/${visitId}`} aria-label="Back to the checklist" className="flex size-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100">
          <ChevronLeft className="size-4" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-ink">{title}</div>
          <div className="text-xs text-zinc-500">
            {progress.filled}/{progress.total} filled{progress.openHigh ? ` · ${progress.openHigh} high flags` : ""}
          </div>
        </div>
        <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-medium", gradium ? "bg-emerald-50 text-emerald-700" : "bg-zinc-100 text-zinc-500")}>
          {gradium ? "Voice" : "Text mode"}
        </span>
      </header>

      <section className="mt-6 flex flex-col items-center">
        <button
          type="button"
          onClick={() => (listening ? stop() : void start())}
          disabled={!gradium || status === "thinking" || status === "speaking"}
          aria-label={listening ? "Stop listening" : "Start listening"}
          className={cx(
            "relative flex size-28 items-center justify-center rounded-full text-white shadow-lg transition-colors disabled:opacity-40",
            status === "listening" ? "bg-accent-500" : status === "speaking" ? "bg-emerald-600" : "bg-ink",
          )}
        >
          {status === "listening" && <span className="absolute inset-0 animate-ping rounded-full bg-accent-400/40" />}
          {status === "thinking" || status === "connecting" ? (
            <LoaderCircle className="size-9 animate-spin" />
          ) : status === "speaking" ? (
            <Volume2 className="size-9" />
          ) : listening ? (
            <MicOff className="size-9" />
          ) : (
            <Mic className="size-9" />
          )}
        </button>
        <p className="mt-3 text-sm text-zinc-500">
          {
            {
              idle: gradium ? "Tap and just talk while you walk through the house" : "Voice input isn't available here. Type your notes below.",
              connecting: "Connecting…",
              listening: "Listening…",
              thinking: "Updating the checklist…",
              speaking: "Speaking…",
            }[status]
          }
        </p>
        {partial && <p className="mt-3 text-center text-[15px] leading-relaxed text-ink">“{partial}”</p>}
      </section>

      {say && (
        <section className="mt-6 rounded-2xl border border-zinc-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500">
            Copilot
            <button type="button" onClick={() => void speak(say)} disabled={status !== "idle" && status !== "listening"} className="inline-flex items-center gap-1 hover:text-ink disabled:opacity-40">
              <RotateCcw className="size-3" /> Repeat
            </button>
          </div>
          <p className="mt-1.5 text-[15px] leading-relaxed text-ink">{say}</p>
        </section>
      )}

      {applied.length > 0 && (
        <section className="mt-4">
          <h2 className="text-xs font-medium text-zinc-500">Just filled</h2>
          <ul className="mt-2 space-y-1.5">
            {applied.map((a, i) => (
              <li key={`${a.itemId}-${i}`} className="flex items-baseline justify-between gap-3 rounded-lg bg-white px-3 py-2 text-[13px] ring-1 ring-zinc-200">
                <span className="text-zinc-600">{a.label}</span>
                <span className={cx("text-right font-medium", a.status === "conflict" ? "text-accent-700" : "text-ink")}>
                  {Array.isArray(a.value) ? a.value.join(", ") : a.value}
                  {a.status === "conflict" && " · conflict"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {error && <p className="mt-4 text-sm text-rose-700">{error}</p>}

      <div className="mt-auto pt-8">
        {notes.length > 0 && (
          <ul className="mb-3 space-y-1 text-xs text-zinc-500">
            {notes.slice(-3).map((n, i) => (
              <li key={i} className="truncate">
                You: {n}
              </li>
            ))}
          </ul>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const t = typed;
            setTyped("");
            void submit(t);
          }}
          className="flex gap-2"
        >
          <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-zinc-200 bg-white text-zinc-600 hover:border-zinc-400" aria-label="Take a photo">
            <Camera className="size-4" />
            <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => void addPhoto(e.target.files)} />
          </label>
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="Type a note, or ask “what's missing?”"
            className="h-11 min-w-0 flex-1 rounded-[10px] border border-zinc-200 bg-white px-3 text-sm text-ink outline-none placeholder:text-zinc-400 focus:border-zinc-400"
          />
          <button type="submit" disabled={!typed.trim() || status === "thinking"} aria-label="Send note" className="flex size-11 shrink-0 items-center justify-center rounded-[10px] bg-ink text-white disabled:opacity-40">
            <Send className="size-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
