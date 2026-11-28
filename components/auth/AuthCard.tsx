import { LogoMark } from "@/components/ui/Logo";

export function AuthCard({ title, subtitle, children }: { title: string; subtitle: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-[380px]">
        <div className="flex items-center gap-2.5">
          <LogoMark />
          <span className="text-[15px] font-medium tracking-[-0.01em] text-ink">Site Visit Copilot</span>
        </div>
        <h1 className="mt-10 text-2xl font-normal tracking-[-0.02em] text-ink">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-500">{subtitle}</p>
        <div className="mt-8">{children}</div>
      </div>
    </div>
  );
}

export const inputClass =
  "h-11 w-full rounded-[10px] border border-zinc-200 bg-white px-3.5 text-[15px] text-ink outline-none placeholder:text-zinc-400 focus:border-zinc-400";
