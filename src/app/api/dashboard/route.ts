import { NextResponse } from "next/server";
import { readStore } from "@/lib/store";

export async function GET() {
  const store = readStore();
  const runs = store.runs;
  const succeeded = runs.filter((r) => r.status === "succeeded").length;
  const failed = runs.filter((r) => r.status === "failed").length;
  const deduplicated = runs.filter((r) => r.status === "deduplicated").length;
  const avgLatency =
    runs.length > 0 ? runs.reduce((sum, r) => sum + r.duration_ms, 0) / runs.length : 0;
  const successRate =
    succeeded + failed > 0 ? Math.round((succeeded / (succeeded + failed)) * 1000) / 10 : 100;

  // Build 14-day throughput series
  const series: { date: string; succeeded: number; failed: number; deduplicated: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const dayRuns = runs.filter((r) => r.created_at.slice(0, 10) === key);
    series.push({
      date: label,
      succeeded: dayRuns.filter((r) => r.status === "succeeded").length,
      failed: dayRuns.filter((r) => r.status === "failed").length,
      deduplicated: dayRuns.filter((r) => r.status === "deduplicated").length,
    });
  }

  return NextResponse.json({
    workspace_name: store.workspace_name,
    kpis: {
      total_runs: runs.length,
      succeeded,
      failed,
      deduplicated,
      success_rate: successRate,
      avg_latency_ms: Number(avgLatency.toFixed(1)),
      active_workflows: store.workflows.filter((w) => w.is_active).length,
      total_workflows: store.workflows.length,
      crm_leads: store.leads.length,
      emails_sent: store.emails.length,
    },
    series,
    recent_runs: runs.slice(0, 8),
    workflows: store.workflows.map((w) => ({
      id: w.id,
      name: w.name,
      slug: w.slug,
      category: w.category,
      is_active: w.is_active,
      step_count: w.steps.length,
      run_count: runs.filter((r) => r.workflow_id === w.id).length,
    })),
  });
}
