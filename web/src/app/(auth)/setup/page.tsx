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

export default function SetupPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [setupToken, setSetupToken] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  // when the initialization state cannot be fetched, do not default to "not initialized" — that would show the setup form to an
  // instance that already has a password, and following it would overwrite the original. Close the entrance instead.
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    api
      .authStatus()
      .then(({ initialized }) => {
        if (initialized) router.replace("/login");
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : t("Unable to connect to the backend service"));
        setUnavailable(true);
      })
      .finally(() => setChecking(false));
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setError(t("The two passwords do not match"));
      return;
    }
    if (password.length < 12) {
      setError(t("Password must be at least 12 characters"));
      return;
    }
    setLoading(true);
    setError("");
    try {
      const { token } = await api.initPassword(password, setupToken.trim());
      auth.setToken(token);
      router.replace("/function/tasks");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Initialization failed"));
    } finally {
      setLoading(false);
    }
  }

  if (checking) return null;

  return (
    <div className="flex min-h-dvh bg-background">
      <AuthBrandPanel variant="setup" />

      <main className="relative flex w-full min-w-0 flex-col lg:w-[56%]">
        <header className="flex h-14 shrink-0 items-center justify-between border-border/60 border-b px-5 md:px-8">
          <div className="flex items-center gap-2.5 lg:hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.svg" alt="Центр" width={28} height={28} className="size-7 rounded-[4px]" />
            <span className="font-semibold text-sm tracking-tight">{APP_CONFIG.name}</span>
          </div>
          <span className="mono-label hidden lg:block">
            {"// "}
            {t("INITIALIZATION")}
          </span>
          <span className="ml-auto flex items-center gap-2 font-mono text-[10px] text-muted-foreground uppercase tracking-[0.08em]">
            <span className="size-1.5 rounded-full bg-warning" />
            {t("FIRST RUN")}
          </span>
        </header>

        <div className="flex flex-1 items-center justify-center px-5 py-12 md:px-8">
          <div className="w-full max-w-[400px]">
            <div className="mb-10 flex items-center gap-4 lg:hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.svg" alt="Центр" width={56} height={56} className="size-14 rounded-[4px]" />
              <div>
                <p className="font-semibold tracking-tight">{APP_CONFIG.name}</p>
                <p className="mono-label mt-1">{t("FIRST-RUN INITIALIZATION")}</p>
              </div>
            </div>

            <p className="mono-label text-primary/80">{t("AUTH // INITIALIZATION")}</p>
            <h1 className="mt-3 font-semibold text-xl tracking-tight">
              {unavailable ? t("Cannot confirm initialization state") : t("Set initial password")}
            </h1>
            <p className="mt-1.5 text-muted-foreground text-xs leading-relaxed">
              {unavailable
                ? t(
                    "The backend or database is temporarily unavailable. To avoid overwriting a password already set on this instance, setup is temporarily closed — restore the service and try again.",
                  )
                : t(
                    "First time using Center? Enter the setup token from the server log, then set a login password for the account (at least 12 characters)",
                  )}
            </p>

            {unavailable ? (
              <div className="mt-8 flex flex-col gap-4">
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
                  type="button"
                  size="lg"
                  className="h-9 w-full font-mono text-[11px] uppercase tracking-[0.12em]"
                  onClick={() => window.location.reload()}
                >
                  {t("Retry")}
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-4">
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between">
                    <Label htmlFor="setup-token" className="mono-label text-foreground/80">
                      {t("Setup token")}
                    </Label>
                    <span className="mono-label text-muted-foreground/50">{t("SERVER LOG")}</span>
                  </div>
                  <Input
                    id="setup-token"
                    value={setupToken}
                    onChange={(e) => setSetupToken(e.target.value)}
                    placeholder={t("Printed in the server log at startup")}
                    autoFocus
                    autoComplete="off"
                    className="h-9 bg-card font-mono"
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between">
                    <Label htmlFor="password" className="mono-label text-foreground/80">
                      {t("New password")}
                    </Label>
                    <span className="mono-label text-muted-foreground/50">{t("MIN 12 CHARS")}</span>
                  </div>
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t("At least 12 characters")}
                    autoComplete="new-password"
                    className="h-9 bg-card"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm" className="mono-label text-foreground/80">
                    {t("Confirm password")}
                  </Label>
                  <Input
                    id="confirm"
                    type="password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    placeholder={t("Enter the password again")}
                    autoComplete="new-password"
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
                  className="mt-1 h-9 w-full font-mono text-[11px] uppercase tracking-[0.12em]"
                  disabled={loading || !setupToken.trim() || !password || !confirm}
                >
                  {loading ? t("Saving...") : t("Set password and sign in")}
                </Button>

                <p className="rounded-[3px] border border-border/70 bg-card px-3 py-2.5 text-[11px] text-muted-foreground leading-relaxed">
                  <span className="mono-label mr-2 text-warning">{t("NOTE")}</span>
                  {t(
                    "Traffic capture is off by default. Enable it in System settings after setup if you need provable HTTP findings — captured traffic is required for findings to prove goals.",
                  )}
                </p>
              </form>
            )}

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
