import { APP_CONFIG } from "@/config/app-config";
import { t } from "@/i18n";

/**
 * Shared left-hand brand panel for the authentication screens.
 * Dark targeting-console treatment: crosshair mark, radar rings and frame metadata.
 */
export function AuthBrandPanel({ variant = "login" }: { variant?: "login" | "setup" }) {
  return (
    <aside className="console-canvas relative hidden shrink-0 overflow-hidden border-border/70 border-r bg-sidebar lg:flex lg:w-[44%] lg:flex-col">
      {/* oversized radar rings bleeding off the frame */}
      <div aria-hidden="true" className="pointer-events-none absolute -top-40 -right-48 size-[42rem]">
        <div className="absolute inset-0 rounded-full border border-primary/[0.07]" />
        <div className="absolute inset-16 rounded-full border border-primary/[0.09]" />
        <div className="absolute inset-32 rounded-full border border-primary/[0.12]" />
        <div className="absolute inset-48 rounded-full border border-primary/[0.16] border-dashed" />
        <div className="absolute top-1/2 left-0 h-px w-full bg-primary/10" />
        <div className="absolute top-0 left-1/2 h-full w-px bg-primary/10" />
      </div>
      <div
        aria-hidden="true"
        className="absolute -bottom-48 -left-40 size-[30rem] rounded-full border border-border/40"
      />

      <header className="relative z-10 flex items-center justify-between border-border/60 border-b px-8 py-4">
        <span className="mono-label text-primary/80">
          {"// "}
          {t("TARGET CONSOLE")}
        </span>
        <span className="flex items-center gap-2 font-mono text-[10px] text-muted-foreground uppercase tracking-[0.08em]">
          <span className="size-1.5 rounded-full bg-primary shadow-[0_0_8px_var(--primary)]" />
          {t("OPERATIONAL")}
        </span>
      </header>

      <div className="relative z-10 flex flex-1 flex-col justify-center px-10 xl:px-14">
        <div className="relative mb-12 flex size-52 items-center justify-center overflow-hidden border border-primary/20 bg-background/40">
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-60 [background-image:linear-gradient(to_right,var(--grid-line)_1px,transparent_1px),linear-gradient(to_bottom,var(--grid-line)_1px,transparent_1px)] [background-size:16px_16px]"
          />
          <div aria-hidden="true" className="absolute inset-6 rounded-full border border-primary/10" />
          <div aria-hidden="true" className="absolute inset-12 rounded-full border border-primary/20 border-dashed" />
          <div aria-hidden="true" className="absolute top-1/2 left-0 h-px w-full bg-primary/15" />
          <div aria-hidden="true" className="absolute top-0 left-1/2 h-full w-px bg-primary/15" />
          <div
            aria-hidden="true"
            className="auth-scan absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-primary/70 to-transparent"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="Центр" width={132} height={132} className="relative size-[7.5rem]" />
          <span className="absolute top-2 left-2 size-2 border-primary/60 border-t border-l" />
          <span className="absolute top-2 right-2 size-2 border-primary/60 border-t border-r" />
          <span className="absolute bottom-2 left-2 size-2 border-primary/60 border-b border-l" />
          <span className="absolute right-2 bottom-2 size-2 border-primary/60 border-r border-b" />
        </div>

        <p className="mono-label mb-3 text-primary/70">
          {"// "}
          {variant === "setup" ? t("FIRST-RUN INITIALIZATION") : t("SECURE ACCESS GATE")}
        </p>
        <h1 className="font-semibold text-[2rem] text-sidebar-foreground leading-none tracking-tight">
          {APP_CONFIG.name}
        </h1>
        <p className="mt-4 max-w-sm text-muted-foreground text-sm leading-relaxed">
          {t("Autonomous penetration testing platform")}
        </p>

        <dl className="mt-12 grid max-w-sm grid-cols-2 gap-px overflow-hidden border border-border/60 bg-border/60 font-mono text-[10px] uppercase tracking-[0.06em]">
          <div className="bg-sidebar px-3 py-2.5">
            <dt className="text-muted-foreground/70">{t("BUILD")}</dt>
            <dd className="mt-1 text-sidebar-foreground">v{APP_CONFIG.version}</dd>
          </div>
          <div className="bg-sidebar px-3 py-2.5">
            <dt className="text-muted-foreground/70">{t("MODE")}</dt>
            <dd className="mt-1 text-primary">{t("AUTONOMOUS")}</dd>
          </div>
          <div className="bg-sidebar px-3 py-2.5">
            <dt className="text-muted-foreground/70">{t("CHANNEL")}</dt>
            <dd className="mt-1 text-sidebar-foreground">HTTP / API</dd>
          </div>
          <div className="bg-sidebar px-3 py-2.5">
            <dt className="text-muted-foreground/70">{t("STATUS")}</dt>
            <dd className="mt-1 text-success">{t("READY")}</dd>
          </div>
        </dl>
      </div>

      <footer className="relative z-10 flex items-center justify-between border-border/60 border-t px-8 py-4 font-mono text-[9px] text-muted-foreground/60 uppercase tracking-[0.1em]">
        <span>{APP_CONFIG.copyright}</span>
        <span>
          {t("NODE")} {"//"} 01
        </span>
      </footer>
    </aside>
  );
}
