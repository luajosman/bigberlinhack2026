import { Wordmark } from "@/components/ui/Logo";

/** Sign-in layout: the form on the canvas, and on wide screens Reonic's sunset panel beside it. */
export function AuthCard({ title, subtitle, children }: { title: string; subtitle: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-[380px]">
          <Wordmark />
          <h1 className="mt-10 text-[28px] font-normal tracking-[-0.02em] text-ink">{title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-500">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </div>
      <div className="hidden p-3 lg:block">
        <div className="bg-ai-mesh flex h-full flex-col justify-end rounded-3xl p-12">
          <p className="relative max-w-md text-[34px] font-normal leading-[1.1] tracking-[-0.02em] text-ink">
            Every answer shows its source.
          </p>
          <p className="relative mt-3 max-w-sm text-[15px] leading-relaxed text-ink/70">
            Photos and the conversation from a site visit, turned into the installer checklist in Reonic.
          </p>
        </div>
      </div>
    </div>
  );
}

export const inputClass =
  "h-11 w-full rounded-[10px] border border-zinc-200 bg-white px-3.5 text-[15px] text-ink outline-none placeholder:text-zinc-400 focus:border-zinc-400";
