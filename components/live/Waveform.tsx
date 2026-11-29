"use client";

import { useEffect, useRef } from "react";

const BAR = 3;
const GAP = 3;
/** a new bar every 60 ms, scrolling in from the right */
const STEP_MS = 60;

/** The microphone's loudness as scrolling bars, drawn in the element's text colour. */
export function Waveform({ analyser, className }: { analyser: AnalyserNode | null; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const samples = analyser ? new Uint8Array(analyser.fftSize) : null;
    let levels: number[] = [];
    let last = 0;
    let frame = 0;

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const dpr = window.devicePixelRatio || 1;
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
      }
      const count = Math.max(1, Math.floor((w + GAP) / (BAR + GAP)));

      if (now - last >= STEP_MS) {
        last = now;
        let rms = 0;
        if (analyser && samples) {
          analyser.getByteTimeDomainData(samples);
          for (const s of samples) rms += ((s - 128) / 128) ** 2;
          rms = Math.sqrt(rms / samples.length);
        }
        // speech sits around 0.02-0.2 RMS; lift it and drop the noise floor
        levels.push(Math.min(1, Math.max(0, Math.sqrt(rms) - 0.06) * 2.6));
        if (levels.length > count) levels = levels.slice(-count);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = getComputedStyle(el).color;
      const offset = count - levels.length;
      for (let i = 0; i < count; i++) {
        const level = i >= offset ? levels[i - offset] : 0;
        const bh = Math.max(BAR, level * h);
        ctx.globalAlpha = i >= offset ? 1 : 0.35;
        ctx.beginPath();
        ctx.roundRect(i * (BAR + GAP), (h - bh) / 2, BAR, bh, BAR / 2);
        ctx.fill();
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [analyser]);

  return <canvas ref={canvas} aria-hidden className={className} />;
}
