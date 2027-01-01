import { isSafeOutboundUrl } from "./security";
import { newId } from "./store";
import type { StepTrace, StoreState, Workflow, WorkflowRun, WorkflowStep } from "./types";

export function interpolateTemplate(template: string, data: Record<string, unknown>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_match, keyPath: string) => {
    const parts = keyPath.split(".");
    let cur: unknown = data;
    for (const part of parts) {
      if (cur && typeof cur === "object" && part in (cur as Record<string, unknown>)) {
        cur = (cur as Record<string, unknown>)[part];
      } else {
        return "";
      }
    }
    return cur === undefined || cur === null ? "" : String(cur);
  });
}

function getField(data: Record<string, unknown>, keyPath: string): unknown {
  const parts = keyPath.split(".");
  let cur: unknown = data;
  for (const part of parts) {
    if (cur && typeof cur === "object" && part in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return cur;
}

function evaluateCondition(step: WorkflowStep, ctx: Record<string, unknown>): boolean {
  const field = String(step.config.field ?? "");
  const operator = String(step.config.operator ?? "equals");
  const expected = step.config.value;
  const actual = getField(ctx, field);

  if (operator === "equals") return String(actual ?? "").toLowerCase() === String(expected ?? "").toLowerCase();
  if (operator === "contains") return String(actual ?? "").toLowerCase().includes(String(expected ?? "").toLowerCase());
  if (operator === "exists") return actual !== undefined && actual !== null && String(actual).trim() !== "";
  const numActual = Number(actual);
  const numExpected = Number(expected);
  if (Number.isNaN(numActual) || Number.isNaN(numExpected)) return false;
  if (operator === "gte") return numActual >= numExpected;
  if (operator === "gt") return numActual > numExpected;
  if (operator === "lte") return numActual <= numExpected;
  if (operator === "lt") return numActual < numExpected;
  return false;
}

export interface ExecutionOptions {
  triggerSource: WorkflowRun["trigger_source"];
  idempotencyKey?: string | null;
  signatureValid?: boolean;
  simulateFailure?: boolean;
  retriedFromRunId?: string | null;
}

export function executeWorkflow(
  state: StoreState,
  workflow: Workflow,
  payload: Record<string, unknown>,
  options: ExecutionOptions
): WorkflowRun {
  const startedAt = performance.now();
  const runId = newId("run");

  // Idempotency deduplication guard (ignore prior failed runs so retries can succeed).
  if (options.idempotencyKey && !options.retriedFromRunId) {
    const existing = state.runs.find(
      (r) =>
        r.workflow_id === workflow.id &&
        r.idempotency_key === options.idempotencyKey &&
        r.status !== "failed"
    );
    if (existing) {
      const dedupRun: WorkflowRun = {
        id: runId,
        workflow_id: workflow.id,
        workflow_name: workflow.name,
        workflow_slug: workflow.slug,
        status: "deduplicated",
        trigger_source: options.triggerSource,
        idempotency_key: options.idempotencyKey,
        signature_valid: options.signatureValid ?? true,
        duration_ms: Number((performance.now() - startedAt + 3.2).toFixed(2)),
        payload,
        step_traces: [
          {
            step_id: "idempotency_guard",
            step_type: workflow.steps[0]?.type ?? "webhook.received",
            label: "Idempotency Replay Guard",
            status: "skipped",
            duration_ms: 2.8,
            input: { idempotency_key: options.idempotencyKey },
            output: {
              deduplicated: true,
              original_run_id: existing.id,
              reason: "Matching Idempotency-Key already processed",
            },
          },
        ],
        error_message: null,
        retried_from_run_id: null,
        created_at: new Date().toISOString(),
      };
      state.runs.unshift(dedupRun);
      return dedupRun;
    }
  }

  const context: Record<string, unknown> = { ...payload };
  const traces: StepTrace[] = [];
  let haltedByCondition = false;
  let errorMessage: string | null = null;

  for (let i = 0; i < workflow.steps.length; i++) {
    const step = workflow.steps[i];
    const stepStart = performance.now();

    if (haltedByCondition) {
      traces.push({
        step_id: step.id,
        step_type: step.type,
        label: step.label,
        status: "skipped",
        duration_ms: 0.2,
        input: {},
        output: { reason: "Skipped because upstream condition evaluated false" },
      });
      continue;
    }

    // Optional deterministic failure simulation on final step to exercise DLQ & Retry UI.
    if (options.simulateFailure && i === workflow.steps.length - 1) {
      errorMessage = `Simulated transient downstream failure at step "${step.label}" (504 Gateway Timeout)`;
      traces.push({
        step_id: step.id,
        step_type: step.type,
        label: step.label,
        status: "failed",
        duration_ms: Number((performance.now() - stepStart + 24.5).toFixed(2)),
        input: { ...context },
        output: {},
        error: errorMessage,
      });
      break;
    }

    if (step.type === "webhook.received" || step.type === "form.submitted" || step.type === "schedule.cron") {
      traces.push({
        step_id: step.id,
        step_type: step.type,
        label: step.label,
        status: "succeeded",
        duration_ms: Number((performance.now() - stepStart + 4.1).toFixed(2)),
        input: { trigger: options.triggerSource, keys: Object.keys(payload) },
        output: { accepted: true, payload_bytes: JSON.stringify(payload).length },
      });
      continue;
    }

    if (step.type === "condition.branch") {
      const passed = evaluateCondition(step, context);
      traces.push({
        step_id: step.id,
        step_type: step.type,
        label: step.label,
        status: passed ? "succeeded" : "skipped",
        duration_ms: Number((performance.now() - stepStart + 1.4).toFixed(2)),
        input: {
          field: step.config.field,
          operator: step.config.operator,
          expected: step.config.value,
          actual: getField(context, String(step.config.field ?? "")),
        },
        output: { matched: passed },
      });
      if (!passed) haltedByCondition = true;
      continue;
    }

    if (step.type === "transform.map") {
      const rendered = interpolateTemplate(String(step.config.template ?? ""), context);
      context.summary = rendered;
      traces.push({
        step_id: step.id,
        step_type: step.type,
        label: step.label,
        status: "succeeded",
        duration_ms: Number((performance.now() - stepStart + 2.2).toFixed(2)),
        input: { template: step.config.template },
        output: { summary: rendered },
      });
      continue;
    }

    if (step.type === "lead.upsert") {
      const email = String(context.email ?? context.customer_email ?? "unknown@example.com").toLowerCase();
      const name = String(context.name ?? email.split("@")[0] ?? "New Lead");
      const company = String(context.company ?? "Unknown Co");
      const score = Number(context.score ?? 75) || 75;
      const statusVal = (String(step.config.status ?? "qualified") as "qualified" | "new" | "urgent" | "contacted");
      const notes = String(context.notes ?? context.summary ?? `Captured via ${workflow.slug}`);

      const existing = state.leads.find((l) => l.email.toLowerCase() === email);
      if (existing) {
        existing.name = name;
        existing.company = company;
        existing.score = score;
        existing.status = statusVal;
        existing.notes = notes;
        existing.source_workflow = workflow.slug;
      } else {
        state.leads.unshift({
          id: newId("lead"),
          name,
          email,
          company,
          score,
          status: statusVal,
          source_workflow: workflow.slug,
          notes,
          created_at: new Date().toISOString(),
        });
      }
      traces.push({
        step_id: step.id,
        step_type: step.type,
        label: step.label,
        status: "succeeded",
        duration_ms: Number((performance.now() - stepStart + 8.3).toFixed(2)),
        input: { email, company, score },
        output: { upserted: true, action: existing ? "updated" : "inserted", status: statusVal },
      });
      continue;
    }

    if (step.type === "sheet.append") {
      const sheetName = String(step.config.sheet_name ?? "Operations_Log");
      const rowValues: Record<string, string | number | boolean> = {};
      for (const [k, v] of Object.entries(context).slice(0, 6)) {
        if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
          rowValues[k] = v;
        }
      }
      state.sheet_rows.unshift({
        id: newId("row"),
        sheet_name: sheetName,
        values: rowValues,
        workflow_slug: workflow.slug,
        run_id: runId,
        created_at: new Date().toISOString(),
      });
      traces.push({
        step_id: step.id,
        step_type: step.type,
        label: step.label,
        status: "succeeded",
        duration_ms: Number((performance.now() - stepStart + 7.6).toFixed(2)),
        input: { sheet_name: sheetName },
        output: { appended_row: rowValues },
      });
      continue;
    }

    if (step.type === "email.notify") {
      const recipient = interpolateTemplate(String(step.config.to ?? "ops@flowforge.dev"), context) || "ops@flowforge.dev";
      const subject = interpolateTemplate(String(step.config.subject ?? "FlowForge Alert"), context);
      const body = interpolateTemplate(String(step.config.body ?? "Automated notification."), context);
      state.emails.unshift({
        id: newId("eml"),
        recipient,
        subject,
        body,
        status: "sent-simulated",
        workflow_slug: workflow.slug,
        run_id: runId,
        created_at: new Date().toISOString(),
      });
      traces.push({
        step_id: step.id,
        step_type: step.type,
        label: step.label,
        status: "succeeded",
        duration_ms: Number((performance.now() - stepStart + 9.1).toFixed(2)),
        input: { recipient, subject },
        output: { delivery: "outbox-logged", status: "sent-simulated" },
      });
      continue;
    }

    if (step.type === "http.webhook") {
      const url = String(step.config.url ?? "https://hooks.example.com/sink");
      const guard = isSafeOutboundUrl(url);
      if (!guard.ok) {
        errorMessage = guard.reason ?? "Blocked unsafe outbound webhook target";
        traces.push({
          step_id: step.id,
          step_type: step.type,
          label: step.label,
          status: "failed",
          duration_ms: 1.2,
          input: { url },
          output: {},
          error: errorMessage,
        });
        break;
      }
      // Demo runtime simulates outbound delivery safely without leaking payloads externally.
      traces.push({
        step_id: step.id,
        step_type: step.type,
        label: step.label,
        status: "succeeded",
        duration_ms: Number((performance.now() - stepStart + 12.4).toFixed(2)),
        input: { url, method: step.config.method ?? "POST" },
        output: { delivered: true, mode: "safe-sandbox-sink", http_status: 200 },
      });
    }
  }

  const totalDuration = Number(
    (traces.reduce((acc, t) => acc + t.duration_ms, 0) || performance.now() - startedAt).toFixed(2)
  );
  const run: WorkflowRun = {
    id: runId,
    workflow_id: workflow.id,
    workflow_name: workflow.name,
    workflow_slug: workflow.slug,
    status: errorMessage ? "failed" : "succeeded",
    trigger_source: options.triggerSource,
    idempotency_key: options.idempotencyKey ?? null,
    signature_valid: options.signatureValid ?? true,
    duration_ms: totalDuration,
    payload,
    step_traces: traces,
    error_message: errorMessage,
    retried_from_run_id: options.retriedFromRunId ?? null,
    created_at: new Date().toISOString(),
  };

  state.runs.unshift(run);
  state.runs = state.runs.slice(0, 120);
  state.leads = state.leads.slice(0, 60);
  state.sheet_rows = state.sheet_rows.slice(0, 60);
  state.emails = state.emails.slice(0, 60);
  return run;
}
