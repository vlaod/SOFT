"use client";

import { useEffect, useRef, useState } from "react";

import { useRouter } from "next/navigation";


import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/i18n";
import { api } from "@/lib/api";
import { auth } from "@/lib/auth";

export default function LoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    // Already signed in — go straight to the main UI (static export has no middleware to do this redirect).
    const token = auth.getToken();
    if (token) {
      // localStorage may still hold credentials while the cookie is gone. Sync first, then start a fresh request,
      // so a server-side guard or route cache cannot bounce the redirect back to the login page still in its checking state.
      auth.setToken(token);
      window.location.replace("/function/tasks");
      return;
    }
    api
      .authStatus()
      .then(({ initialized }) => {
        if (!initialized) router.replace("/setup");
      })
      .catch(() => setError(t("Unable to connect to the backend service")))
      .finally(() => setChecking(false));
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const { token } = await api.login("Center", password);
      auth.setToken(token);
      window.location.replace("/function/tasks");
    } catch {
      setError(t("Incorrect username or password"));
    } finally {
      setLoading(false);
    }
  }

  if (checking) {
    return (
      // Prerendered in the build-time locale; the reader's locale may differ for this brief state.
      <div role="status" className="flex min-h-dvh items-center justify-center text-muted-foreground" suppressHydrationWarning>
        {t("Checking login state…")}
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh">
      {/* Left brand panel */}
      <div className="relative hidden flex-col items-center justify-center overflow-hidden bg-primary p-12 text-center lg:flex lg:w-2/5">
        <div className="pointer-events-none absolute -left-24 -top-24 size-96 rounded-full bg-white/5 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-32 -right-20 size-96 rounded-full bg-white/5 blur-2xl" />
        <div className="relative flex items-center justify-center">
          <div className="absolute size-80 rounded-full border border-primary-foreground/10" />
          <div className="absolute size-60 rounded-full border border-primary-foreground/15" />
          <div className="absolute size-40 rounded-full border border-primary-foreground/20" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <picture className="contents">
            <img src="/logo.png" alt="Центр" width={160} height={160} className="relative" />
          </picture>
        </div>
        <h1 className="relative mt-10 text-3xl font-semibold tracking-tight text-primary-foreground">Центр</h1>
        <p className="relative mt-3 max-w-sm text-sm leading-relaxed text-primary-foreground/80">
          {t("Autonomous penetration testing platform")}
        </p>
      </div>

      {/* Right panel */}
      <div className="flex w-full items-center justify-center bg-background p-6 lg:w-3/5">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center justify-center lg:hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="Центр" width={72} height={72} className="relative" />
          </div>
          <div className="space-y-3 text-center">
            <h2 className="text-2xl font-semibold tracking-tight">{t("Sign in")}</h2>
            <p className="text-muted-foreground">
              {t("Welcome back — enter your password to continue")}
            </p>
          </div>
          <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="password">{t("Password")}</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t("Enter your password")}
                autoFocus
                autoComplete="current-password"
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={loading || !password}>
              {loading ? t("Signing in...") : t("Sign in")}
            </Button>
          </form>
        </div>
      </div>

      </div>
  );
}