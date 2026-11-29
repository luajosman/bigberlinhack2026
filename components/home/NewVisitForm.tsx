"use client";

import { FileText, ImagePlus, LoaderCircle, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";

/** Upload photos + a transcript; the new visit opens and fills itself. */
export function NewVisitForm() {
  const router = useRouter();
  const photosInput = useRef<HTMLInputElement>(null);
  const transcriptInput = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [transcript, setTranscript] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!photos.length) return setError("Add at least one photo.");
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.set("title", title || "Site visit");
    for (const p of photos) form.append("photos", p);
    if (transcript) form.set("transcript", transcript);
    try {
      const res = await fetch("/api/visits", { method: "POST", body: form });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error ?? res.statusText);
      router.push(`/visits/${out.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4 py-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <label className="block">
          <span className="text-xs font-medium text-zinc-500">Title</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Keller residence"
            maxLength={120}
            className="mt-1 h-10 w-full rounded-[10px] border border-zinc-200 bg-white px-3 text-sm text-ink outline-none placeholder:text-zinc-400 focus:border-zinc-400"
          />
        </label>
        <div>
          <span className="text-xs font-medium text-zinc-500">Photos</span>
          <button
            type="button"
            onClick={() => photosInput.current?.click()}
            className="mt-1 flex h-10 w-full items-center gap-2 rounded-[10px] border border-dashed border-zinc-300 bg-white px-3 text-left text-sm text-zinc-600 hover:border-zinc-400"
          >
            <ImagePlus className="size-4 shrink-0 text-zinc-400" />
            <span className="truncate">{photos.length ? `${photos.length} photo${photos.length > 1 ? "s" : ""}` : "Choose photos"}</span>
          </button>
          <input
            ref={photosInput}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => setPhotos(Array.from(e.target.files ?? []))}
          />
        </div>
        <div>
          <span className="text-xs font-medium text-zinc-500">Transcript</span>
          <button
            type="button"
            onClick={() => transcriptInput.current?.click()}
            className="mt-1 flex h-10 w-full items-center gap-2 rounded-[10px] border border-dashed border-zinc-300 bg-white px-3 text-left text-sm text-zinc-600 hover:border-zinc-400"
          >
            <FileText className="size-4 shrink-0 text-zinc-400" />
            <span className="truncate">{transcript ? transcript.name : "Reonic .json or .txt"}</span>
          </button>
          <input ref={transcriptInput} type="file" accept=".json,.txt,application/json,text/plain" hidden onChange={(e) => setTranscript(e.target.files?.[0] ?? null)} />
        </div>
      </div>
      <Button type="submit" disabled={busy}>
        {busy ? <LoaderCircle className="animate-spin" /> : <Upload />}
        {busy ? "Uploading…" : "Create & fill checklist"}
      </Button>
      {error && <p className="text-sm text-rose-700 md:col-span-2">{error}</p>}
    </form>
  );
}
