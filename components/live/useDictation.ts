"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/**
 * Live dictation with Gradium's streaming speech-to-text.
 *
 * Microphone → 24 kHz PCM → wss://…/speech/asr. Gradium sends one "text" message per word, about
 * 0.8 s behind the audio, so the words can be shown as they are recognised. A pause (Gradium's VAD)
 * ends a turn, and the words said so far go to `onTurn`.
 *
 * The streaming token only lives ~4 s after it is minted, so it is fetched as the very last step,
 * after the microphone permission prompt (which can take the user much longer than that), and an
 * expired-token rejection is retried once with a fresh token.
 */

export type DictationState = "off" | "connecting" | "on" | "closing";
/** `permanent`: trying again won't help (e.g. no Gradium key on the server) */
export type VoiceProblem = { title: string; detail?: string; permanent?: boolean };

type Options = {
  /** a turn ended (a pause, or `sendNow`): the words said since the last turn */
  onTurn: (text: string) => void;
  /** dictation ended with words that were not sent yet, e.g. the user stopped mid-sentence */
  onLeftover?: (text: string) => void;
  onProblem: (problem: VoiceProblem) => void;
};

/** 24 kHz mono, 80 ms chunks, as Gradium's STT expects for input_format "pcm". */
const SAMPLE_RATE = 24000;
const CHUNK = 1920;
/** End of turn: the longest-horizon inactivity probability above this (Gradium suggests starting at 0.5). */
const END_OF_TURN = 0.6;
/** Gradium's words trail the audio by delay_in_frames (10) × 80 ms; wait that long before cutting a turn by hand. */
const TRAILING_WORDS_MS = 900;
/** How long to wait for the last words after end_of_stream before closing anyway. */
const CLOSE_TIMEOUT_MS = 1500;

const WORKLET = `class Capture extends AudioWorkletProcessor {
  process(inputs) { const ch = inputs[0] && inputs[0][0]; if (ch) this.port.postMessage(ch.slice(0)); return true; }
}
registerProcessor("capture", Capture);`;

type GradiumMessage = {
  type: string;
  text?: string;
  message?: string;
  vad?: { horizon_s: number; inactivity_prob: number }[];
};

export function useDictation(options: Options) {
  const [state, setStateValue] = useState<DictationState>("off");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);

  const opts = useRef(options);
  useLayoutEffect(() => {
    opts.current = options;
  });

  const stateRef = useRef<DictationState>("off");
  const setState = useCallback((s: DictationState) => {
    stateRef.current = s;
    setStateValue(s);
  }, []);

  const ws = useRef<WebSocket | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);
  const media = useRef<MediaStream | null>(null);
  const pending = useRef<Float32Array[]>([]);
  const words = useRef("");
  const lastWordAt = useRef(0);
  /** while the copilot thinks or speaks: send silence instead of the mic, ignore words */
  const paused = useRef(false);
  /** a hand-cut turn is waiting for its trailing words */
  const cutting = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closed = useRef<(() => void) | null>(null);

  const setWords = useCallback((w: string) => {
    words.current = w;
    setText(w);
  }, []);

  /** Close everything. The socket is detached first, so its close event isn't reported as a drop. */
  const teardown = useCallback(() => {
    const socket = ws.current;
    ws.current = null;
    if (socket && socket.readyState <= WebSocket.OPEN) socket.close();
    media.current?.getTracks().forEach((t) => t.stop());
    media.current = null;
    void audioCtx.current?.close().catch(() => {});
    audioCtx.current = null;
    if (cutting.current) clearTimeout(cutting.current);
    cutting.current = null;
    closed.current = null;
    pending.current = [];
    paused.current = false;
    setAnalyser(null);
    setSending(false);
    setWords("");
    setState("off");
  }, [setState, setWords]);

  /** Something broke: keep what was said, close up, tell the user. */
  const fail = useCallback(
    (problem: VoiceProblem) => {
      const left = words.current.trim();
      teardown();
      if (left) opts.current.onLeftover?.(left);
      opts.current.onProblem(problem);
    },
    [teardown],
  );

  const takeTurn = useCallback(() => {
    const said = words.current.trim();
    setWords("");
    setSending(false);
    if (said) opts.current.onTurn(said);
  }, [setWords]);

  /** Mint a token and open the socket. Resolves once Gradium is ready to listen; rejects if it never gets there. */
  const connect = useCallback(async (): Promise<void> => {
    const res = await fetch("/api/voice/token", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      throw new ProblemError(
        res?.status === 503
          ? { title: "Voice input isn't available here", detail: "Type your notes below.", permanent: true }
          : res?.status === 401
            ? { title: "You were signed out", detail: "Sign in again to use voice." }
            : { title: "Can't reach the voice service", detail: "Check your connection and try again." },
      );
    }
    const { token, wsUrl } = (await res.json()) as { token: string; wsUrl: string };
    if (!audioCtx.current) return; // stopped while the token was on its way

    await new Promise<void>((resolve, reject) => {
      let ready = false;
      const socket = new WebSocket(`${wsUrl}?token=${encodeURIComponent(token)}`);
      ws.current = socket;
      socket.onopen = () => {
        socket.send(JSON.stringify({ type: "setup", model_name: "default", input_format: "pcm", json_config: { language: "en" } }));
      };
      socket.onmessage = (ev) => {
        if (ws.current !== socket) return;
        let msg: GradiumMessage;
        try {
          msg = JSON.parse(String(ev.data)) as GradiumMessage;
        } catch {
          return;
        }
        if (msg.type === "ready") {
          ready = true;
          setState("on");
          resolve();
        } else if (msg.type === "text" && msg.text) {
          if (paused.current) return;
          lastWordAt.current = Date.now();
          setWords(`${words.current} ${msg.text}`.trim());
        } else if ((msg.type === "step" || msg.type === "vad") && msg.vad?.length) {
          if (paused.current || cutting.current || stateRef.current !== "on" || !words.current) return;
          const longest = msg.vad.reduce((a, b) => (b.horizon_s > a.horizon_s ? b : a));
          if (longest.inactivity_prob > END_OF_TURN && Date.now() - lastWordAt.current > 700) takeTurn();
        } else if (msg.type === "end_of_stream") {
          closed.current?.();
        } else if (msg.type === "error") {
          const message = cleanGradiumMessage(msg.message);
          if (!ready) {
            ws.current = null;
            socket.close();
            reject(/token/i.test(message) ? new TokenRejected(message) : new ProblemError({ title: "Couldn't start voice", detail: message || undefined }));
          } else {
            fail({ title: "Voice stopped", detail: message || "The voice service closed the session." });
          }
        }
      };
      socket.onclose = () => {
        // closed before it was ready (or stopped while connecting): let start() decide what to say
        if (!ready) return reject(new ProblemError({ title: "Can't reach the voice service", detail: "The connection closed before it was ready. Try again." }));
        if (ws.current !== socket) return;
        if (stateRef.current === "closing") closed.current?.();
        else fail({ title: "Voice connection dropped", detail: "Tap the mic to carry on where you left off." });
      };
    });
  }, [fail, setState, setWords, takeTurn]);

  const start = useCallback(async () => {
    if (stateRef.current !== "off") return;
    const cancelled = () => stateRef.current !== "connecting";
    setState("connecting");
    setWords("");
    try {
      // 1. the microphone, which may wait on the permission prompt
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      media.current = stream;
      if (cancelled()) return teardown();

      // 2. the audio graph: mic → capture worklet (PCM for Gradium) and an analyser (the waveform)
      const ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
      audioCtx.current = ctx;
      await ctx.resume();
      const moduleUrl = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
      await ctx.audioWorklet.addModule(moduleUrl);
      URL.revokeObjectURL(moduleUrl);
      const source = ctx.createMediaStreamSource(stream);
      const node = new AudioWorkletNode(ctx, "capture");
      source.connect(node);
      const meter = ctx.createAnalyser();
      meter.fftSize = 1024;
      source.connect(meter);
      setAnalyser(meter);

      node.port.onmessage = (e: MessageEvent<Float32Array>) => {
        const socket = ws.current;
        if (!socket || socket.readyState !== WebSocket.OPEN || stateRef.current !== "on") return;
        pending.current.push(paused.current ? new Float32Array(e.data.length) : e.data);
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

      // 3. only now the short-lived token and the socket; a rejected token gets one fresh retry
      for (let attempt = 0; ; attempt++) {
        if (cancelled()) return teardown();
        try {
          await connect();
          break;
        } catch (err) {
          if (!(err instanceof TokenRejected) || attempt > 0) throw err;
        }
      }
    } catch (err) {
      // stopped by the user while starting: not a problem worth reporting
      if (stateRef.current === "off") teardown();
      else fail(toProblem(err));
    }
  }, [connect, fail, setState, setWords, teardown]);

  /** Stop listening. The words still in flight are waited for and handed to `onLeftover`. */
  const stop = useCallback(async () => {
    const socket = ws.current;
    if (stateRef.current !== "on" || !socket || socket.readyState !== WebSocket.OPEN) {
      teardown();
      return;
    }
    if (cutting.current) clearTimeout(cutting.current);
    cutting.current = null;
    setState("closing");
    try {
      socket.send(JSON.stringify({ type: "end_of_stream" }));
    } catch {
      /* already closing */
    }
    await new Promise<void>((resolve) => {
      closed.current = resolve;
      setTimeout(resolve, CLOSE_TIMEOUT_MS);
    });
    const left = paused.current ? "" : words.current.trim();
    teardown();
    if (left) opts.current.onLeftover?.(left);
  }, [setState, teardown]);

  /** End the turn now instead of waiting for a pause (after the trailing words arrive). */
  const sendNow = useCallback(() => {
    if (stateRef.current !== "on" || paused.current || cutting.current || !words.current) return;
    setSending(true);
    cutting.current = setTimeout(() => {
      cutting.current = null;
      takeTurn();
    }, TRAILING_WORDS_MS);
  }, [takeTurn]);

  /** While the copilot works or speaks, so it doesn't hear itself. */
  const pause = useCallback((on: boolean) => {
    paused.current = on;
    if (!on) {
      lastWordAt.current = Date.now();
      if (!cutting.current) setWords("");
    }
  }, [setWords]);

  useEffect(() => teardown, [teardown]);

  return { state, text, sending, analyser, start, stop, sendNow, pause };
}

class ProblemError extends Error {
  constructor(readonly problem: VoiceProblem) {
    super(problem.title);
  }
}

/** Gradium turned the streaming token down (usually: expired before the socket opened). */
class TokenRejected extends Error {}

function toProblem(err: unknown): VoiceProblem {
  if (err instanceof ProblemError) return err.problem;
  if (err instanceof TokenRejected) return { title: "Voice session refused", detail: "The voice service didn't accept the session. Try again in a moment." };
  const name = (err as { name?: string })?.name;
  if (name === "NotAllowedError" || name === "SecurityError")
    return { title: "Microphone is blocked", detail: "Allow microphone access for this site in your browser settings, then try again." };
  if (name === "NotFoundError" || name === "OverconstrainedError") return { title: "No microphone found", detail: "Connect a microphone, or type your notes instead." };
  if (name === "NotReadableError") return { title: "Microphone is busy", detail: "Another app is using it. Close that app and try again." };
  return { title: "Couldn't start voice", detail: (err as Error)?.message || undefined };
}

/** Gradium appends a support blurb ("Need more support? …") to its error messages. */
function cleanGradiumMessage(message?: string): string {
  return (message ?? "").split(/\n|Need more support/)[0].trim();
}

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
