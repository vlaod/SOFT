"use client";

import * as React from "react";

import Link from "next/link";

import {
  ActivityIcon,
  ArrowUpRightIcon,
  BugIcon,
  ClockIcon,
  NetworkIcon,
  ShieldCheckIcon,
  TargetIcon,
  ZapIcon,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Progress } from "@/components/ui/progress";
import { t } from "@/i18n";
import { api } from "@/lib/api";
import { formatTokens } from "@/lib/format";
import { setVisibleInterval } from "@/lib/polling";
import type {
  Activity,
  Agent,
  ConvTokenSummary,
  Finding,
  InterceptPending,
  LLMProfile,
  MCPServer,
  Settings,
  SkillItem,
  Stats,
  Task,
  TokenTotal,
  Tool,
  TrafficExchange,
  UsageStats,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { useActiveCompany } from "@/stores/company/company-store";

// ── chart constants ───────────────────────────────────────────────────────────

const dailyTrendConfig = {
  input: { label: t("Input"), color: "var(--chart-1)" },
  output: { label: t("Output"), color: "var(--chart-5)" },
  cacheRead: { label: t("Cache read"), color: "var(--chart-2)" },
} satisfies ChartConfig;

// ── helpers ──────────────────────────────────────────────────────────────────

function fmtRel(ts?: string | number): string {
  if (!ts) return "—";
  const ms = Date.now() - (typeof ts === "number" ? ts * 1000 : Date.parse(ts as string));
  const s = Math.floor(ms / 1000);
  if (s < 60) return t("{n}s ago", { n: s });
  const m = Math.floor(s / 60);
  if (m < 60) return t("{n}m ago", { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t("{n}h ago", { n: h });
  return t("{n}d ago", { n: Math.floor(h / 24) });
}

const ASSET_TYPE_LABELS: Record<string, string> = {
  root_domain: t("Root domain"),
  ip: "IP",
  subdomain: t("Subdomain"),
  app: t("App"),
  service: t("Service"),
  endpoint: t("Endpoint"),
};

const ASSET_COLORS: Record<string, string> = {
  root_domain: "bg-chart-1",
  ip: "bg-chart-5",
  subdomain: "bg-chart-3",
  app: "bg-chart-4",
  service: "bg-chart-2",
  endpoint: "bg-chart-1/60",
};

function statusColor(code: number): string {
  if (code < 300) return "text-success";
  if (code < 400) return "text-info";
  if (code < 500) return "text-warning";
  return "text-danger";
}

function statusBg(code: number): string {
  if (code < 300) return "bg-success";
  if (code < 400) return "bg-info";
  if (code < 500) return "bg-warning";
  return "bg-danger";
}

// ── sub-components ────────────────────────────────────────────────────────────

function LiveDot({ className }: { className?: string }) {
  return <span className={cn("inline-block size-1.5 shrink-0 animate-pulse rounded-full bg-primary", className)} />;
}

function SectionTitle({
  icon: Icon,
  children,
  sub,
}: {
  icon: React.ElementType;
  children: React.ReactNode;
  sub?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center justify-between border-border/60 border-b pb-2.5">
      <div className="mono-label flex items-center gap-1.5 text-foreground/80">
        <Icon className="size-3.5 text-primary/70" />
        {children}
      </div>
      {sub && <span className="font-mono text-[9px] text-muted-foreground tabular-nums tracking-[0.06em]">{sub}</span>}
    </div>
  );
}

// ── page ─────────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  // The sidebar's company switcher narrows the finding-derived panels to that
  // company (server-side `company` filter). Undefined means all companies.
  const company = useActiveCompany();
  // data state
  const [tasks, setTasks] = React.useState<Task[]>([]);
  const [findings, setFindings] = React.useState<Finding[]>([]);
  const [stats, setStats] = React.useState<Stats | null>(null);
  const [settings, setSettings] = React.useState<Settings | null>(null);
  const [pending, setPending] = React.useState<InterceptPending[]>([]);
  const [activity, setActivity] = React.useState<Activity[]>([]);
  const [tokens, setTokens] = React.useState<TokenTotal | null>(null);
  const [convTokens, setConvTokens] = React.useState<ConvTokenSummary[]>([]);
  const [usageStats, setUsageStats] = React.useState<UsageStats | null>(null);
  const [assetCounts, setAssetCounts] = React.useState<Record<string, number>>({});
  const [traffic, setTraffic] = React.useState<TrafficExchange[]>([]);
  const [agents, setAgents] = React.useState<Agent[]>([]);
  const [mcpServers, setMcpServers] = React.useState<MCPServer[]>([]);
  const [skills, setSkills] = React.useState<SkillItem[]>([]);
  const [tools, setTools] = React.useState<Tool[]>([]);
  const [llmProfiles, setLLMProfiles] = React.useState<LLMProfile[]>([]);

  // The task list is the most expensive dashboard source. Poll it independently
  // so a large history cannot hold back every other dashboard panel.
  React.useEffect(() => {
    let alive = true;
    let loading = false;
    let signature = "";
    const load = async () => {
      if (loading) return;
      loading = true;
      try {
        const tr = await api.tasks();
        if (!alive) return;
        const nextSignature = JSON.stringify(tr.tasks);
        if (nextSignature !== signature) {
          signature = nextSignature;
          setTasks(tr.tasks);
        }
      } catch {
        /* transient errors — next poll retries */
      } finally {
        loading = false;
      }
    };
    void load();
    const stopPolling = setVisibleInterval(load, 5000);
    return () => {
      alive = false;
      stopPolling();
    };
  }, []);

  // The remaining fast sources stay batched so one poll causes a single render.
  React.useEffect(() => {
    let alive = true;
    let loading = false;
    const load = async () => {
      if (loading) return;
      loading = true;
      try {
        const [findings, stats, settings, pending, activity, tokens, conversationTokens] = await Promise.all([
          api.findings(undefined, company),
          api.stats(),
          api.settings(),
          api.interceptPending(),
          api.activity(undefined, { limit: 30 }),
          api.tokenStats(),
          api.conversationTokens(),
        ]);
        if (!alive) return;
        setFindings(findings);
        setStats(stats);
        setSettings(settings);
        setPending(pending);
        setActivity(activity.items);
        setTokens(tokens.total ?? null);
        setConvTokens(conversationTokens);
      } catch {
        // Preserve stale data and retry on the next interval.
      } finally {
        loading = false;
      }
    };
    void load();
    const stopPolling = setVisibleInterval(load, 5000);
    return () => {
      alive = false;
      stopPolling();
    };
  }, [company]);

  // slow poll: traffic, assets, system-static (every 15s)
  React.useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const [traf, counts, agentList, mcpList, skillList, toolList, profileList, usage] = await Promise.all([
          api.traffic(0, 50),
          api.assetCounts(),
          api.agents(),
          api.mcpServers(),
          api.skills(),
          api.tools(),
          api.llmProfiles(),
          api.usageStats(365),
        ]);
        if (!alive) return;
        setTraffic(traf.exchanges ?? []);
        setAssetCounts(counts ?? {});
        setAgents(agentList);
        setMcpServers(mcpList);
        setSkills(skillList);
        setTools(toolList);
        setLLMProfiles(profileList);
        setUsageStats(usage);
      } catch {
        /* transient errors */
      }
    };
    void load();
    const stopPolling = setVisibleInterval(load, 15000);
    return () => {
      alive = false;
      stopPolling();
    };
  }, []);

  // ── derived ───────────────────────────────────────────────────────────────

  const tasksByStatus = React.useMemo(() => {
    const m: Record<string, number> = {};
    for (const t of tasks) m[t.status] = (m[t.status] ?? 0) + 1;
    return m;
  }, [tasks]);

  const findingsBySev = React.useMemo(() => {
    const m = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const f of findings) {
      if (f.severity in m) m[f.severity as keyof typeof m]++;
    }
    return m;
  }, [findings]);

  const sortedTasks = React.useMemo(
    () =>
      [...tasks]
        .sort((a, b) => (b.last_activity_unix ?? b.created_unix ?? 0) - (a.last_activity_unix ?? a.created_unix ?? 0))
        .slice(0, 5),
    [tasks],
  );

  const recentFindings = React.useMemo(
    () => [...findings].sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts)).slice(0, 8),
    [findings],
  );

  const recentActivity = React.useMemo(
    () =>
      [...activity]
        .filter((a) => a.kind !== "usage")
        .sort((a, b) => b.seq - a.seq)
        .slice(0, 6),
    [activity],
  );

  const totalAssets = React.useMemo(() => Object.values(assetCounts).reduce((a, b) => a + b, 0), [assetCounts]);

  // asset type breakdown
  const assetByType = React.useMemo(() => {
    return Object.entries(assetCounts)
      .filter(([, n]) => n > 0)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 8);
  }, [assetCounts]);

  const assetMax = assetByType[0]?.[1] ?? 1;

  // traffic status code breakdown
  const trafficByCodes = React.useMemo(() => {
    const m: Record<number, number> = {};
    for (const e of traffic) {
      const bucket = Math.floor(e.status / 100) * 100;
      m[bucket] = (m[bucket] ?? 0) + 1;
    }
    return Object.entries(m)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([code, n]) => ({ code: Number(code), n }));
  }, [traffic]);

  const trafficMax = Math.max(...trafficByCodes.map((x) => x.n), 1);
  const recentTraffic = [...traffic].sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts)).slice(0, 5);

  // system
  const activeProfile = llmProfiles.find((p) => p.is_default);
  const enabledTools = tools.filter((t) => t.enabled);
  const pendingCount = pending.length;
  const healthScore =
    (stats?.llm_configured ? 40 : 0) + (settings?.traffic_capture ? 40 : 0) + (pendingCount === 0 ? 20 : 0);

  // ── token stats per LLM profile ──────────────────────────────────────────
  // tasks whose llm_profile_id is null/undefined used the active default profile
  const defaultProfileId = activeProfile ? Number(activeProfile.id) : null;

  // Data source toggle: old = activity (task.tokens + conversations), new = the llm_usage metering ledger.
  const [tokenVersion, setTokenVersion] = React.useState<"old" | "new">("old");
  // selected profile tab: "all" = all; number = specific profile id
  const [tokenTab, setTokenTab] = React.useState<number | null | "all">("all");
  // day range for the daily bar chart
  const [tokenDays, setTokenDays] = React.useState<7 | 30 | 90 | 180 | 365>(30);

  // profile name → id, mapping llm_usage profile_name to the existing profile tabs.
  const profileIdByName = React.useMemo(() => {
    const m = new Map<string, number>();
    for (const p of llmProfiles) m.set(p.name, Number(p.id));
    return m;
  }, [llmProfiles]);

  type Bucket = { input: number; output: number; cacheRead: number; cacheWrite: number; taskCount: number };

  // Old: bucketed by profile (task.tokens from activity + conversation usage).
  const tokenByProfileOld = React.useMemo<Map<number | null, Bucket>>(() => {
    const m = new Map<number | null, Bucket>();
    const fold = (key: number | null, inp: number, out: number, cr: number, cw: number, addTask: boolean) => {
      const prev = m.get(key) ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, taskCount: 0 };
      m.set(key, {
        input: prev.input + inp,
        output: prev.output + out,
        cacheRead: prev.cacheRead + cr,
        cacheWrite: prev.cacheWrite + cw,
        taskCount: prev.taskCount + (addTask ? 1 : 0),
      });
    };
    for (const t of tasks) {
      fold(
        t.llm_profile_id ?? defaultProfileId,
        t.tokens?.input_tokens ?? 0,
        t.tokens?.output_tokens ?? 0,
        t.tokens?.cache_read_tokens ?? 0,
        t.tokens?.cache_write_tokens ?? 0,
        true,
      );
    }
    for (const c of convTokens) {
      fold(
        c.llm_profile_id ?? defaultProfileId,
        c.input_tokens,
        c.output_tokens,
        c.cache_read_tokens,
        c.cache_write_tokens,
        false,
      );
    }
    return m;
  }, [tasks, convTokens, defaultProfileId]);

  // New: bucketed by profile (from the llm_usage global aggregate, exact per call).
  const tokenByProfileNew = React.useMemo<Map<number | null, Bucket>>(() => {
    const m = new Map<number | null, Bucket>();
    for (const p of usageStats?.by_profile ?? []) {
      // No matching profile (renamed/deleted/empty name) → falls into the default bucket, still counted in "All".
      const key = profileIdByName.get(p.profile_name) ?? defaultProfileId;
      const prev = m.get(key) ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, taskCount: 0 };
      m.set(key, {
        input: prev.input + p.input_tokens,
        output: prev.output + p.output_tokens,
        cacheRead: prev.cacheRead + p.cache_read_tokens,
        cacheWrite: prev.cacheWrite + p.cache_write_tokens,
        taskCount: prev.taskCount + p.tasks,
      });
    }
    return m;
  }, [usageStats, profileIdByName, defaultProfileId]);

  const tokenByProfile = tokenVersion === "new" ? tokenByProfileNew : tokenByProfileOld;

  const displayedTokens = React.useMemo(() => {
    if (tokenTab === "all") {
      let input = 0,
        output = 0,
        cacheRead = 0,
        cacheWrite = 0,
        taskCount = 0;
      for (const v of tokenByProfile.values()) {
        input += v.input;
        output += v.output;
        cacheRead += v.cacheRead;
        cacheWrite += v.cacheWrite;
        taskCount += v.taskCount;
      }
      return { input, output, cacheRead, cacheWrite, taskCount };
    }
    const v = tokenByProfile.get(tokenTab as number | null);
    return v
      ? { input: v.input, output: v.output, cacheRead: v.cacheRead, cacheWrite: v.cacheWrite, taskCount: v.taskCount }
      : { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, taskCount: 0 };
  }, [tokenTab, tokenByProfile]);

  // Old daily: buckets each task/conversation's total by its creation date (approximate, not real daily spend).
  const dailyTokenDataOld = React.useMemo(() => {
    const now = new Date();
    now.setDate(now.getDate() - tokenDays);
    const cutoff = now.toISOString().slice(0, 10);
    const m = new Map<string, { input: number; output: number; cacheRead: number }>();
    const fold = (date: string, inp: number, out: number, cr: number) => {
      if (date < cutoff) return;
      const prev = m.get(date) ?? { input: 0, output: 0, cacheRead: 0 };
      m.set(date, { input: prev.input + inp, output: prev.output + out, cacheRead: prev.cacheRead + cr });
    };
    for (const t of tasks) {
      if (tokenTab !== "all" && (t.llm_profile_id ?? defaultProfileId) !== tokenTab) continue;
      fold(
        t.created_at.slice(0, 10),
        t.tokens?.input_tokens ?? 0,
        t.tokens?.output_tokens ?? 0,
        t.tokens?.cache_read_tokens ?? 0,
      );
    }
    for (const c of convTokens) {
      if (tokenTab !== "all" && (c.llm_profile_id ?? defaultProfileId) !== tokenTab) continue;
      fold(c.created_at.slice(0, 10), c.input_tokens, c.output_tokens, c.cache_read_tokens);
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date: date.slice(5), ...v }));
  }, [tasks, convTokens, tokenDays, tokenTab, defaultProfileId]);

  // New daily: real daily spend from llm_usage (ts is the actual call time).
  const dailyTokenDataNew = React.useMemo(() => {
    const now = new Date();
    now.setDate(now.getDate() - tokenDays);
    const cutoff = now.toISOString().slice(0, 10);
    const m = new Map<string, { input: number; output: number; cacheRead: number }>();
    for (const d of usageStats?.daily ?? []) {
      if (d.date < cutoff) continue;
      if (tokenTab !== "all" && (profileIdByName.get(d.profile_name) ?? defaultProfileId) !== tokenTab) continue;
      const prev = m.get(d.date) ?? { input: 0, output: 0, cacheRead: 0 };
      m.set(d.date, {
        input: prev.input + d.input_tokens,
        output: prev.output + d.output_tokens,
        cacheRead: prev.cacheRead + d.cache_read_tokens,
      });
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date: date.slice(5), ...v }));
  }, [usageStats, tokenDays, tokenTab, profileIdByName, defaultProfileId]);

  const dailyTokenData = tokenVersion === "new" ? dailyTokenDataNew : dailyTokenDataOld;

  // activity kind label
  function kindLabel(a: Activity): string {
    if (a.kind === "tool_use") return a.tool ?? t("tool_use");
    if (a.kind === "tool_result") return t("tool_result");
    return t(a.kind);
  }

  function workerBg(w: string): string {
    if (w === "planner") return "bg-chart-5/10 text-chart-5 border-chart-5/20";
    if (w === "mainagent") return "bg-primary/10 text-primary border-primary/20";
    return "bg-chart-2/10 text-chart-2 border-chart-2/20";
  }

  // ── render ────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-1 flex-col gap-4 pb-6">
      {/* ── Header ── */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mono-label text-primary/80">
            {"// "}
            {t("SYSTEM OVERVIEW")}
          </p>
          <div className="mt-2 flex items-center gap-2.5">
            <h1 className="font-semibold text-xl tracking-tight">{t("Overview")}</h1>
            <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[9px] text-primary uppercase tracking-[0.08em]">
              <LiveDot /> {t("Live")}
            </span>
          </div>
          <p className="mt-1.5 font-mono text-[10px] text-muted-foreground uppercase tracking-[0.04em]">
            {t("System-wide status · live refresh")}
          </p>
        </div>
        <div className="grid grid-cols-3 gap-px overflow-hidden border border-border/70 bg-border/60">
          <div className="min-w-[92px] bg-card px-3.5 py-2.5">
            <div className="mono-label">{t("Active")}</div>
            <div className="mt-1 font-mono font-semibold text-info text-lg tabular-nums">
              {tasksByStatus.running ?? 0}
            </div>
          </div>
          <div className="min-w-[92px] bg-card px-3.5 py-2.5">
            <div className="mono-label">{t("Critical")}</div>
            <div className="mt-1 font-mono font-semibold text-danger text-lg tabular-nums">
              {findingsBySev.critical}
            </div>
          </div>
          <div className="min-w-[92px] bg-card px-3.5 py-2.5">
            <div className="mono-label">{t("Assets")}</div>
            <div className="mt-1 font-mono font-semibold text-lg text-primary tabular-nums">{totalAssets}</div>
          </div>
        </div>
      </div>

      {/* ── Row 1: 5 stat cards ── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {/* Active tasks */}
        <Card className="gap-0 border-t-2 border-t-info/60 py-0">
          <div className="flex items-center justify-between border-border/50 border-b px-3.5 py-2">
            <div className="mono-label flex items-center gap-1.5 text-foreground/75">
              <TargetIcon className="size-3.5 text-info" />
              {t("Active tasks")}
            </div>
            <span className="font-mono text-[9px] text-muted-foreground/50">01</span>
          </div>
          <CardContent className="px-3.5 pt-3 pb-3">
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono font-semibold text-2xl tabular-nums tracking-tight">
                {tasksByStatus.running ?? 0}
              </span>
              <span className="font-mono text-[10px] text-muted-foreground">/ {tasks.length}</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono text-[9px] uppercase tracking-[0.03em]">
              {(tasksByStatus.running ?? 0) > 0 && (
                <span className="text-info">{t("Exploring {count}", { count: tasksByStatus.running })}</span>
              )}
              {(tasksByStatus.paused ?? 0) > 0 && (
                <span className="text-warning">{t("Paused {count}", { count: tasksByStatus.paused })}</span>
              )}
              {(tasksByStatus.done ?? 0) > 0 && (
                <span className="text-success">{t("Completed {count}", { count: tasksByStatus.done })}</span>
              )}
              {tasks.length === 0 && <span className="text-muted-foreground">{t("No tasks")}</span>}
            </div>
          </CardContent>
        </Card>

        {/* Confirmed findings */}
        <Card className="gap-0 border-t-2 border-t-danger/60 py-0">
          <div className="flex items-center justify-between border-border/50 border-b px-3.5 py-2">
            <div className="mono-label flex items-center gap-1.5 text-foreground/75">
              <BugIcon className="size-3.5 text-danger" />
              {t("Confirmed findings")}
            </div>
            <span className="font-mono text-[9px] text-muted-foreground/50">02</span>
          </div>
          <CardContent className="px-3.5 pt-3 pb-3">
            <div className="font-mono font-semibold text-2xl tabular-nums tracking-tight">{findings.length}</div>
            <div className="mt-2 flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono text-[9px] uppercase tracking-[0.03em]">
              <span className="text-critical">{t("Critical {count}", { count: findingsBySev.critical })}</span>
              <span className="text-danger">{t("High {count}", { count: findingsBySev.high })}</span>
              <span className="text-warning">{t("Medium {count}", { count: findingsBySev.medium })}</span>
              <span className="text-muted-foreground">{t("Low {count}", { count: findingsBySev.low })}</span>
            </div>
          </CardContent>
        </Card>

        {/* Asset nodes */}
        <Card className="gap-0 border-t-2 border-t-primary/50 py-0">
          <div className="flex items-center justify-between border-border/50 border-b px-3.5 py-2">
            <div className="mono-label flex items-center gap-1.5 text-foreground/75">
              <NetworkIcon className="size-3.5 text-primary" />
              {t("Asset nodes")}
            </div>
            <span className="font-mono text-[9px] text-muted-foreground/50">03</span>
          </div>
          <CardContent className="px-3.5 pt-3 pb-3">
            <div className="font-mono font-semibold text-2xl tabular-nums tracking-tight">{totalAssets}</div>
            <div className="mt-2 font-mono text-[9px] text-muted-foreground uppercase tracking-[0.03em]">
              {t("Shared across tasks")}
            </div>
          </CardContent>
        </Card>

        {/* Traffic exchanges */}
        <Card className="gap-0 border-t-2 border-t-chart-2/60 py-0">
          <div className="flex items-center justify-between border-border/50 border-b px-3.5 py-2">
            <div className="mono-label flex items-center gap-1.5 text-foreground/75">
              <ActivityIcon className="size-3.5 text-chart-2" />
              {t("Traffic exchanges")}
            </div>
            <span className="font-mono text-[9px] text-muted-foreground/50">04</span>
          </div>
          <CardContent className="px-3.5 pt-3 pb-3">
            <div className="font-mono font-semibold text-2xl tabular-nums tracking-tight">{traffic.length}</div>
            <div className="mt-2 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.03em]">
              {settings?.traffic_capture ? (
                <>
                  <LiveDot />
                  <span className="text-muted-foreground">{t("Recording")}</span>
                </>
              ) : (
                <Link href="/system/settings" className="text-warning hover:underline">
                  {t("Capture is off · required for provable findings")}
                </Link>
              )}
            </div>
          </CardContent>
        </Card>

        {/* LLM usage */}
        <Card className="max-sm:col-span-2 gap-0 border-t-2 border-t-primary/50 py-0">
          <div className="flex items-center justify-between border-border/50 border-b px-3.5 py-2">
            <div className="mono-label flex items-center gap-1.5 text-foreground/75">
              <ZapIcon className="size-3.5 text-primary/80" />
              {t("Token usage")}
            </div>
            <span className="font-mono text-[9px] text-muted-foreground/50">05</span>
          </div>
          <CardContent className="px-3.5 pt-3 pb-3">
            <div className="font-mono font-semibold text-2xl tabular-nums tracking-tight">
              {formatTokens(displayedTokens.input + displayedTokens.output) || "—"}
            </div>
            <div className="mt-2 truncate font-mono text-[9px] text-muted-foreground uppercase tracking-[0.03em]">
              {t("In {input} (incl. cache {cache}) · Out {output}", {
                input: formatTokens(displayedTokens.input),
                cache: formatTokens(displayedTokens.cacheRead),
                output: formatTokens(displayedTokens.output),
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Row 2: LLM token usage ── */}
      <Card className="p-4">
        {/* Header */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-border/60 border-b pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="mono-label flex items-center gap-1.5 text-foreground/80">
              <ZapIcon className="size-3.5 text-primary/70" />
              {t("LLM token usage")}
            </div>
            {/* Data source toggle: old = activity stats (includes historical tasks), new = the llm_usage metering ledger (more accurate, only covers data since it was enabled) */}
            <div className="flex gap-0.5 rounded-[2px] border border-border/60 bg-muted/30 p-0.5">
              {(
                [
                  { v: "old", label: t("Old") },
                  { v: "new", label: t("New") },
                ] as const
              ).map(({ v, label }) => (
                <button
                  type="button"
                  key={v}
                  onClick={() => setTokenVersion(v)}
                  title={
                    v === "new"
                      ? t(
                          "New: from the llm_usage metering ledger, exact per call and including aborted runs; only covers data since it was enabled",
                        )
                      : t(
                          "Old: from activity stats (includes historical tasks); aborted runs are not counted and it cannot break down by model",
                        )
                  }
                  className={cn(
                    "rounded-[1px] px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.04em] transition-colors",
                    tokenVersion === v ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="font-mono text-[9px] text-muted-foreground/60">
              {tokenVersion === "new" ? "llm_usage" : "activity"}
            </span>
          </div>
          {/* Profile tabs */}
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setTokenTab("all")}
              className={cn(
                "rounded-[2px] border px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.04em] transition-colors",
                tokenTab === "all"
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-transparent bg-muted/20 text-muted-foreground hover:text-foreground",
              )}
            >
              {t("All")}
            </button>
            {llmProfiles.map((p) => {
              const key = Number(p.id);
              const hasData = tokenByProfile.has(key) || (p.is_default && tokenByProfile.has(defaultProfileId));
              const resolvedKey = tokenByProfile.has(key) ? key : p.is_default ? defaultProfileId : key;
              return (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => setTokenTab(resolvedKey)}
                  className={cn(
                    "flex items-center gap-1 rounded-[2px] border px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.04em] transition-colors",
                    tokenTab === resolvedKey
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-transparent bg-muted/20 text-muted-foreground hover:text-foreground",
                    !hasData && "opacity-40",
                  )}
                >
                  {p.name}
                  {p.is_default && (
                    <span
                      className={cn(
                        "rounded-[1px] px-1 py-0 text-[8px]",
                        tokenTab === resolvedKey ? "bg-primary/15 text-primary" : "bg-success/15 text-success",
                      )}
                    >
                      {t("Default")}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body: metrics left + bar chart right */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_1fr]">
          {/* Left: key metrics */}
          <div className="flex flex-col gap-4">
            {/* Total */}
            <div>
              <div className="mono-label">{t("Total (input+output)")}</div>
              <div className="mt-1 font-mono font-semibold text-3xl tabular-nums tracking-tight">
                {formatTokens(displayedTokens.input + displayedTokens.output) || "—"}
              </div>
              <div className="mt-0.5 font-mono text-[9px] text-muted-foreground uppercase tracking-[0.04em]">
                {t("{count} tasks", { count: displayedTokens.taskCount })}
              </div>
            </div>

            {/* Per-type bars */}
            <div className="space-y-3">
              {(() => {
                // input already includes cache; split into three non-overlapping segments: uncached input + cache hits + output = total.
                const total = displayedTokens.input + displayedTokens.output;
                return [
                  {
                    label: t("Input (uncached)"),
                    value: displayedTokens.input - displayedTokens.cacheRead,
                    barColor: dailyTrendConfig.input.color!,
                    text: "text-chart-1",
                  },
                  {
                    label: t("Cache hits"),
                    value: displayedTokens.cacheRead,
                    barColor: dailyTrendConfig.cacheRead.color!,
                    text: "text-chart-2",
                  },
                  {
                    label: t("Output"),
                    value: displayedTokens.output,
                    barColor: dailyTrendConfig.output.color!,
                    text: "text-chart-5",
                  },
                ].map(({ label, value, barColor, text }) => {
                  const pct = total > 0 ? (value / total) * 100 : 0;
                  return (
                    <div key={label}>
                      <div className="mb-1 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.04em]">
                        <span className="text-muted-foreground">{label}</span>
                        <span className={cn("font-semibold tabular-nums", text)}>{formatTokens(value)}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-[1px] bg-muted">
                        <div
                          className="h-full rounded-[1px] transition-all duration-500"
                          style={{ width: `${pct}%`, background: barColor }}
                        />
                      </div>
                    </div>
                  );
                });
              })()}
            </div>

            {/* Cache hit rate */}
            {(() => {
              // input already includes cache → hit rate = cache hits / total input.
              const denominator = displayedTokens.input;
              const hitPct = denominator > 0 ? Math.round((displayedTokens.cacheRead / denominator) * 100) : 0;
              return (
                <div className="flex items-center justify-between rounded-[3px] border border-border/60 bg-muted/20 px-3 py-2 font-mono text-[9px] uppercase tracking-[0.04em]">
                  <span className="text-muted-foreground">{t("Cache hit rate")}</span>
                  <span className={cn("font-semibold tabular-nums", hitPct > 50 ? "text-success" : "text-warning")}>
                    {hitPct}%
                  </span>
                </div>
              );
            })()}
          </div>

          {/* Right: daily bar chart */}
          <div className="flex min-h-0 flex-col">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex gap-3 font-mono text-[9px] text-muted-foreground uppercase tracking-[0.04em]">
                {(["input", "output", "cacheRead"] as const).map((k) => (
                  <span key={k} className="flex items-center gap-1">
                    <span
                      className="inline-block size-2 rounded-[1px]"
                      style={{ background: dailyTrendConfig[k].color }}
                    />
                    {dailyTrendConfig[k].label}
                  </span>
                ))}
              </div>
              <div className="flex gap-0.5 rounded-[2px] border border-border/60 bg-muted/30 p-0.5">
                {(
                  [
                    { days: 7, label: t("7d") },
                    { days: 30, label: t("30d") },
                    { days: 90, label: t("3mo") },
                    { days: 180, label: t("6mo") },
                    { days: 365, label: t("1y") },
                  ] as const
                ).map(({ days, label }) => (
                  <button
                    type="button"
                    key={days}
                    onClick={() => setTokenDays(days)}
                    className={cn(
                      "rounded-[1px] px-2.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.04em] transition-colors",
                      tokenDays === days ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {dailyTokenData.length === 0 ? (
              <div
                className="flex flex-1 items-center justify-center rounded-[3px] border border-border/70 border-dashed bg-muted/10 font-mono text-[10px] text-muted-foreground uppercase tracking-[0.06em]"
                style={{ minHeight: 180 }}
              >
                {t("No data")}
              </div>
            ) : (
              <ChartContainer config={dailyTrendConfig} className="h-[200px] w-full">
                <BarChart data={dailyTokenData} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} maxBarSize={40}>
                  <CartesianGrid vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 10 }}
                    tickMargin={6}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tickFormatter={(v) => formatTokens(Number(v))}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 10 }}
                    width={44}
                  />
                  <ChartTooltip
                    cursor={false}
                    content={
                      <ChartTooltipContent
                        indicator="line"
                        formatter={(value, name) => (
                          <div className="flex w-full items-center justify-between gap-4">
                            <span>
                              {(dailyTrendConfig as Record<string, { label: string }>)[String(name)]?.label ??
                                String(name)}
                            </span>
                            <span className="font-mono font-semibold tabular-nums">{formatTokens(Number(value))}</span>
                          </div>
                        )}
                      />
                    }
                  />
                  <Bar dataKey="input" stackId="1" fill="var(--color-input)" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="output" stackId="1" fill="var(--color-output)" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="cacheRead" stackId="1" fill="var(--color-cacheRead)" radius={[1, 1, 0, 0]} />
                </BarChart>
              </ChartContainer>
            )}
          </div>
        </div>
      </Card>

      {/* ── Row 3: Activity feed | Findings ── */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {/* Activity feed */}
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between border-border/60 border-b pb-2.5">
            <div className="mono-label flex items-center gap-1.5 text-foreground/80">
              <ActivityIcon className="size-3.5 text-primary/70" />
              {t("Activity feed")}
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[9px] text-muted-foreground uppercase tracking-[0.04em]">
                {t("{count} events", { count: activity.filter((a) => a.kind !== "usage").length })}
              </span>
              <Link
                href="/function/tasks"
                className="flex items-center gap-0.5 font-mono text-[9px] text-muted-foreground uppercase tracking-[0.04em] hover:text-primary"
              >
                {t("View tasks")} <ArrowUpRightIcon className="size-3" />
              </Link>
            </div>
          </div>

          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {(["tool_use", "tool_result", "text", "thinking", "result"] as const).map((kind) => {
              const count = activity.filter((a) => a.kind === kind).length;
              if (count === 0) return null;
              return (
                <span
                  key={kind}
                  className="rounded-[2px] border border-border/60 bg-muted/20 px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground uppercase tracking-[0.04em]"
                >
                  {t(kind)} <strong className="text-foreground/70">{count}</strong>
                </span>
              );
            })}
          </div>

          <div className="divide-y divide-border/50">
            {recentActivity.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-[3px] border border-border/70 border-dashed bg-muted/10 px-4 py-8 text-center">
                <span className="flex size-9 items-center justify-center rounded-[3px] border border-primary/20 bg-primary/10 text-primary">
                  <ActivityIcon className="size-4" />
                </span>
                <div className="font-medium text-foreground/70 text-xs">{t("No activity records")}</div>
                <div className="max-w-[240px] text-[10px] text-muted-foreground leading-relaxed">
                  {t("Events from running tasks and tool calls will appear here live.")}
                </div>
              </div>
            ) : (
              recentActivity.map((a) => (
                <div key={a.seq} className="flex gap-2.5 py-2">
                  <span
                    className={cn(
                      "shrink-0 self-start rounded-[2px] border px-1.5 py-0.5 font-mono text-[9px]",
                      workerBg(a.worker),
                    )}
                  >
                    {a.worker}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-[11px]">{kindLabel(a)}</div>
                    <div className="mt-0.5 truncate font-mono text-[9px] text-muted-foreground">{a.summary}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <Badge variant="outline" className="px-1 py-0 text-[8px] text-muted-foreground tracking-[0.06em]">
                      {t(a.kind)}
                    </Badge>
                    <div className="mt-0.5 font-mono text-[9px] text-muted-foreground tabular-nums">{fmtRel(a.ts)}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Findings */}
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between border-border/60 border-b pb-2.5">
            <div className="mono-label flex items-center gap-1.5 text-foreground/80">
              <BugIcon className="size-3.5 text-danger/80" />
              {t("Findings")}
            </div>
            <Link
              href="/function/findings"
              className="flex items-center gap-0.5 font-mono text-[9px] text-muted-foreground uppercase tracking-[0.04em] hover:text-primary"
            >
              {t("All")} <ArrowUpRightIcon className="size-3" />
            </Link>
          </div>

          <div className="divide-y divide-border/50">
            {recentFindings.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-[3px] border border-border/70 border-dashed bg-muted/10 px-4 py-8 text-center">
                <span className="flex size-9 items-center justify-center rounded-[3px] border border-danger/20 bg-danger/10 text-danger">
                  <BugIcon className="size-4" />
                </span>
                <div className="font-medium text-foreground/70 text-xs">{t("No findings")}</div>
                <div className="max-w-[240px] text-[10px] text-muted-foreground leading-relaxed">
                  {t("Confirmed vulnerabilities confirmed in tasks will appear here with severity.")}
                </div>
              </div>
            ) : (
              recentFindings.map((f) => (
                <div key={f.id} className="flex items-start gap-2 py-2">
                  <StatusBadge
                    domain="severity"
                    value={f.severity}
                    className="mt-0.5 shrink-0 px-1.5 py-0 text-[9px]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-[11px]">{f.vulnclass}</span>
                      {f.task_description && (
                        <span className="truncate font-mono text-[9px] text-muted-foreground">
                          {f.task_description}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-[10px] text-muted-foreground leading-snug">
                      {f.summary}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[9px] text-muted-foreground tabular-nums">
                    {fmtRel(f.ts)}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* ── Row 4: Task table ── */}
      <Card className="overflow-hidden p-0">
        <div className="flex items-center justify-between border-border/60 border-b px-4 py-2.5">
          <div className="mono-label flex items-center gap-1.5 text-foreground/80">
            <ClockIcon className="size-3.5 text-primary/70" />
            {t("Tasks")}
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[9px] text-muted-foreground uppercase tracking-[0.04em]">
              {t("{count} tasks", { count: tasks.length })}
            </span>
            <Link
              href="/function/tasks"
              className="flex items-center gap-0.5 font-mono text-[9px] text-muted-foreground uppercase tracking-[0.04em] hover:text-primary"
            >
              {t("All")} <ArrowUpRightIcon className="size-3" />
            </Link>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-xs">
            <thead>
              <tr className="border-border/60 border-b bg-muted/20">
                {["Task", "Status", "Engine", "Goal progress", "In flight", "Last activity"].map((h) => (
                  <th
                    key={h}
                    className="px-4 py-2 text-left font-medium font-mono text-[9px] text-muted-foreground uppercase tracking-[0.08em] first:pl-4"
                  >
                    {t(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedTasks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center">
                    <div className="flex flex-col items-center gap-2">
                      <span className="flex size-9 items-center justify-center rounded-[3px] border border-primary/20 bg-primary/10 text-primary">
                        <TargetIcon className="size-4" />
                      </span>
                      <div className="font-medium text-foreground/70 text-xs">{t("No tasks")}</div>
                      <div className="max-w-[280px] text-[10px] text-muted-foreground leading-relaxed">
                        {t("Create a task with a description and a goal — the platform will plan and run the work.")}
                      </div>
                      <Link
                        href="/function/tasks"
                        className="mt-1 inline-flex items-center gap-1 rounded-[3px] border border-border/70 bg-muted/20 px-3 py-1.5 font-mono text-[9px] text-foreground uppercase tracking-[0.04em] transition-colors hover:border-primary/40 hover:text-primary"
                      >
                        {t("Create a task")} <ArrowUpRightIcon className="size-3" />
                      </Link>
                    </div>
                  </td>
                </tr>
              ) : (
                sortedTasks.map((t) => {
                  const goalsPct = t.goals_total ? Math.round(((t.goals_met ?? 0) / t.goals_total) * 100) : null;
                  return (
                    <tr
                      key={t.id}
                      className="border-border/50 border-b transition-colors last:border-0 hover:bg-primary/[0.04]"
                    >
                      <td className="max-w-xs px-4 py-2.5">
                        <Link href={`/function/tasks/detail?id=${t.id}`} className="group flex flex-col">
                          <span className="truncate font-medium group-hover:text-primary group-hover:underline">
                            {t.description}
                          </span>
                          <span className="mt-0.5 truncate font-mono text-[9px] text-muted-foreground">{t.id}</span>
                        </Link>
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge domain="task" value={t.status} dot className="px-1.5 py-0 text-[9px]" />
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge
                          domain="engine"
                          value={t.engine_mode ?? "idle"}
                          className="px-1.5 py-0 text-[9px]"
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        {goalsPct !== null ? (
                          <div className="flex items-center gap-2">
                            <Progress value={goalsPct} className="h-1 w-14" />
                            <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                              {t.goals_met ?? 0}/{t.goals_total}
                            </span>
                          </div>
                        ) : (
                          <span className="font-mono text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] tabular-nums">
                        {(t.in_flight ?? 0) > 0 ? (
                          <span className="font-semibold text-info">{t.in_flight}</span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[10px] text-muted-foreground tabular-nums">
                        {fmtRel(t.last_activity_unix ?? t.created_unix)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ── Row 5: Asset distribution | Traffic status codes | Interception & pending approvals ── */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {/* Asset distribution */}
        <Card className="p-4">
          <SectionTitle icon={NetworkIcon} sub={t("By type")}>
            {t("Asset distribution")}
          </SectionTitle>

          {assetByType.length === 0 ? (
            <div className="py-6 text-center font-mono text-[10px] text-muted-foreground uppercase tracking-[0.06em]">
              {t("No asset data")}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {assetByType.map(([type, count]) => (
                <div key={type} className="flex items-center gap-2 font-mono text-[10px]">
                  <span className="w-14 shrink-0 truncate text-right text-[9px] text-muted-foreground uppercase tracking-[0.03em]">
                    {ASSET_TYPE_LABELS[type] ?? type}
                  </span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-[1px] bg-muted">
                    <div
                      className={cn("h-full rounded-[1px]", ASSET_COLORS[type] ?? "bg-muted-foreground/40")}
                      style={{ width: `${(count / assetMax) * 100}%` }}
                    />
                  </div>
                  <span className="w-4 text-right tabular-nums">{count}</span>
                </div>
              ))}
            </div>
          )}

          <div className="mt-3 border-border/60 border-t pt-2.5 font-mono text-[9px] text-muted-foreground uppercase tracking-[0.04em]">
            {t("{count} nodes in total", { count: totalAssets })}
          </div>
        </Card>

        {/* Traffic status codes */}
        <Card className="p-4">
          <SectionTitle icon={ActivityIcon} sub={t("{count} requests", { count: traffic.length })}>
            {t("Traffic status codes")}
          </SectionTitle>

          {/* bar chart */}
          {trafficByCodes.length === 0 ? (
            <div className="py-6 text-center font-mono text-[10px] text-muted-foreground uppercase tracking-[0.06em]">
              {t("No traffic data")}
            </div>
          ) : (
            <>
              <div className="mb-3 flex items-end gap-2" style={{ height: 52 }}>
                {trafficByCodes.map(({ code, n }) => (
                  <div key={code} className="flex flex-1 flex-col items-center gap-1">
                    <span className="font-mono text-[9px] text-muted-foreground tabular-nums">{n}</span>
                    <div
                      className={cn("min-h-1 w-full rounded-[1px]", statusBg(code), "opacity-80")}
                      style={{ height: Math.max(4, (n / trafficMax) * 36) }}
                    />
                    <span className={cn("font-mono text-[9px]", statusColor(code))}>{code}</span>
                  </div>
                ))}
              </div>

              <div className="border-border/60 border-t pt-2.5">
                <div className="mono-label mb-1.5">{t("Recent requests")}</div>
                <div className="flex flex-col gap-1.5">
                  {recentTraffic.map((e) => (
                    <div key={e.id} className="flex items-center gap-1.5 font-mono text-[9px]">
                      <span
                        className={cn(
                          "shrink-0 rounded-[2px] border px-1 py-0",
                          e.method === "GET"
                            ? "border-success/30 bg-success/10 text-success"
                            : "border-info/30 bg-info/10 text-info",
                        )}
                      >
                        {e.method}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">
                        {e.host}
                        {e.url.replace(/^https?:\/\/[^/]+/, "").substring(0, 30)}
                      </span>
                      <span className={cn("shrink-0 text-[9px]", statusColor(e.status))}>{e.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </Card>

        {/* System status & pending approvals */}
        <Card className="p-4">
          <SectionTitle icon={ShieldCheckIcon}>{t("System status")}</SectionTitle>

          <div className="flex flex-col gap-2">
            <div className="rounded-[3px] border border-border/60 bg-muted/20 px-3 py-2.5">
              <div className="flex items-center justify-between">
                <div className="mono-label">{t("System health")}</div>
                <span className="font-mono font-semibold text-success text-xs tabular-nums">{healthScore}%</span>
              </div>
              <Progress value={healthScore} className="mt-2 h-1" />
              <div className="mt-2 flex items-center justify-between font-mono text-[8px] text-muted-foreground uppercase tracking-[0.04em]">
                <span>
                  {t("LLM")}: {stats?.llm_configured ? t("Configured") : t("Not configured")}
                </span>
                <span>
                  {t("Capture")}: {settings?.traffic_capture ? t("On") : t("Off")}
                </span>
                <span>
                  {t("Approvals")}: {pendingCount}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-[3px] border border-border/60 bg-muted/20 px-3 py-2">
              <div className="mono-label">{t("LLM config")}</div>
              <Badge
                variant="outline"
                className={cn(
                  "text-[9px]",
                  stats?.llm_configured
                    ? "border-success/30 bg-success/10 text-success"
                    : "border-danger/30 bg-danger/10 text-danger",
                )}
              >
                {stats?.llm_configured ? t("Configured") : t("Not configured")}
              </Badge>
            </div>

            <div className="rounded-[3px] border border-border/60 bg-muted/20 px-3 py-2">
              <div className="flex items-center justify-between">
                <div className="mono-label">{t("Traffic capture")}</div>
                <Badge
                  variant="outline"
                  className={cn(
                    "text-[9px]",
                    settings?.traffic_capture
                      ? "border-success/30 bg-success/10 text-success"
                      : "border-warning/30 bg-warning/10 text-warning",
                  )}
                >
                  {settings?.traffic_capture ? t("On") : t("Off")}
                </Badge>
              </div>
              {settings && !settings.traffic_capture && (
                <p className="mt-1.5 text-[10px] text-warning/90 leading-relaxed">
                  {t(
                    "Traffic capture is off: findings stay recorded, but captured HTTP traffic is required for provable findings.",
                  )}{" "}
                  <Link href="/system/settings" className="underline">
                    {t("Enable in settings")}
                  </Link>
                </p>
              )}
            </div>

            {activeProfile && (
              <div className="flex items-center justify-between rounded-[3px] border border-border/60 bg-muted/20 px-3 py-2">
                <div className="mono-label">{t("Active model")}</div>
                <span className="font-mono text-[9px] text-muted-foreground">{activeProfile.model}</span>
              </div>
            )}
          </div>

          {/* pending approvals */}
          {pendingCount > 0 && (
            <div className="mt-3">
              <div className="mono-label mb-1.5 text-warning">
                {t("Pending approvals ({count})", { count: pendingCount })}
              </div>
              <div className="flex flex-col gap-1.5">
                {pending.slice(0, 3).map((p) => (
                  <Link
                    key={p.id}
                    href="/system/intercept/approvals"
                    className="flex items-center justify-between rounded-[3px] border border-warning/25 bg-warning/5 px-2.5 py-2 hover:bg-warning/10"
                  >
                    <div className="min-w-0">
                      <div className="font-medium font-mono text-[10px]">{p.tool_name}</div>
                      <div className="font-mono text-[9px] text-muted-foreground">{p.agent_name}</div>
                    </div>
                    <ArrowUpRightIcon className="size-3 shrink-0 text-warning" />
                  </Link>
                ))}
                {pendingCount > 3 && (
                  <Link
                    href="/system/intercept/approvals"
                    className="text-center font-mono text-[9px] text-muted-foreground uppercase tracking-[0.04em] hover:text-foreground"
                  >
                    {t("{count} more…", { count: pendingCount - 3 })}
                  </Link>
                )}
              </div>
            </div>
          )}

          {pendingCount === 0 && (
            <div className="mt-3 rounded-[3px] border border-border/60 bg-muted/10 px-3 py-3 text-center font-mono text-[9px] text-muted-foreground uppercase tracking-[0.04em]">
              <ShieldCheckIcon className="mx-auto mb-1 size-4 text-success/50" />
              {t("No pending interception approvals")}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
