"use client";

import { LoaderCircle, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AuthCard, inputClass } from "@/components/auth/AuthCard";
import { Button } from "@/components/ui/Button";
import { safeNext } from "../login/LoginForm";

export function VerifyForm() {
  const router = useRouter();
  const params = useSearchParams();
  const to = params.get("to") || "your phone";
  const dev = params.get("via") === "dev";
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: code.trim() }) });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error ?? "Verification failed.");
      router.replace(safeNext(params.get("next")));
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const resend = async () => {
    setError(null);
    const res = await fetch("/api/auth/resend", { method: "POST" });
    const out = await res.json().catch(() => ({}));
    if (res.ok) setInfo("A new code is on its way.");
    else setError(out.error ?? "Could not send a new code.");
  };

  return (
    <AuthCard
      title="Enter your code"
      subtitle={
        dev ? (
          <>Vonage isn&apos;t configured yet: in this local dev mode the code is printed to the server log.</>
        ) : (
          <>We sent a 6-digit code by SMS to {to}. If it doesn&apos;t arrive, Vonage calls you with the code.</>
        )
      }
    >
      <form onSubmit={submit} className="space-y-3">
        <label className="block">
          <span className="text-xs font-medium text-zinc-500">Verification code</span>
          <input
            className={`mt-1 ${inputClass} font-mono tracking-[0.3em]`}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{4,10}"
            maxLength={10}
            required
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          />
        </label>
        {error && <p className="text-sm text-rose-700">{error}</p>}
        {info && <p className="text-sm text-emerald-700">{info}</p>}
        <Button type="submit" disabled={busy || code.length < 4} className="mt-2 w-full">
          {busy ? <LoaderCircle className="animate-spin" /> : <ShieldCheck />}
          {busy ? "Verifying…" : "Verify and sign in"}
        </Button>
      </form>
      <div className="mt-5 flex justify-between text-[13px] text-zinc-500">
        <button type="button" onClick={resend} className="hover:text-ink">
          Send a new code
        </button>
        <Link href="/login" className="hover:text-ink">
          Start over
        </Link>
      </div>
    </AuthCard>
  );
}
