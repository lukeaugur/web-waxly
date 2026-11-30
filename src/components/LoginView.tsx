"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LogIn, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { ThemeToggle } from "@/components/ThemeToggle";
import { WaxlyLogo } from "@/components/WaxlyLogo";
import { authClient } from "@/lib/authClient";

interface LoginViewProps {
  googleEnabled?: boolean;
  showDevTestHint?: boolean;
}

export function LoginView({
  googleEnabled = false,
  showDevTestHint = process.env.NODE_ENV !== "production",
}: LoginViewProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGoogleSignIn() {
    setError(null);
    setBusy(true);
    try {
      const res = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/",
      });
      if (res?.error) {
        setError(res.error.message ?? "Google sign-in failed.");
        setBusy(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed.");
      setBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "signin") {
        const res = await authClient.signIn.email({
          email: email.trim(),
          password,
        });
        if (res?.error) {
          setError(res.error.message ?? "Invalid email or password.");
          setBusy(false);
          return;
        }
      } else {
        const res = await authClient.signUp.email({
          name: name.trim() || email.split("@")[0] || "Collector",
          email: email.trim(),
          password,
        });
        if (res?.error) {
          setError(res.error.message ?? "Could not create account.");
          setBusy(false);
          return;
        }
      }
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-6 flex items-center justify-between">
        <div className="inline-flex items-center gap-2.5">
          <WaxlyLogo className="h-8 w-8" />
          <span className="text-2xl font-bold tracking-tight text-foreground">Waxly</span>
        </div>
        <ThemeToggle />
      </div>

      <Card className="shadow-lg">
        <CardHeader className="space-y-1">
          <CardTitle className="text-xl">
            {mode === "signin" ? "Sign in to your vault" : "Create your Waxly account"}
          </CardTitle>
          <CardDescription>
            {mode === "signin"
              ? "Access your personal card portfolio, binders, and price tracking."
              : "Start tracking your trading card collection in your own private vault."}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <Button
            type="button"
            variant="outline"
            disabled={busy || !googleEnabled}
            onClick={() => void handleGoogleSignIn()}
            className="h-10 w-full gap-2 font-medium"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="currentColor"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="currentColor"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="currentColor"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            Continue with Google
          </Button>
          {!googleEnabled && (
            <p className="text-center text-xs text-muted-foreground">
              Set <code className="rounded bg-muted px-1 py-0.5">GOOGLE_CLIENT_ID</code> &amp;{" "}
              <code className="rounded bg-muted px-1 py-0.5">GOOGLE_CLIENT_SECRET</code> to enable
              Google Sign-In.
            </p>
          )}

          <div className="relative flex items-center py-1">
            <Separator className="flex-1" />
            <span className="px-3 text-xs uppercase text-muted-foreground">or</span>
            <Separator className="flex-1" />
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
            {mode === "signup" && (
              <div className="space-y-1.5">
                <Label htmlFor="login-name">Name</Label>
                <Input
                  id="login-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Collector Name"
                  autoComplete="name"
                  required
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="login-email">Email</Label>
              <Input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="login-password">Password</Label>
              <Input
                id="login-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                minLength={8}
                required
              />
            </div>

            {error && (
              <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {error}
              </p>
            )}

            <Button type="submit" disabled={busy} className="h-10 w-full gap-2 font-semibold">
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : mode === "signin" ? (
                <LogIn className="h-4 w-4" />
              ) : (
                <UserPlus className="h-4 w-4" />
              )}
              {mode === "signin" ? "Sign In" : "Create Account"}
            </Button>
          </form>

          {showDevTestHint && mode === "signin" && (
            <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">
                  Seeded test user: <strong className="text-foreground">test@waxly.local</strong>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setEmail("test@waxly.local");
                    setPassword("WaxlyTest123!");
                  }}
                  className="h-7 px-2 text-xs text-amber-700 dark:text-amber-300"
                >
                  Fill Test User
                </Button>
              </div>
            </div>
          )}

          <div className="pt-1 text-center text-xs text-muted-foreground">
            {mode === "signin" ? (
              <>
                Don&apos;t have an account?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("signup");
                    setError(null);
                  }}
                  className="font-medium text-amber-700 hover:underline dark:text-amber-300"
                >
                  Create one
                </button>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("signin");
                    setError(null);
                  }}
                  className="font-medium text-amber-700 hover:underline dark:text-amber-300"
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
