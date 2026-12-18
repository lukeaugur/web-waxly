"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Link2, Loader2, ShieldCheck, Unlink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { authClient } from "@/lib/authClient";
import type { LinkedAccountSummary } from "@/lib/betterAuth";

interface AccountSectionProps {
  userName?: string;
  userEmail?: string;
  linkedAccounts?: LinkedAccountSummary[];
  googleEnabled?: boolean;
}

/** Account profile and connected sign-in methods (Email/Password + Google OAuth linking). */
export function AccountSection({
  userName = "",
  userEmail = "",
  linkedAccounts = [{ id: "credential-default", providerId: "credential" }],
  googleEnabled = false,
}: AccountSectionProps) {
  const router = useRouter();
  const [accounts, setAccounts] = useState<LinkedAccountSummary[]>(linkedAccounts);
  const [busyAction, setBusyAction] = useState<"link" | "unlink" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const hasCredential = accounts.some((a) => a.providerId === "credential");
  const googleAccount = accounts.find((a) => a.providerId === "google") ?? null;
  const googleLinked = Boolean(googleAccount);

  async function handleConnectGoogle() {
    setBusyAction("link");
    setError(null);
    setNotice(null);
    try {
      const res = await authClient.linkSocial({
        provider: "google",
        callbackURL: "/settings?tab=account",
      });
      if (res?.error) {
        setError(res.error.message || "Failed to connect Google account.");
        setBusyAction(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to connect Google account.");
      setBusyAction(null);
    }
  }

  async function handleDisconnectGoogle() {
    if (!googleAccount) return;
    setBusyAction("unlink");
    setError(null);
    setNotice(null);
    try {
      const res = await authClient.unlinkAccount({
        accountId: googleAccount.id,
      });
      if (res?.error) {
        setError(res.error.message || "Failed to disconnect Google account.");
      } else {
        setAccounts((prev) => prev.filter((a) => a.id !== googleAccount.id));
        setNotice("Google account disconnected.");
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to disconnect Google account.");
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <Card className="p-0">
      <CardHeader className="flex flex-row items-center gap-3 border-b border-border px-6 py-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-input bg-background text-foreground/90">
          <ShieldCheck className="h-4 w-4" />
        </div>
        <div>
          <CardTitle className="text-base">Account &amp; Connected Sign-In</CardTitle>
          <CardDescription className="text-xs">
            Manage your Waxly profile and link a Google account without signing out.
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 px-6 py-5">
        {(userName || userEmail) && (
          <div className="rounded-xl border border-border bg-muted/30 px-4 py-3 text-xs">
            <p className="font-semibold text-foreground">{userName || "Waxly Collector"}</p>
            {userEmail && <p className="mt-0.5 text-muted-foreground">{userEmail}</p>}
          </div>
        )}

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card/60 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-foreground">Email &amp; Password</p>
              <p className="text-xs text-muted-foreground">
                Local Waxly credentials stored in your vault database.
              </p>
            </div>
            <Badge
              variant="outline"
              className={
                hasCredential
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-border text-muted-foreground"
              }
            >
              {hasCredential ? "Connected" : "Not set"}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card/60 px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="text-sm font-medium text-foreground">Google</p>
                {googleLinked && (
                  <Badge
                    variant="outline"
                    className="gap-1 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    Connected
                  </Badge>
                )}
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {googleLinked
                  ? "You can sign in to this vault with your Google account."
                  : googleEnabled
                    ? "Link your Google account now to sign in with Google in the future."
                    : "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to enable Google sign-in."}
              </p>
            </div>

            {googleLinked ? (
              hasCredential && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busyAction !== null}
                  onClick={() => void handleDisconnectGoogle()}
                  className="h-8 gap-1.5 text-xs"
                >
                  {busyAction === "unlink" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Unlink className="h-3.5 w-3.5" />
                  )}
                  Disconnect
                </Button>
              )
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busyAction !== null || !googleEnabled}
                onClick={() => void handleConnectGoogle()}
                className="h-8 gap-1.5 border-amber-500/40 text-xs text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
              >
                {busyAction === "link" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                Connect Google Account
              </Button>
            )}
          </div>
        </div>

        {error && (
          <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="text-xs text-emerald-600 dark:text-emerald-400" role="status">
            {notice}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
