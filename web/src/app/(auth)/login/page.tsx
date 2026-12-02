"use client";

import { useEffect, useState } from "react";

import { useRouter } from "next/navigation";

import { AuthBrandPanel } from "@/app/(auth)/_components/auth-brand-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { APP_CONFIG } from "@/config/app-config";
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
      <div
        role="status"
        className="console-canvas flex min-h-dvh items-center justify-center gap-3 bg-background font-mono text-[11px] text-muted-foreground uppercase tracking-[0.08em]"
        suppressHydrationWarning
      >
        <span className="size-1.5 animate-pulse rounded-full bg-primary" />
        {t("Checking login state…")}
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh bg-background">
      <AuthBrandPanel />

      <main className="relative flex w-full min-w-0 flex-col lg:w-[56%]">
        <header className="flex h-14 shrink-0 items-center justify-between border-border/60 border-b px-5 md:px-8">
          <div className="flex items-center gap-2.5 lg:hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.svg" alt="Центр" width={28} height={28} className="size-7 rounded-[4px]" />
            <span className="font-semibold text-sm tracking-tight">{APP_CONFIG.name}</span>
          </div>
          <span className="mono-label hidden lg:block">
            {"// "}
            {t("AUTHENTICATION")}
          </span>
          <span className="ml-auto flex items-center gap-2 font-mono text-[10px] text-muted-foreground uppercase tracking-[0.08em]">
            <span className="size-1.5 rounded-full border border-warning bg-warning/30" />
            {t("UNVERIFIED")}
          </span>
        </header>

        <div className="flex flex-1 items-center justify-center px-5 py-12 md:px-8">
          <div className="w-full max-w-[380px]">
            <div className="mb-10 flex items-center gap-4 lg:hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.svg" alt="Центр" width={56} height={56} className="size-14 rounded-[4px]" />
              <div>
                <p className="font-semibold tracking-tight">{APP_CONFIG.name}</p>
                <p className="mono-label mt-1">{t("AUTONOMOUS PENTEST CONSOLE")}</p>
              </div>
            </div>

            <p className="mono-label text-primary/80">{t("AUTH // ACCESS GATE")}</p>
            <h1 className="mt-3 font-semibold text-xl tracking-tight">{t("Sign in")}</h1>
            <p className="mt-1.5 text-muted-foreground text-xs leading-relaxed">
              {t("Welcome back — enter your password to continue")}
            </p>

            <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-5">
              <div className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <Label htmlFor="password" className="mono-label text-foreground/80">
                    {t("Password")}
                  </Label>
                  <span className="mono-label text-muted-foreground/50">{t("REQUIRED")}</span>
                </div>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t("Enter your password")}
                  autoFocus
                  autoComplete="current-password"
                  className="h-9 bg-card"
                />
              </div>
              {error && (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-[3px] border border-danger/30 bg-danger/10 px-3 py-2 text-danger text-xs leading-relaxed"
                >
                  <span className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.08em]">{t("ERR")}</span>
                  {error}
                </p>
              )}
              <Button
                type="submit"
                size="lg"
                className="h-9 w-full font-mono text-[11px] uppercase tracking-[0.12em]"
                disabled={loading || !password}
              >
                {loading ? t("Signing in...") : t("Sign in")}
              </Button>
            </form>

            <div className="mt-10 flex items-center gap-3 font-mono text-[9px] text-muted-foreground/50 uppercase tracking-[0.14em]">
              <span className="h-px flex-1 bg-border/60" />
              {t("SECURE CHANNEL")}
              <span className="h-px flex-1 bg-border/60" />
            </div>
          </div>
        </div>

        <footer className="flex shrink-0 items-center justify-between border-border/60 border-t px-5 py-3 font-mono text-[9px] text-muted-foreground/50 uppercase tracking-[0.1em] md:px-8">
          <span>{APP_CONFIG.copyright}</span>
          <span>
            {t("BUILD")} {APP_CONFIG.version}
          </span>
        </footer>
      </main>
    </div>
  );
}
