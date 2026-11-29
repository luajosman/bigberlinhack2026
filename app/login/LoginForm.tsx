"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AuthCard, inputClass } from "@/components/auth/AuthCard";
import { Button } from "@/components/ui/Button";

/** Where sign-in lands without a deep link: a real visit with full pipeline results, not the in-code sample. */
export const LANDING_PATH = "/visits/hoffmann";

/** Only same-site paths are allowed as a post-login target (no open redirects). */
export function safeNext(next: string | null): string {
  return next && next !== "/" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : LANDING_PATH;
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error ?? "Sign-in failed.");
      router.push(`/verify?next=${encodeURIComponent(safeNext(params.get("next")))}&to=${encodeURIComponent(out.phoneHint ?? "")}&via=${out.channel}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <AuthCard title="Sign in" subtitle="Customer photos and conversations are personal data. Sign-in needs your password and a code sent to your phone.">
      <form onSubmit={submit} className="space-y-3">
        <label className="block">
          <span className="text-xs font-medium text-zinc-500">Email or username</span>
          <input className={`mt-1 ${inputClass}`} type="text" autoCapitalize="none" spellCheck={false} autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-zinc-500">Password</span>
          <input className={`mt-1 ${inputClass}`} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p className="text-sm text-rose-700">{error}</p>}
        <Button type="submit" disabled={busy} className="mt-2 w-full">
          {busy && <LoaderCircle className="animate-spin" />}
          {busy ? "Checking…" : "Continue"}
        </Button>
      </form>
    </AuthCard>
  );
}
