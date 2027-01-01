"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Copy, Send, ShieldAlert, ShieldCheck } from "lucide-react";
import type { Workflow, WorkflowRun } from "@/lib/types";
import { StatusBadge } from "./ThroughputChart";

interface WebhookSimulatorProps {
  workflows: Workflow[];
  initialSlug?: string;
  onRunCompleted: () => Promise<void>;
  onNotify: (msg: string, tone?: "ok" | "error") => void;
}

export function WebhookSimulator({
  workflows,
  initialSlug,
  onRunCompleted,
  onNotify,
}: WebhookSimulatorProps) {
  const [slug, setSlug] = useState(initialSlug || workflows[0]?.slug || "");
  const activeWf = workflows.find((w) => w.slug === slug) ?? workflows[0];
  const [payloadText, setPayloadText] = useState(
    JSON.stringify(activeWf?.sample_payload ?? {}, null, 2)
  );
  const [idemKey, setIdemKey] = useState(`evt_${Date.now().toString(36)}`);
  const [invalidSig, setInvalidSig] = useState(false);
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [signedPreview, setSignedPreview] = useState<{ timestamp: string; signature: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ httpStatus: number; body: Record<string, unknown>; run?: WorkflowRun } | null>(null);

  useEffect(() => {
    if (initialSlug) {
      setSlug(initialSlug);
      const found = workflows.find((w) => w.slug === initialSlug);
      if (found) setPayloadText(JSON.stringify(found.sample_payload, null, 2));
    }
  }, [initialSlug, workflows]);

  const handleSlugChange = (nextSlug: string) => {
    setSlug(nextSlug);
    const found = workflows.find((w) => w.slug === nextSlug);
    if (found) setPayloadText(JSON.stringify(found.sample_payload, null, 2));
    setResult(null);
    setSignedPreview(null);
  };

  const handleFire = async () => {
    if (!activeWf) return;
    setSending(true);
    setResult(null);
    try {
      // Request real HMAC-SHA256 signature from server helper.
      const signRes = await fetch("/api/webhooks/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: activeWf.slug, rawBody: payloadText }),
      });
      const signData = await signRes.json();
      if (!signRes.ok) throw new Error(signData.error || "Signing failed");
      setSignedPreview(signData);

      const usedSig = invalidSig
        ? "sha256=00000000000000000000000000000000000000000000000000000000deadbeef"
        : signData.signature;

      const resp = await fetch(`/api/webhooks/${activeWf.slug}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-FlowForge-Signature": usedSig,
          "X-FlowForge-Timestamp": signData.timestamp,
          "Idempotency-Key": idemKey,
          "X-FlowForge-Source": "simulator",
          "X-FlowForge-Simulate-Failure": simulateFailure ? "true" : "false",
        },
        body: payloadText,
      });
      const body = (await resp.json()) as Record<string, unknown>;
      setResult({ httpStatus: resp.status, body, run: body.run as WorkflowRun | undefined });
      await onRunCompleted();
      onNotify(
        resp.status === 401
          ? "Rejected 401: Invalid HMAC signature verified."
          : `HTTP ${resp.status}: ${String(body.status ?? "processed")}`,
        resp.ok ? "ok" : "error"
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Delivery failed", "error");
    } finally {
      setSending(false);
    }
  };

  const curlSnippet = `curl -X POST "<YOUR_APP_URL>/api/webhooks/${activeWf?.slug ?? "b2b-lead-intake"}" \\
  -H "Content-Type: application/json" \\
  -H "X-FlowForge-Timestamp: ${signedPreview?.timestamp ?? "$(date +%s)"}" \\
  -H "X-FlowForge-Signature: ${signedPreview?.signature ?? "sha256=<computed_hmac>"}" \\
  -H "Idempotency-Key: ${idemKey}" \\
  -d '${payloadText.replace(/\s+/g, " ")}'`;

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Left: Request builder */}
      <div className="ff-card space-y-4 p-5 lg:col-span-6">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Live HMAC Webhook Simulator
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Fires a real HTTP <code className="font-mono text-emerald-500">POST</code> against{" "}
            <code className="font-mono">/api/webhooks/:slug</code> with SHA-256 signature verification
            and idempotency replay protection.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Target Workflow
            <select
              value={slug}
              onChange={(e) => handleSlugChange(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {workflows.map((w) => (
                <option key={w.id} value={w.slug}>
                  {w.slug} {!w.is_active ? "(paused)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Idempotency-Key
            <div className="mt-1 flex gap-1.5">
              <input
                type="text"
                value={idemKey}
                onChange={(e) => setIdemKey(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => setIdemKey(`evt_${Date.now().toString(36)}`)}
                className="shrink-0 rounded-lg border border-slate-300 px-2 text-[10px] font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                New
              </button>
            </div>
          </label>
        </div>

        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Raw JSON Payload
          <textarea
            rows={8}
            value={payloadText}
            onChange={(e) => setPayloadText(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-950 p-3 font-mono text-xs text-emerald-300 focus:border-emerald-500 focus:outline-none dark:border-slate-700"
          />
        </label>

        <div className="flex flex-wrap gap-4 text-xs">
          <label className="flex cursor-pointer items-center gap-2 text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={invalidSig}
              onChange={(e) => setInvalidSig(e.target.checked)}
              className="rounded accent-rose-500"
            />
            Send tampered HMAC signature (test 401)
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={simulateFailure}
              onChange={(e) => setSimulateFailure(e.target.checked)}
              className="rounded accent-amber-500"
            />
            Simulate downstream 504 (queue DLQ)
          </label>
        </div>

        <button
          onClick={() => void handleFire()}
          disabled={sending}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          {sending ? "Signing & Sending..." : "Sign & Dispatch Webhook"}
        </button>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
          <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] text-slate-500">
            <span>cURL Example</span>
            <button
              onClick={() => {
                void navigator.clipboard.writeText(curlSnippet);
                onNotify("Copied cURL command.");
              }}
              className="flex items-center gap-1 hover:text-emerald-500"
            >
              <Copy className="h-3 w-3" /> Copy
            </button>
          </div>
          <pre className="overflow-x-auto font-mono text-[10px] leading-relaxed text-slate-700 dark:text-slate-300">
            {curlSnippet}
          </pre>
        </div>
      </div>

      {/* Right: Response & Trace */}
      <div className="ff-card p-5 lg:col-span-6">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Live Response & Step Trace
          </h2>
          {result && (
            <span
              className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
                result.httpStatus >= 200 && result.httpStatus < 300
                  ? "bg-emerald-500/15 text-emerald-500"
                  : "bg-rose-500/15 text-rose-500"
              }`}
            >
              HTTP {result.httpStatus}
            </span>
          )}
        </div>

        {!result ? (
          <div className="mt-6 flex h-80 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-slate-700">
            <ShieldCheck className="mb-2 h-8 w-8 text-emerald-500/60" />
            Dispatch a signed event on the left to watch live HMAC verification, CRM lead creation,
            sheet appending, and email outbox logging happen in real time.
            <span className="mt-2 font-mono text-[10px] text-slate-400">
              Tip: Click &ldquo;Sign &amp; Dispatch&rdquo; twice with the same Idempotency-Key to see replay deduplication.
            </span>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900">
              {result.httpStatus === 401 ? (
                <>
                  <ShieldAlert className="h-4 w-4 shrink-0 text-rose-500" />
                  <span className="text-rose-500 font-medium">
                    Constant-time HMAC check rejected the tampered payload!
                  </span>
                </>
              ) : result.httpStatus === 502 ? (
                <>
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                  <span>Failed run persisted in Execution Queue — retry it in the Runs tab.</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  <span>
                    Signature verified · Status:{" "}
                    <strong className="font-mono">{String(result.body.status)}</strong> ·{" "}
                    {String(result.body.duration_ms ?? 0)}ms
                  </span>
                </>
              )}
            </div>

            {result.run && (
              <div className="space-y-2">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Executed Nodes ({result.run.step_traces.length})
                </div>
                {result.run.step_traces.map((tr) => (
                  <div
                    key={tr.step_id}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {tr.label}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] text-slate-400">
                          {tr.duration_ms}ms
                        </span>
                        <StatusBadge status={tr.status} />
                      </div>
                    </div>
                    {tr.error && (
                      <div className="mt-1.5 font-mono text-[11px] text-rose-500">{tr.error}</div>
                    )}
                    <pre className="mt-1.5 overflow-x-auto rounded bg-slate-950 p-2 font-mono text-[10px] text-slate-300">
                      {JSON.stringify(tr.output, null, 2)}
                    </pre>
                  </div>
                ))}
              </div>
            )}

            {!result.run && (
              <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-[11px] text-rose-300">
                {JSON.stringify(result.body, null, 2)}
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
