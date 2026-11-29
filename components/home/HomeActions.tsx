"use client";

import { ArrowUpRight, Plus, X } from "lucide-react";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { NewVisitForm } from "./NewVisitForm";

/** The two things you start from: a new visit (the upload form unfolds right here) or the demo. */
export function HomeActions() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="new-visit">
          <Plus /> New visit
        </Button>
        <ButtonLink href="/visits/demo" variant="secondary">
          Open demo visit <ArrowUpRight />
        </ButtonLink>
      </div>
      {open && (
        <div id="new-visit" className="mt-6 rounded-2xl bg-white px-5 pt-4 shadow-sm ring-1 ring-zinc-200">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-medium text-ink">New site visit</h2>
              <p className="mt-0.5 text-sm text-zinc-500">Upload the photos and the conversation. The checklist fills itself when the visit opens.</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close"
              className="-mr-1.5 rounded-full p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-ink"
            >
              <X className="size-4" />
            </button>
          </div>
          <NewVisitForm />
        </div>
      )}
    </div>
  );
}
