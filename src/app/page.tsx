"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  GitMerge,
  LayoutDashboard,
  Moon,
  Shield,
  Sun,
  Users,
  Webhook,
  Zap,
} from "lucide-react";
import { CrmHub } from "@/components/CrmHub";
import { RunsQueue } from "@/components/RunsQueue";
import { SecurityPanel } from "@/components/SecurityPanel";
import { StatusBadge, ThroughputChart } from "@/components/ThroughputChart";
import { WebhookSimulator } from "@/components/WebhookSimulator";
import { WorkflowBuilder } from "@/components/WorkflowBuilder";
import type {
  AuditLogEntry,
  CrmLead,
  EmailMessage,
  PublicUser,
  Role,
  SheetRow,
  Workflow,
  WorkflowRun,
} from "@/lib/types";

type Tab = "overview" | "workflows" | "simulator" | "runs" | "crm" | "security";

interface DashboardData {
  workspace_name: string;
  kpis: {
    total_runs: number;
    succeeded: number;
    failed: number;
    deduplicated: number;
    success_rate: number;
    avg_latency_ms: number;
    active_workflows: number;
    total_workflows: number;
    crm_leads: number;
    emails_sent: number;
  };
  series: { date: string; succeeded: number; failed: number; deduplicated: number }[];
  recent_runs: WorkflowRun[];
}

export default function HomePage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [dark, setDark] = useState(true);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [workflows, setWorkflows] = useState<(Workflow & { run_count?: number })[]>([]);
  const [runs, setRuns] = useState<WorkflowRun[]>([]);
  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [sheetRows, setSheetRows] = useState<SheetRow[]>([]);
  const [emails, setEmails] = useState<EmailMessage[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [apiKeys, setApiKeys] = useState<
    { id: string; label: string; prefix: string; scope: "webhooks:write" | "workflows:read" | "admin:full"; created_by: string; created_at: string; last_used_at: string | null }[]
  >([]);
  const [simSlug, setSimSlug] = useState<string | undefined>(undefined);
  const [toast, setToast] = useState<{ msg: string; tone: "ok" | "error" } | null>(null);

  const notify = useCallback((msg: string, tone: "ok" | "error" = "ok") => {
    setToast({ msg, tone });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  const refreshAll = useCallback(async () => {
    const [meRes, dashRes, wfRes, runsRes, crmRes, keyRes] = await Promise.all([
      fetch("/api/auth/me"),
      fetch("/api/dashboard"),
      fetch("/api/workflows"),
      fetch("/api/runs"),
      fetch("/api/crm"),
      fetch("/api/keys"),
    ]);
    const [me, dash, wf, rn, crm, keys] = await Promise.all([
      meRes.json(),
      dashRes.json(),
      wfRes.json(),
      runsRes.json(),
      crmRes.json(),
      keyRes.json(),
    ]);
    setUser(me.user ?? null);
    setDashboard(dash);
    setWorkflows(wf.items ?? []);
    setRuns(rn.items ?? []);
    setLeads(crm.leads ?? []);
    setSheetRows(crm.sheet_rows ?? []);
    setEmails(crm.emails ?? []);
    setAuditLogs(crm.audit_logs ?? []);
    setApiKeys(keys.items ?? []);
  }, []);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleSwitchRole = async (role: Role) => {
    const res = await fetch("/api/auth/demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });
    const data = await res.json();
    if (!res.ok) return notify(data.error || "Switch failed", "error");
    setUser(data.user);
    notify(`Signed in as ${data.user.name} (${data.user.role})`);
    await refreshAll();
  };

  const navItems: { id: Tab; label: string; icon: typeof LayoutDashboard; count?: number }[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "workflows", label: "Workflow DAGs", icon: GitMerge, count: workflows.length },
    { id: "simulator", label: "Webhook Simulator", icon: Webhook },
    { id: "runs", label: "Runs & DLQ", icon: Activity, count: dashboard?.kpis.failed || undefined },
    { id: "crm", label: "CRM & Outbox", icon: Users, count: leads.length },
    { id: "security", label: "RBAC & Keys", icon: Shield },
  ];

  return (
    <div className="min-h-screen">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/85 backdrop-blur dark:border-slate-800/90 dark:bg-[#0B0F17]/85">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-slate-950 shadow-sm">
              <Zap className="h-4 w-4 stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                  FlowForge Ops
                </span>
                <span className="hidden rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-600 sm:inline dark:text-emerald-400">
                  HMAC · Next.js 15
                </span>
              </div>
              <div className="hidden font-mono text-[10px] text-slate-500 sm:block">
                {dashboard?.workspace_name ?? "Loading workspace..."}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setTab("security")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-slate-700 hover:border-emerald-500/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Shield className="h-3.5 w-3.5 text-emerald-500" />
              {user ? `${user.role.toUpperCase()}` : "DEMO RBAC"}
            </button>
            <button
              onClick={() => setDark((d) => !d)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Toggle theme"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Navigation Pills */}
        <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2.5 sm:px-6">
          {navItems.map(({ id, label, icon: Icon, count }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-300"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/60"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
                {typeof count === "number" && (
                  <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {tab === "overview" && dashboard && (
          <div className="space-y-6">
            {/* Hero intro strip */}
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Automation Command Center
                </h1>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Real-time HMAC webhook ingestion, multi-step DAG execution, idempotency protection,
                  and dead-letter queue recovery.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setTab("workflows")}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Open DAG Builder
                </button>
                <button
                  onClick={() => setTab("simulator")}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Fire Test Webhook →
                </button>
              </div>
            </div>

            {/* KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  label: "Total Executions",
                  val: String(dashboard.kpis.total_runs),
                  sub: `${dashboard.kpis.deduplicated} replays deduplicated`,
                  accent: "text-slate-900 dark:text-white",
                },
                {
                  label: "Success Rate",
                  val: `${dashboard.kpis.success_rate}%`,
                  sub: `${dashboard.kpis.failed} failed in retry queue`,
                  accent: "text-emerald-600 dark:text-emerald-400",
                },
                {
                  label: "Avg Execution Latency",
                  val: `${dashboard.kpis.avg_latency_ms}ms`,
                  sub: "End-to-end node pipeline",
                  accent: "text-sky-600 dark:text-sky-400",
                },
                {
                  label: "Active Automations",
                  val: `${dashboard.kpis.active_workflows}/${dashboard.kpis.total_workflows}`,
                  sub: `${dashboard.kpis.crm_leads} CRM leads · ${dashboard.kpis.emails_sent} emails`,
                  accent: "text-amber-600 dark:text-amber-400",
                },
              ].map((k) => (
                <div key={k.label} className="ff-card p-5">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                    {k.label}
                  </div>
                  <div className={`mt-2 font-mono text-3xl font-bold ${k.accent}`}>{k.val}</div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{k.sub}</div>
                </div>
              ))}
            </div>

            {/* Chart + Recent activity */}
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="ff-card p-5 lg:col-span-7">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      14-Day Webhook Throughput
                    </h2>
                    <p className="text-xs text-slate-500">Hover any bar for status breakdown</p>
                  </div>
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-500 dark:bg-slate-800">
                    Live Store
                  </span>
                </div>
                <ThroughputChart series={dashboard.series} />
              </div>

              <div className="ff-card p-5 lg:col-span-5">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Recent Executions
                  </h2>
                  <button
                    onClick={() => setTab("runs")}
                    className="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                  >
                    View all
                  </button>
                </div>
                <div className="space-y-2">
                  {dashboard.recent_runs.slice(0, 6).map((r) => (
                    <div
                      key={r.id}
                      onClick={() => setTab("runs")}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs hover:border-emerald-500/40 dark:border-slate-800 dark:bg-slate-900/50"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-slate-800 dark:text-slate-200">
                          {r.workflow_name}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500">
                          {r.trigger_source} · {r.duration_ms}ms
                        </div>
                      </div>
                      <StatusBadge status={r.status} />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === "workflows" && (
          <WorkflowBuilder
            workflows={workflows}
            user={user}
            onRefresh={refreshAll}
            onNotify={notify}
            onOpenAuth={() => setTab("security")}
            onTestWebhook={(slug) => {
              setSimSlug(slug);
              setTab("simulator");
            }}
          />
        )}

        {tab === "simulator" && (
          <WebhookSimulator
            workflows={workflows}
            initialSlug={simSlug}
            onRunCompleted={refreshAll}
            onNotify={notify}
          />
        )}

        {tab === "runs" && (
          <RunsQueue
            runs={runs}
            user={user}
            onRefresh={refreshAll}
            onNotify={notify}
            onOpenAuth={() => setTab("security")}
          />
        )}

        {tab === "crm" && (
          <CrmHub leads={leads} sheetRows={sheetRows} emails={emails} auditLogs={auditLogs} />
        )}

        {tab === "security" && (
          <SecurityPanel
            user={user}
            apiKeys={apiKeys}
            onSwitchRole={handleSwitchRole}
            onRefresh={refreshAll}
            onNotify={notify}
          />
        )}
      </main>

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-lg ${
            toast.tone === "error"
              ? "bg-rose-600 text-white"
              : "bg-emerald-600 text-white"
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
