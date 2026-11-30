"use client";

import { useEffect, useState } from "react";
import { Lock } from "lucide-react";

export function VaultAuthGate({ forceVisible = false }: { forceVisible?: boolean }) {
  const [locked, setLocked] = useState(forceVisible);
  const [token, setToken] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (forceVisible) return;
    let active = true;
    if (typeof fetch !== "function") return;

    fetch("/api/auth")
      .then((res) => (res && res.ok ? res.json() : null))
      .then((data: { authRequired?: boolean; authenticated?: boolean } | null) => {
        if (active && data?.authRequired && !data.authenticated) {
          setLocked(true);
        }
      })
      .catch(() => {
        // Ignore transient network errors
      });

    return () => {
      active = false;
    };
  }, [forceVisible]);

  if (!locked) return null;

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Invalid access token");
      }
      setLocked(false);
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to unlock vault");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Unlock Waxly Vault"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
    >
      <form
        onSubmit={handleUnlock}
        className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl"
      >
        <div className="mb-3 flex items-center gap-2 text-amber-300">
          <Lock className="h-5 w-5" />
          <h2 className="text-base font-semibold text-white">Vault Locked</h2>
        </div>
        <p className="mb-4 text-xs text-muted-foreground">
          Enter your <code>WAXLY_ACCESS_TOKEN</code> to unlock API access.
        </p>
        <input
          type="password"
          aria-label="Vault access token"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="Access token..."
          className="mb-3 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground focus:border-amber-400/60 focus:outline-none"
        />
        {error && <p className="mb-3 text-xs text-rose-400">{error}</p>}
        <button
          type="submit"
          disabled={!token.trim() || submitting}
          className="w-full rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
        >
          {submitting ? "Unlocking..." : "Unlock Vault"}
        </button>
      </form>
    </div>
  );
}
