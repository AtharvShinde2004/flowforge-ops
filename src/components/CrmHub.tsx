"use client";

import { useState } from "react";
import { Mail, Table2, Users } from "lucide-react";
import type { AuditLogEntry, CrmLead, EmailMessage, SheetRow } from "@/lib/types";

interface CrmHubProps {
  leads: CrmLead[];
  sheetRows: SheetRow[];
  emails: EmailMessage[];
  auditLogs: AuditLogEntry[];
}

export function CrmHub({ leads, sheetRows, emails, auditLogs }: CrmHubProps) {
  const [tab, setTab] = useState<"leads" | "sheets" | "emails">("leads");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {[
          { id: "leads" as const, label: `CRM Leads (${leads.length})`, icon: Users },
          { id: "sheets" as const, label: `Sheet Rows (${sheetRows.length})`, icon: Table2 },
          { id: "emails" as const, label: `Email Outbox (${emails.length})`, icon: Mail },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              tab === id
                ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#111620] dark:text-slate-300"
            }`}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>

      {tab === "leads" && (
        <div className="ff-card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 font-mono text-[10px] uppercase text-slate-500 dark:bg-slate-900/60">
              <tr>
                <th className="px-4 py-3">Lead</th>
                <th className="px-4 py-3">Company</th>
                <th className="px-4 py-3">Score</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Source Workflow</th>
                <th className="px-4 py-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {leads.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900 dark:text-white">{l.name}</div>
                    <div className="font-mono text-[10px] text-slate-500">{l.email}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{l.company}</td>
                  <td className="px-4 py-3 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {l.score}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-md bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-sky-600 dark:text-sky-300">
                      {l.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                    {l.source_workflow}
                  </td>
                  <td className="max-w-xs truncate px-4 py-3 text-slate-500 dark:text-slate-400">
                    {l.notes}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "sheets" && (
        <div className="ff-card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 font-mono text-[10px] uppercase text-slate-500 dark:bg-slate-900/60">
              <tr>
                <th className="px-4 py-3">Sheet Tab</th>
                <th className="px-4 py-3">Row Values</th>
                <th className="px-4 py-3">Workflow</th>
                <th className="px-4 py-3">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sheetRows.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3 font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    {row.sheet_name}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                    {JSON.stringify(row.values)}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                    {row.workflow_slug}
                  </td>
                  <td className="px-4 py-3 font-mono text-[10px] text-slate-400">
                    {new Date(row.created_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "emails" && (
        <div className="grid gap-3 md:grid-cols-2">
          {emails.map((eml) => (
            <div key={eml.id} className="ff-card p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                  To: {eml.recipient}
                </div>
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-emerald-600 dark:text-emerald-300">
                  {eml.status}
                </span>
              </div>
              <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                {eml.subject}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {eml.body}
              </p>
              <div className="mt-2 font-mono text-[10px] text-slate-400">
                via {eml.workflow_slug} · {new Date(eml.created_at).toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Recent Audit Log preview */}
      <div className="ff-card p-4">
        <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Append-Only Audit Trail (Latest {Math.min(5, auditLogs.length)})
        </div>
        <div className="space-y-1.5 text-xs">
          {auditLogs.slice(0, 5).map((a) => (
            <div
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-900/60"
            >
              <span>
                <strong className="text-slate-900 dark:text-white">{a.actor_name}</strong>{" "}
                <span className="font-mono text-[10px] text-slate-400">({a.actor_role})</span>{" "}
                <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                  {a.action}
                </span>{" "}
                · {a.details}
              </span>
              <span className="font-mono text-[10px] text-slate-400">
                {new Date(a.created_at).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
