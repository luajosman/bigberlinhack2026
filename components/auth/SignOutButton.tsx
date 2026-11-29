"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";

export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label="Sign out"
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        router.replace("/login");
        router.refresh();
      }}
      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] text-zinc-500 hover:bg-zinc-100 hover:text-ink"
    >
      <LogOut className="size-3.5" />
      <span className="hidden sm:inline">Sign out</span>
    </button>
  );
}
