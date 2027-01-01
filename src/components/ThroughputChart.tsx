"use client";

import type { WorkflowRun } from "@/lib/types";

interface ThroughputChartProps {
  series: { date: string; succeeded: number; failed: number; deduplicated: number }[];
}

export function ThroughputChart({ series }: ThroughputChartProps) {
  const maxVal = Math.max(
    3,
    ...series.map((d) => d.succeeded + d.failed + d.deduplicated)
  );

  return (
    <div className="space-y-3">
      <div className="flex h-44 items-end gap-1.5 pt-4 sm:gap-2">
        {series.map((day) => {
          const total = day.succeeded + day.failed + day.deduplicated;
          const pctSucc = (day.succeeded / maxVal) * 100;
          const pctFail = (day.failed / maxVal) * 100;
          const pctDedup = (day.deduplicated / maxVal) * 100;
          return (
            <div key={day.date} className="group relative flex h-full flex-1 flex-col items-center justify-end">
              {/* Hover tooltip */}
              <div className="pointer-events-none absolute -top-12 z-20 hidden whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-[10px] text-slate-100 shadow-lg group-hover:block">
                <div className="font-semibold text-white">{day.date}</div>
                <div className="text-emerald-400">OK: {day.succeeded}</div>
                <div className="text-rose-400">Fail: {day.failed} · Dedup: {day.deduplicated}</div>
              </div>
              <div className="flex w-full max-w-[30px] flex-1 flex-col justify-end overflow-hidden rounded-t-md bg-slate-100/70 dark:bg-slate-800/40">
                {pctFail > 0 && (
                  <div className="w-full bg-rose-500 transition-all" style={{ height: `${pctFail}%` }} />
                )}
                {pctDedup > 0 && (
                  <div className="w-full bg-amber-400 transition-all" style={{ height: `${pctDedup}%` }} />
                )}
                {pctSucc > 0 && (
                  <div className="w-full bg-emerald-500 transition-all" style={{ height: `${pctSucc}%` }} />
                )}
                {total === 0 && <div className="h-[2px] w-full bg-slate-300/60 dark:bg-slate-700" />}
              </div>
              <span className="mt-1.5 hidden truncate font-mono text-[9px] text-slate-400 sm:block">
                {day.date.split(" ")[1]}
              </span>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-2.5 font-mono text-[10px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-emerald-500" /> Succeeded
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-rose-500" /> Failed (DLQ)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-amber-400" /> Deduplicated
        </span>
      </div>
    </div>
  );
}

export function StatusBadge({ status }: { status: WorkflowRun["status"] | "succeeded" | "failed" | "skipped" }) {
  const styles: Record<string, string> = {
    succeeded: "bg-emerald-500/15 text-emerald-700 ring-emerald-500/30 dark:text-emerald-300",
    failed: "bg-rose-500/15 text-rose-700 ring-rose-500/30 dark:text-rose-300",
    deduplicated: "bg-amber-500/15 text-amber-700 ring-amber-500/30 dark:text-amber-300",
    skipped: "bg-slate-500/15 text-slate-600 ring-slate-500/30 dark:text-slate-400",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ring-1 ${
        styles[status] ?? styles.skipped
      }`}
    >
      {status}
    </span>
  );
}
