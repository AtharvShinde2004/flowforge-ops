"use client";

import { useState } from "react";
import { KeyRound, Plus, RotateCcw, Shield, Trash2 } from "lucide-react";
import type { PublicUser, Role } from "@/lib/types";

interface SafeApiKey {
  id: string;
  label: string;
  prefix: string;
  scope: "webhooks:write" | "workflows:read" | "admin:full";
  created_by: string;
  created_at: string;
  last_used_at: string | null;
}

interface SecurityPanelProps {
  user: PublicUser | null;
  apiKeys: SafeApiKey[];
  onSwitchRole: (role: Role) => Promise<void>;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: "ok" | "error") => void;
}

export function SecurityPanel({
  user,
  apiKeys,
  onSwitchRole,
  onRefresh,
  onNotify,
}: SecurityPanelProps) {
  const [label, setLabel] = useState("");
  const [scope, setScope] = useState<"webhooks:write" | "workflows:read" | "admin:full">("webhooks:write");
  const [createdPlaintext, setCreatedPlaintext] = useState<string | null>(null);

  const isOwner = user?.role === "owner";

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    const res = await fetch("/api/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label, scope }),
    });
    const data = await res.json();
    if (!res.ok) return onNotify(data.error || "Owner role required", "error");
    setCreatedPlaintext(data.plaintext);
    setLabel("");
    onNotify("API key generated (copy now — stored as SHA-256 hash only).");
    await onRefresh();
  };

  const handleRevoke = async (id: string) => {
    const res = await fetch(`/api/keys?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) return onNotify(data.error || "Revoke denied", "error");
    onNotify("API key revoked.");
    await onRefresh();
  };

  const handleResetDemo = async () => {
    const res = await fetch("/api/system/reset-demo", { method: "POST" });
    const data = await res.json();
    if (!res.ok) return onNotify(data.error || "Owner role required", "error");
    onNotify("Workspace reset to seeded demo state.");
    await onRefresh();
  };

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* RBAC Role Switcher */}
      <div className="ff-card space-y-3 p-5 lg:col-span-5">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-emerald-500" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            RBAC Session Switcher
          </h2>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Sessions are signed with HMAC-SHA256 HttpOnly cookies and enforced server-side on every
          mutating route.
        </p>

        {[
          {
            role: "owner" as Role,
            title: "Owner (Full Access)",
            desc: "Edit workflows, retry runs, issue/revoke API keys, delete workflows, reset workspace.",
          },
          {
            role: "operator" as Role,
            title: "Operator (Ops Engineer)",
            desc: "Edit & toggle workflows, retry DLQ runs; 403 Forbidden on API key management.",
          },
          {
            role: "viewer" as Role,
            title: "Viewer (Read-Only)",
            desc: "Inspect metrics, traces, CRM, and outbox; 403 Forbidden on all mutations.",
          },
        ].map((item) => {
          const active = user?.role === item.role;
          return (
            <button
              key={item.role}
              onClick={() => void onSwitchRole(item.role)}
              className={`w-full rounded-xl border p-3.5 text-left transition ${
                active
                  ? "border-emerald-500 bg-emerald-500/10"
                  : "border-slate-200 hover:border-slate-400 dark:border-slate-800 dark:hover:border-slate-600"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  {item.title}
                </span>
                <span className="rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {active ? "active" : item.role}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{item.desc}</p>
            </button>
          );
        })}

        {isOwner && (
          <button
            onClick={() => void handleResetDemo()}
            className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 py-2 text-xs font-semibold text-rose-500 hover:bg-rose-500/10"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Workspace
          </button>
        )}
      </div>

      {/* API Keys */}
      <div className="ff-card space-y-4 p-5 lg:col-span-7">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-emerald-500" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Scoped API Keys (SHA-256 Hashed at Rest)
          </h2>
        </div>

        <form onSubmit={handleCreateKey} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Key label (e.g., Zapier Relay)"
            className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as SafeApiKey["scope"])}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="webhooks:write">webhooks:write</option>
            <option value="workflows:read">workflows:read</option>
            <option value="admin:full">admin:full</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-3.5 w-3.5" /> Issue Key
          </button>
        </form>

        {createdPlaintext && (
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs">
            <div className="font-semibold text-emerald-600 dark:text-emerald-300">
              Copy this key now — it will never be shown again:
            </div>
            <div className="mt-1 select-all font-mono text-[11px] text-slate-900 dark:text-white">
              {createdPlaintext}
            </div>
          </div>
        )}

        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          {apiKeys.map((k) => (
            <div key={k.id} className="flex items-center justify-between gap-3 p-3.5 text-xs">
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">{k.label}</div>
                <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                  {k.prefix} · scope: {k.scope} · by {k.created_by}
                </div>
              </div>
              <button
                onClick={() => void handleRevoke(k.id)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                title="Revoke key"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
