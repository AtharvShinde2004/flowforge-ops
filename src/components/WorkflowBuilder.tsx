"use client";

import { useState } from "react";
import {
  ArrowDown,
  GitBranch,
  Globe,
  Mail,
  Plus,
  Save,
  Table2,
  Trash2,
  UserPlus,
  Webhook,
  Wand2,
  Clock,
  FileText,
} from "lucide-react";
import type { PublicUser, StepType, Workflow, WorkflowStep } from "@/lib/types";

interface WorkflowBuilderProps {
  workflows: (Workflow & { run_count?: number; failed_count?: number })[];
  user: PublicUser | null;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: "ok" | "error") => void;
  onOpenAuth: () => void;
  onTestWebhook: (slug: string) => void;
}

const NODE_META: Record<StepType, { icon: typeof Webhook; badge: string; tone: string }> = {
  "webhook.received": { icon: Webhook, badge: "TRIGGER", tone: "border-sky-500/40 bg-sky-500/10 text-sky-400" },
  "form.submitted": { icon: FileText, badge: "TRIGGER", tone: "border-sky-500/40 bg-sky-500/10 text-sky-400" },
  "schedule.cron": { icon: Clock, badge: "TRIGGER", tone: "border-sky-500/40 bg-sky-500/10 text-sky-400" },
  "condition.branch": { icon: GitBranch, badge: "LOGIC", tone: "border-amber-500/40 bg-amber-500/10 text-amber-400" },
  "transform.map": { icon: Wand2, badge: "TRANSFORM", tone: "border-violet-500/40 bg-violet-500/10 text-violet-400" },
  "lead.upsert": { icon: UserPlus, badge: "ACTION", tone: "border-emerald-500/40 bg-emerald-500/10 text-emerald-400" },
  "sheet.append": { icon: Table2, badge: "ACTION", tone: "border-emerald-500/40 bg-emerald-500/10 text-emerald-400" },
  "email.notify": { icon: Mail, badge: "ACTION", tone: "border-emerald-500/40 bg-emerald-500/10 text-emerald-400" },
  "http.webhook": { icon: Globe, badge: "ACTION", tone: "border-emerald-500/40 bg-emerald-500/10 text-emerald-400" },
};

const ADDABLE_STEPS: { type: StepType; label: string; config: Record<string, string | number | boolean> }[] = [
  { type: "condition.branch", label: "Condition Check", config: { field: "score", operator: "gte", value: 60 } },
  { type: "transform.map", label: "Map Payload Summary", config: { template: "{{name}} from {{company}}" } },
  { type: "lead.upsert", label: "Upsert CRM Lead", config: { status: "qualified" } },
  { type: "sheet.append", label: "Append Sheet Row", config: { sheet_name: "Ops_Log" } },
  { type: "email.notify", label: "Send Email Alert", config: { to: "{{email}}", subject: "Update for {{name}}", body: "Automated message from FlowForge." } },
  { type: "http.webhook", label: "Dispatch Outbound Webhook", config: { url: "https://hooks.example.com/events", method: "POST" } },
];

export function WorkflowBuilder({
  workflows,
  user,
  onRefresh,
  onNotify,
  onOpenAuth,
  onTestWebhook,
}: WorkflowBuilderProps) {
  const [selectedId, setSelectedId] = useState<string>(workflows[0]?.id ?? "");
  const selected = workflows.find((w) => w.id === selectedId) ?? workflows[0] ?? null;
  const [draftSteps, setDraftSteps] = useState<WorkflowStep[] | null>(null);
  const [editingStepId, setEditingStepId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const canWrite = Boolean(user && (user.role === "owner" || user.role === "operator"));
  const activeSteps = draftSteps ?? selected?.steps ?? [];

  const selectWorkflow = (wf: Workflow) => {
    setSelectedId(wf.id);
    setDraftSteps(null);
    setEditingStepId(wf.steps[0]?.id ?? null);
  };

  const handleToggleActive = async (wf: Workflow) => {
    if (!canWrite) return onOpenAuth();
    const res = await fetch(`/api/workflows/${wf.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !wf.is_active }),
    });
    const data = await res.json();
    if (!res.ok) return onNotify(data.error || "Update failed", "error");
    onNotify(`Workflow "${wf.name}" ${data.is_active ? "activated" : "paused"}.`);
    await onRefresh();
  };

  const handleAddStep = (tmpl: (typeof ADDABLE_STEPS)[number]) => {
    if (!canWrite) return onOpenAuth();
    const next: WorkflowStep[] = [
      ...activeSteps,
      { id: `step_${Date.now()}`, type: tmpl.type, label: tmpl.label, config: { ...tmpl.config } },
    ];
    setDraftSteps(next);
    setEditingStepId(next[next.length - 1].id);
  };

  const handleRemoveStep = (id: string) => {
    if (!canWrite) return onOpenAuth();
    if (activeSteps.length <= 1) return onNotify("Workflow requires at least one step.", "error");
    setDraftSteps(activeSteps.filter((s) => s.id !== id));
    if (editingStepId === id) setEditingStepId(null);
  };

  const handleUpdateStep = (id: string, patch: Partial<WorkflowStep>) => {
    setDraftSteps(
      activeSteps.map((s) => (s.id === id ? { ...s, ...patch } : s))
    );
  };

  const handleSave = async () => {
    if (!selected || !draftSteps) return;
    if (!canWrite) return onOpenAuth();
    setSaving(true);
    try {
      const res = await fetch(`/api/workflows/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ steps: draftSteps }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      setDraftSteps(null);
      onNotify("Workflow graph saved.");
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  };

  const editingStep = activeSteps.find((s) => s.id === editingStepId) ?? null;

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Workflow list */}
      <div className="space-y-2.5 lg:col-span-4">
        <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Automations ({workflows.length})
        </div>
        {workflows.map((wf) => {
          const isSel = selected?.id === wf.id;
          return (
            <div
              key={wf.id}
              onClick={() => selectWorkflow(wf)}
              className={`ff-card cursor-pointer p-4 transition ${
                isSel
                  ? "border-emerald-500/60 ring-1 ring-emerald-500/30"
                  : "hover:border-slate-400/50 dark:hover:border-slate-700"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    {wf.name}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                    /api/webhooks/{wf.slug}
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleToggleActive(wf);
                  }}
                  className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                    wf.is_active
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                  }`}
                >
                  {wf.is_active ? "active" : "paused"}
                </button>
              </div>
              <p className="mt-2 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                {wf.description}
              </p>
              <div className="mt-3 flex items-center justify-between font-mono text-[10px] text-slate-400">
                <span>
                  {wf.steps.length} nodes · {wf.run_count ?? 0} runs
                </span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onTestWebhook(wf.slug);
                  }}
                  className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  Simulate →
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Interactive DAG Canvas */}
      {selected && (
        <div className="ff-card flex flex-col overflow-hidden lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">{selected.name}</h2>
              <div className="font-mono text-[11px] text-slate-500">
                HMAC endpoint: <span className="text-emerald-600 dark:text-emerald-400">POST /api/webhooks/{selected.slug}</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {draftSteps && (
                <button
                  onClick={() => void handleSave()}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Save className="h-3.5 w-3.5" /> {saving ? "Saving..." : "Save Graph"}
                </button>
              )}
              <button
                onClick={() => onTestWebhook(selected.slug)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Open in Simulator
              </button>
            </div>
          </div>

          <div className="grid flex-1 md:grid-cols-12">
            {/* Visual node flow */}
            <div className="ff-grid-bg flex flex-col items-center p-6 md:col-span-7">
              {activeSteps.map((step, idx) => {
                const meta = NODE_META[step.type];
                const Icon = meta.icon;
                const isEditing = editingStepId === step.id;
                return (
                  <div key={step.id} className="flex w-full max-w-sm flex-col items-center">
                    <div
                      onClick={() => setEditingStepId(step.id)}
                      className={`w-full cursor-pointer rounded-xl border bg-white p-3.5 shadow-sm transition dark:bg-[#131A26] ${
                        isEditing
                          ? "border-emerald-500 ring-2 ring-emerald-500/25"
                          : "border-slate-200 hover:border-slate-400 dark:border-slate-700"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className={`flex h-8 w-8 items-center justify-center rounded-lg border ${meta.tone}`}>
                            <Icon className="h-4 w-4" />
                          </div>
                          <div>
                            <div className="font-mono text-[9px] font-bold tracking-wider text-slate-400">
                              #{idx + 1} · {meta.badge}
                            </div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-white">
                              {step.label}
                            </div>
                          </div>
                        </div>
                        {idx > 0 && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveStep(step.id);
                            }}
                            className="rounded p-1 text-slate-400 hover:text-rose-500"
                            title="Remove node"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="mt-2 truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {step.type}
                        {step.config.field ? ` · ${step.config.field} ${step.config.operator} ${step.config.value}` : ""}
                        {step.config.sheet_name ? ` · ${step.config.sheet_name}` : ""}
                      </div>
                    </div>
                    {idx < activeSteps.length - 1 && (
                      <div className="flex flex-col items-center py-1 text-slate-400 dark:text-slate-600">
                        <div className="h-3 w-px bg-current" />
                        <ArrowDown className="h-3.5 w-3.5" />
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Add node tray */}
              <div className="mt-5 w-full max-w-sm border-t border-dashed border-slate-300 pt-4 dark:border-slate-700">
                <div className="mb-2 flex items-center justify-center gap-1 font-mono text-[10px] uppercase tracking-wider text-slate-400">
                  <Plus className="h-3 w-3" /> Append Pipeline Node
                </div>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {ADDABLE_STEPS.map((tmpl) => (
                    <button
                      key={tmpl.type}
                      onClick={() => handleAddStep(tmpl)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-emerald-500 hover:text-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    >
                      + {tmpl.label.split(" ")[0]}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Step config inspector */}
            <div className="border-t border-slate-200 bg-slate-50/70 p-5 md:col-span-5 md:border-l md:border-t-0 dark:border-slate-800 dark:bg-[#0C1119]">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Node Configuration
              </div>
              {editingStep ? (
                <div className="mt-3 space-y-3">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Node Label
                    <input
                      type="text"
                      value={editingStep.label}
                      disabled={!canWrite}
                      onChange={(e) => handleUpdateStep(editingStep.id, { label: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </label>
                  <div className="rounded-lg bg-slate-200/60 px-2.5 py-1 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    type: {editingStep.type}
                  </div>
                  {Object.entries(editingStep.config).map(([k, v]) => (
                    <label key={k} className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      {k}
                      <input
                        type="text"
                        disabled={!canWrite}
                        value={String(v)}
                        onChange={(e) =>
                          handleUpdateStep(editingStep.id, {
                            config: {
                              ...editingStep.config,
                              [k]: typeof v === "number" ? Number(e.target.value) || 0 : e.target.value,
                            },
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </label>
                  ))}
                  {!canWrite && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400">
                      Switch to Owner or Operator role to edit and save node configs.
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-4 text-xs text-slate-500">
                  Click any node on the canvas to inspect or edit its parameters.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
