"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import type { PublicUser, WorkflowRun } from "@/lib/types";
import { StatusBadge } from "./ThroughputChart";

interface RunsQueueProps {
  runs: WorkflowRun[];
  user: PublicUser | null;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: "ok" | "error") => void;
  onOpenAuth: () => void;
}

export function RunsQueue({ runs, user, onRefresh, onNotify, onOpenAuth }: RunsQueueProps) {
  const [filter, setFilter] = useState<"all" | "succeeded" | "failed" | "deduplicated">("all");
  const [selectedId, setSelectedId] = useState<string>(runs[0]?.id ?? "");
  const [retrying, setRetrying] = useState<string | null>(null);

  const filtered = filter === "all" ? runs : runs.filter((r) => r.status === filter);
  const selected = filtered.find((r) => r.id === selectedId) ?? filtered[0] ?? null;
  const canRetry = Boolean(user && (user.role === "owner" || user.role === "operator"));

  const handleRetry = async (runId: string) => {
    if (!canRetry) return onOpenAuth();
    setRetrying(runId);
    try {
      const res = await fetch(`/api/runs/${runId}/retry`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Retry denied");
      onNotify(`Retried ${runId} → ${data.status} (${data.id})`);
      await onRefresh();
      setSelectedId(data.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Retry failed", "error");
    } finally {
      setRetrying(null);
    }
  };

  const maxStepMs = Math.max(
    1,
    ...(selected?.step_traces.map((t) => t.duration_ms) ?? [1])
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5 rounded-lg bg-slate-200/70 p-1 text-xs font-semibold dark:bg-slate-800/80">
          {(["all", "succeeded", "failed", "deduplicated"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`rounded-md px-3 py-1 capitalize transition ${
                filter === tab
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white"
                  : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {tab} ({tab === "all" ? runs.length : runs.filter((r) => r.status === tab).length})
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Run table */}
        <div className="ff-card overflow-hidden lg:col-span-6">
          <div className="max-h-[540px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {filtered.map((run) => {
              const active = selected?.id === run.id;
              return (
                <div
                  key={run.id}
                  onClick={() => setSelectedId(run.id)}
                  className={`cursor-pointer p-3.5 transition ${
                    active
                      ? "bg-emerald-500/10"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                      {run.workflow_name}
                    </span>
                    <StatusBadge status={run.status} />
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-slate-500">
                    <span>
                      {run.id} · {run.trigger_source} · {run.duration_ms}ms
                    </span>
                    <span>{new Date(run.created_at).toLocaleString()}</span>
                  </div>
                </div>
              );
            })}
            {filtered.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-400">
                No execution runs in this filter.
              </div>
            )}
          </div>
        </div>

        {/* Waterfall Inspector */}
        <div className="ff-card p-5 lg:col-span-6">
          {selected ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {selected.workflow_name}
                    </h3>
                    <StatusBadge status={selected.status} />
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                    {selected.id} · key: {selected.idempotency_key ?? "none"} · {selected.duration_ms}ms
                  </div>
                </div>
                {selected.status === "failed" && (
                  <button
                    disabled={retrying === selected.id}
                    onClick={() => void handleRetry(selected.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {retrying === selected.id ? "Retrying..." : "Retry Run"}
                  </button>
                )}
              </div>

              {selected.error_message && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 font-mono text-[11px] text-rose-600 dark:text-rose-300">
                  {selected.error_message}
                </div>
              )}

              <div>
                <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Execution Waterfall
                </div>
                <div className="space-y-2.5">
                  {selected.step_traces.map((tr) => {
                    const widthPct = Math.max(8, Math.round((tr.duration_ms / maxStepMs) * 100));
                    const barColor =
                      tr.status === "failed"
                        ? "bg-rose-500"
                        : tr.status === "skipped"
                          ? "bg-slate-400"
                          : "bg-emerald-500";
                    return (
                      <div key={tr.step_id} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {tr.label}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">
                            {tr.duration_ms}ms · {tr.status}
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div className={`h-full rounded-full ${barColor}`} style={{ width: `${widthPct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Inbound Payload
                </div>
                <pre className="max-h-48 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-[11px] text-emerald-300">
                  {JSON.stringify(selected.payload, null, 2)}
                </pre>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">
              Select a run to inspect its timing waterfall.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
