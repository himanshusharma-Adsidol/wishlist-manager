"use client";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { safeNext } from "@/lib/session-cookie";

const field =
  "h-11 w-full rounded-ctl border border-line bg-surface px-3.5 text-[0.9375rem] outline-none transition-[border-color,box-shadow] placeholder:text-muted hover:border-line-strong focus:border-ink focus:shadow-[0_0_0_3px_var(--accent-soft)]";

export function LoginForm({ next }: { next: string }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; n: number } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (res.ok) {
        window.location.assign(safeNext(next));
        return;
      }
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      setError((p) => ({ text: j.error ?? "Sign-in failed. Try again.", n: (p?.n ?? 0) + 1 }));
      setPassword("");
    } catch {
      setError((p) => ({ text: "Could not reach the server. Check your connection.", n: (p?.n ?? 0) + 1 }));
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="lg-in" style={{ animationDelay: "160ms" }}>
        <label htmlFor="username" className="mb-1.5 block text-[0.8125rem] font-medium">Username</label>
        <input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
          required
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className={field}
        />
      </div>
      <div className="lg-in" style={{ animationDelay: "220ms" }}>
        <div className="mb-1.5 flex items-baseline justify-between">
          <label htmlFor="password" className="text-[0.8125rem] font-medium">Password</label>
          {caps && <span className="text-[0.75rem] font-medium text-[#b45309]">Caps Lock is on</span>}
        </div>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyUp={(e) => setCaps(e.getModifierState("CapsLock"))}
            className={`${field} pr-16`}
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-pressed={show}
            className="absolute right-1.5 top-1/2 h-8 -translate-y-1/2 rounded-[5px] px-2.5 text-[0.75rem] font-medium text-muted hover:bg-hover hover:text-ink"
          >
            {show ? "Hide" : "Show"}
          </button>
        </div>
      </div>

      <div aria-live="polite" className="min-h-[1.25rem]">
        {error && (
          <p key={error.n} className="lg-shake text-[0.8125rem] font-medium text-[#b42318]">
            {error.text}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={busy || !username || !password}
        className="lg-in group relative flex h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-ctl bg-primary text-[0.9375rem] font-medium text-primary-fg transition-transform duration-150 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
        style={{ animationDelay: "280ms" }}
      >
        <span className="lg-sheen pointer-events-none absolute inset-y-0 -left-1/3 w-1/3" aria-hidden />
        {busy && <Loader2 size={16} className="animate-spin" />}
        {busy ? "Signing in" : "Sign in"}
      </button>
    </form>
  );
}
