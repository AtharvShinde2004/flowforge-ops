import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { generateWebhookSecret, hashPassword, sha256Hex } from "./security";
import type { AuditLogEntry, SheetRow, StoreState, Workflow, WorkflowRun } from "./types";

function getStorePath(): string {
  if (process.env.VERCEL) {
    return "/tmp/flowforge-ops-store.json";
  }
  const dir = path.join(process.cwd(), ".data");
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return path.join(dir, "flowforge-ops-store.json");
}

function isoDaysAgo(days: number, hourOffset = 0): string {
  const d = new Date(Date.now() - days * 24 * 60 * 60 * 1000 - hourOffset * 60 * 60 * 1000);
  return d.toISOString();
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

export function buildSeedState(): StoreState {
  const users = [
    {
      id: "usr_owner",
      email: "owner@flowforge.dev",
      name: "Atharv Owner",
      role: "owner" as const,
      password_hash: hashPassword("OwnerDemo#2027"),
      created_at: isoDaysAgo(30),
    },
    {
      id: "usr_operator",
      email: "operator@flowforge.dev",
      name: "Meera Operator",
      role: "operator" as const,
      password_hash: hashPassword("OperatorDemo#2027"),
      created_at: isoDaysAgo(28),
    },
    {
      id: "usr_viewer",
      email: "viewer@flowforge.dev",
      name: "Kabir Viewer",
      role: "viewer" as const,
      password_hash: hashPassword("ViewerDemo#2027"),
      created_at: isoDaysAgo(20),
    },
  ];

  const workflows: Workflow[] = [
    {
      id: "wf_b2b_leads",
      workspace_id: "ws_primary",
      name: "B2B Lead Qualification & Outreach",
      slug: "b2b-lead-intake",
      description:
        "Scores incoming prospect webhooks, upserts qualified leads into CRM, appends a row to the outreach sheet, and queues a personalized email.",
      category: "sales",
      is_active: true,
      signing_secret: generateWebhookSecret(),
      steps: [
        {
          id: "s1",
          type: "webhook.received",
          label: "Inbound Lead Webhook",
          config: { auth: "hmac-sha256", source: "landing-form" },
        },
        {
          id: "s2",
          type: "condition.branch",
          label: "Score >= 70 Check",
          config: { field: "score", operator: "gte", value: 70 },
        },
        {
          id: "s3",
          type: "lead.upsert",
          label: "Upsert CRM Lead",
          config: { status: "qualified" },
        },
        {
          id: "s4",
          type: "sheet.append",
          label: "Log to B2B Pipeline Sheet",
          config: { sheet_name: "B2B_Pipeline_Q1" },
        },
        {
          id: "s5",
          type: "email.notify",
          label: "Send Intro Outreach Email",
          config: {
            to: "{{email}}",
            subject: "Welcome {{name}} — Quick intro from FlowForge",
            body: "Hi {{name}}, thanks for reaching out from {{company}}. Our team scored your project request at {{score}}/100 and will share a tailored walkthrough shortly.",
          },
        },
      ],
      sample_payload: {
        name: "Riya Deshmukh",
        email: "riya@acme-logistics.in",
        company: "Acme Logistics",
        score: 86,
        channel: "website",
        notes: "Needs Next.js + FastAPI RAG assistant for ops team.",
      },
      created_at: isoDaysAgo(24),
      updated_at: isoDaysAgo(1),
    },
    {
      id: "wf_payment_recovery",
      workspace_id: "ws_primary",
      name: "Payment Failure Recovery Sequence",
      slug: "payment-failed",
      description:
        "Normalizes billing webhook events, checks retry attempts, sends dunning notice, and notifies the finance Slack webhook.",
      category: "billing",
      is_active: true,
      signing_secret: generateWebhookSecret(),
      steps: [
        {
          id: "p1",
          type: "webhook.received",
          label: "Billing Failure Event",
          config: { auth: "hmac-sha256", source: "stripe-compat" },
        },
        {
          id: "p2",
          type: "transform.map",
          label: "Normalize Invoice Fields",
          config: { template: "Invoice {{invoice_id}} failed for {{customer_email}} ({{amount}})" },
        },
        {
          id: "p3",
          type: "condition.branch",
          label: "Retry Count < 3",
          config: { field: "attempt", operator: "lt", value: 3 },
        },
        {
          id: "p4",
          type: "email.notify",
          label: "Send Retry Reminder",
          config: {
            to: "{{customer_email}}",
            subject: "Action required: Payment retry for {{invoice_id}}",
            body: "We could not process payment of {{amount}} for {{company}}. Please update your card before attempt #3.",
          },
        },
        {
          id: "p5",
          type: "http.webhook",
          label: "Dispatch Slack Billing Alert",
          config: { url: "https://hooks.example.com/billing-ops", method: "POST" },
        },
      ],
      sample_payload: {
        invoice_id: "INV-2027-0491",
        customer_email: "billing@vermaexports.com",
        company: "Verma Exports",
        amount: "₹14,900",
        attempt: 1,
        score: 80,
      },
      created_at: isoDaysAgo(18),
      updated_at: isoDaysAgo(2),
    },
    {
      id: "wf_inquiry_triage",
      workspace_id: "ws_primary",
      name: "Urgent Client Inquiry Auto-Triage",
      slug: "inquiry-triage",
      description:
        "Routes incoming contact form submissions by urgency, logs high-priority leads directly into CRM, and alerts the on-call owner.",
      category: "support",
      is_active: true,
      signing_secret: generateWebhookSecret(),
      steps: [
        {
          id: "t1",
          type: "form.submitted",
          label: "Contact Form Submission",
          config: { source: "web-portal" },
        },
        {
          id: "t2",
          type: "condition.branch",
          label: "Priority is urgent",
          config: { field: "priority", operator: "equals", value: "urgent" },
        },
        {
          id: "t3",
          type: "lead.upsert",
          label: "Flag Urgent Ticket Lead",
          config: { status: "urgent" },
        },
        {
          id: "t4",
          type: "email.notify",
          label: "Alert Account Lead",
          config: {
            to: "ops@flowforge.dev",
            subject: "[URGENT] Inquiry from {{company}}",
            body: "{{name}} ({{email}}) flagged an urgent inquiry: {{notes}}",
          },
        },
      ],
      sample_payload: {
        name: "Siddharth Kulkarni",
        email: "sid@metrofleet.io",
        company: "MetroFleet",
        priority: "urgent",
        score: 92,
        notes: "Production webhook receiver timing out since 14:20 IST.",
      },
      created_at: isoDaysAgo(15),
      updated_at: isoDaysAgo(3),
    },
    {
      id: "wf_deploy_incident",
      workspace_id: "ws_primary",
      name: "Deploy Incident Router",
      slug: "deploy-incident",
      description:
        "Monitors CI/CD health alerts, checks severity, writes incident log to sheet, and triggers webhook escalation.",
      category: "devops",
      is_active: true,
      signing_secret: generateWebhookSecret(),
      steps: [
        {
          id: "d1",
          type: "webhook.received",
          label: "CI/CD Alert Webhook",
          config: { auth: "hmac-sha256", source: "github-actions" },
        },
        {
          id: "d2",
          type: "condition.branch",
          label: "Severity is high",
          config: { field: "severity", operator: "equals", value: "high" },
        },
        {
          id: "d3",
          type: "sheet.append",
          label: "Record Incident Ledger",
          config: { sheet_name: "Incident_Log_2027" },
        },
        {
          id: "d4",
          type: "http.webhook",
          label: "Notify Pager Escalation",
          config: { url: "https://hooks.example.com/pager-oncall", method: "POST" },
        },
      ],
      sample_payload: {
        service: "api-gateway-prod",
        severity: "high",
        commit: "a4f91b2",
        company: "Platform Infra",
        error_rate: "4.8%",
      },
      created_at: isoDaysAgo(12),
      updated_at: isoDaysAgo(1),
    },
    {
      id: "wf_nightly_digest",
      workspace_id: "ws_primary",
      name: "Nightly Data Quality Digest",
      slug: "nightly-digest",
      description:
        "Scheduled summary job aggregating ingestion health metrics into the analytics sheet and dispatching a morning briefing.",
      category: "operations",
      is_active: false,
      signing_secret: generateWebhookSecret(),
      steps: [
        {
          id: "n1",
          type: "schedule.cron",
          label: "Daily 08:00 IST Cron",
          config: { cron: "30 2 * * *" },
        },
        {
          id: "n2",
          type: "sheet.append",
          label: "Archive Daily Summary",
          config: { sheet_name: "Ops_Digest" },
        },
        {
          id: "n3",
          type: "email.notify",
          label: "Email Ops Briefing",
          config: {
            to: "leadership@flowforge.dev",
            subject: "Daily Ops Digest — {{date}}",
            body: "Processed {{events_count}} events with {{success_rate}} delivery success.",
          },
        },
      ],
      sample_payload: {
        date: "2027-01-01",
        events_count: 1420,
        success_rate: "98.4%",
      },
      created_at: isoDaysAgo(10),
      updated_at: isoDaysAgo(4),
    },
  ];

  const runs: WorkflowRun[] = [];
  const seededPattern: Array<{
    wfIdx: number;
    day: number;
    hour: number;
    status: WorkflowRun["status"];
    source: WorkflowRun["trigger_source"];
    duration: number;
    err?: string;
    key?: string;
  }> = [
    { wfIdx: 0, day: 0, hour: 1, status: "succeeded", source: "webhook", duration: 48.2, key: "evt_001" },
    { wfIdx: 1, day: 0, hour: 3, status: "failed", source: "webhook", duration: 184.5, err: "Downstream Slack webhook timed out (504 Gateway Timeout)" },
    { wfIdx: 0, day: 0, hour: 5, status: "deduplicated", source: "webhook", duration: 6.1, key: "evt_001" },
    { wfIdx: 2, day: 1, hour: 2, status: "succeeded", source: "simulator", duration: 36.8 },
    { wfIdx: 3, day: 1, hour: 7, status: "succeeded", source: "webhook", duration: 41.0 },
    { wfIdx: 0, day: 2, hour: 4, status: "succeeded", source: "webhook", duration: 52.3 },
    { wfIdx: 1, day: 2, hour: 8, status: "succeeded", source: "retry", duration: 44.7 },
    { wfIdx: 2, day: 3, hour: 1, status: "succeeded", source: "webhook", duration: 33.4 },
    { wfIdx: 3, day: 3, hour: 6, status: "failed", source: "webhook", duration: 210.2, err: "Pager endpoint returned 503 Service Unavailable — queued in DLQ" },
    { wfIdx: 0, day: 4, hour: 2, status: "succeeded", source: "webhook", duration: 47.9 },
    { wfIdx: 1, day: 5, hour: 3, status: "succeeded", source: "webhook", duration: 55.1 },
    { wfIdx: 0, day: 6, hour: 4, status: "succeeded", source: "webhook", duration: 49.4 },
    { wfIdx: 4, day: 7, hour: 1, status: "succeeded", source: "cron", duration: 29.0 },
    { wfIdx: 2, day: 8, hour: 5, status: "succeeded", source: "webhook", duration: 38.6 },
    { wfIdx: 0, day: 9, hour: 3, status: "succeeded", source: "webhook", duration: 51.2 },
    { wfIdx: 1, day: 10, hour: 2, status: "deduplicated", source: "webhook", duration: 5.4, key: "evt_pay_09" },
    { wfIdx: 3, day: 11, hour: 6, status: "succeeded", source: "webhook", duration: 42.1 },
    { wfIdx: 0, day: 12, hour: 2, status: "succeeded", source: "webhook", duration: 46.0 },
  ];

  seededPattern.forEach((p, idx) => {
    const wf = workflows[p.wfIdx];
    const runId = `run_seed_${String(idx + 1).padStart(3, "0")}`;
    const stepTraces = wf.steps.map((step, sIdx) => {
      const isLast = sIdx === wf.steps.length - 1;
      const failed = p.status === "failed" && isLast;
      return {
        step_id: step.id,
        step_type: step.type,
        label: step.label,
        status: p.status === "deduplicated" ? ("skipped" as const) : failed ? ("failed" as const) : ("succeeded" as const),
        duration_ms: Number((p.duration / Math.max(1, wf.steps.length)).toFixed(1)),
        input: wf.sample_payload,
        output: failed ? {} : { ok: true, simulated: true, step: step.type },
        error: failed ? p.err : undefined,
      };
    });

    runs.push({
      id: runId,
      workflow_id: wf.id,
      workflow_name: wf.name,
      workflow_slug: wf.slug,
      status: p.status,
      trigger_source: p.source,
      idempotency_key: p.key ?? `seed_key_${idx + 1}`,
      signature_valid: true,
      duration_ms: p.duration,
      payload: wf.sample_payload,
      step_traces: stepTraces,
      error_message: p.err ?? null,
      retried_from_run_id: p.source === "retry" ? "run_seed_002" : null,
      created_at: isoDaysAgo(p.day, p.hour),
    });
  });

  const leads = [
    {
      id: "lead_01",
      name: "Ananya Nair",
      email: "ananya@finbridge.in",
      company: "FinBridge Analytics",
      score: 91,
      status: "qualified" as const,
      source_workflow: "b2b-lead-intake",
      notes: "Requested architecture review for RAG + webhook hub.",
      created_at: isoDaysAgo(0, 1),
    },
    {
      id: "lead_02",
      name: "Karan Mehta",
      email: "karan@swiftcargo.co",
      company: "SwiftCargo Logistics",
      score: 84,
      status: "qualified" as const,
      source_workflow: "b2b-lead-intake",
      notes: "Migrating manual n8n scripts to custom Next.js portal.",
      created_at: isoDaysAgo(2, 4),
    },
    {
      id: "lead_03",
      name: "Siddharth Kulkarni",
      email: "sid@metrofleet.io",
      company: "MetroFleet",
      score: 92,
      status: "urgent" as const,
      source_workflow: "inquiry-triage",
      notes: "Production webhook receiver timing out since 14:20 IST.",
      created_at: isoDaysAgo(1, 2),
    },
    {
      id: "lead_04",
      name: "Neha Patil",
      email: "neha@orbithealth.com",
      company: "Orbit Health",
      score: 76,
      status: "contacted" as const,
      source_workflow: "b2b-lead-intake",
      notes: "Evaluating multi-tenant RBAC dashboard for clinics.",
      created_at: isoDaysAgo(4, 2),
    },
    {
      id: "lead_05",
      name: "Vikram Joshi",
      email: "vikram@deccancabs.in",
      company: "Deccan Cabs",
      score: 79,
      status: "new" as const,
      source_workflow: "b2b-lead-intake",
      notes: "Corporate transport booking automation inquiry.",
      created_at: isoDaysAgo(6, 4),
    },
  ];

  const sheet_rows: SheetRow[] = [
    {
      id: "row_01",
      sheet_name: "B2B_Pipeline_Q1",
      values: { name: "Ananya Nair", company: "FinBridge Analytics", score: 91, email: "ananya@finbridge.in" },
      workflow_slug: "b2b-lead-intake",
      run_id: "run_seed_001",
      created_at: isoDaysAgo(0, 1),
    },
    {
      id: "row_02",
      sheet_name: "B2B_Pipeline_Q1",
      values: { name: "Karan Mehta", company: "SwiftCargo Logistics", score: 84, email: "karan@swiftcargo.co" },
      workflow_slug: "b2b-lead-intake",
      run_id: "run_seed_006",
      created_at: isoDaysAgo(2, 4),
    },
    {
      id: "row_03",
      sheet_name: "Incident_Log_2027",
      values: { service: "api-gateway-prod", severity: "high", commit: "a4f91b2", error_rate: "4.8%" },
      workflow_slug: "deploy-incident",
      run_id: "run_seed_005",
      created_at: isoDaysAgo(1, 7),
    },
    {
      id: "row_04",
      sheet_name: "Ops_Digest",
      values: { date: "2026-12-25", events_count: 1384, success_rate: "98.1%" },
      workflow_slug: "nightly-digest",
      run_id: "run_seed_013",
      created_at: isoDaysAgo(7, 1),
    },
  ];

  const emails = [
    {
      id: "eml_01",
      recipient: "ananya@finbridge.in",
      subject: "Welcome Ananya Nair — Quick intro from FlowForge",
      body: "Hi Ananya Nair, thanks for reaching out from FinBridge Analytics. Our team scored your project request at 91/100.",
      status: "sent-simulated" as const,
      workflow_slug: "b2b-lead-intake",
      run_id: "run_seed_001",
      created_at: isoDaysAgo(0, 1),
    },
    {
      id: "eml_02",
      recipient: "ops@flowforge.dev",
      subject: "[URGENT] Inquiry from MetroFleet",
      body: "Siddharth Kulkarni (sid@metrofleet.io) flagged an urgent inquiry: Production webhook receiver timing out.",
      status: "sent-simulated" as const,
      workflow_slug: "inquiry-triage",
      run_id: "run_seed_004",
      created_at: isoDaysAgo(1, 2),
    },
    {
      id: "eml_03",
      recipient: "billing@vermaexports.com",
      subject: "Action required: Payment retry for INV-2027-0491",
      body: "We could not process payment of ₹14,900 for Verma Exports. Please update your card before attempt #3.",
      status: "sent-simulated" as const,
      workflow_slug: "payment-failed",
      run_id: "run_seed_007",
      created_at: isoDaysAgo(2, 8),
    },
  ];

  const api_keys = [
    {
      id: "key_01",
      label: "Production Landing Form",
      prefix: "ff_live_9K2pQx…",
      key_hash: sha256Hex("ff_live_seed_prod_landing_key_placeholder"),
      scope: "webhooks:write" as const,
      created_by: "Atharv Owner",
      created_at: isoDaysAgo(20),
      last_used_at: isoDaysAgo(0, 1),
    },
    {
      id: "key_02",
      label: "CI/CD Monitoring Reader",
      prefix: "ff_live_3MzRt7…",
      key_hash: sha256Hex("ff_live_seed_cicd_reader_key_placeholder"),
      scope: "workflows:read" as const,
      created_by: "Atharv Owner",
      created_at: isoDaysAgo(11),
      last_used_at: isoDaysAgo(1, 7),
    },
  ];

  const audit_logs: AuditLogEntry[] = [
    {
      id: "aud_01",
      actor_name: "Atharv Owner",
      actor_role: "owner",
      action: "api_key.created",
      resource: "Production Landing Form",
      details: "Issued scoped webhooks:write key (SHA-256 hashed at rest)",
      created_at: isoDaysAgo(20),
    },
    {
      id: "aud_02",
      actor_name: "Meera Operator",
      actor_role: "operator",
      action: "run.retried",
      resource: "run_seed_002",
      details: "Replayed failed billing recovery run → succeeded as run_seed_007",
      created_at: isoDaysAgo(2, 8),
    },
    {
      id: "aud_03",
      actor_name: "Atharv Owner",
      actor_role: "owner",
      action: "workflow.paused",
      resource: "nightly-digest",
      details: "Temporarily paused scheduled digest during schema migration window",
      created_at: isoDaysAgo(4),
    },
  ];

  return {
    workspace_name: "TechCognita Ops Workspace",
    users,
    workflows,
    runs,
    leads,
    sheet_rows,
    emails,
    api_keys,
    audit_logs,
  };
}

const g = globalThis as typeof globalThis & { __ffStore?: StoreState };

export function readStore(): StoreState {
  if (g.__ffStore) return g.__ffStore;
  const filePath = getStorePath();
  if (fs.existsSync(filePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as StoreState;
      if (parsed && Array.isArray(parsed.workflows) && Array.isArray(parsed.users)) {
        g.__ffStore = parsed;
        return parsed;
      }
    } catch {
      // fall through and reseed cleanly
    }
  }
  const seeded = buildSeedState();
  writeStore(seeded);
  return seeded;
}

export function writeStore(state: StoreState): void {
  g.__ffStore = state;
  try {
    const filePath = getStorePath();
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), "utf8");
    fs.renameSync(tmp, filePath);
  } catch {
    // Keep in-memory state if read-only fs occurs.
  }
}

export function resetStore(): StoreState {
  const seeded = buildSeedState();
  writeStore(seeded);
  return seeded;
}

export function appendAudit(
  state: StoreState,
  actorName: string,
  actorRole: string,
  action: string,
  resource: string,
  details: string
): void {
  state.audit_logs.unshift({
    id: newId("aud"),
    actor_name: actorName,
    actor_role: actorRole,
    action,
    resource,
    details,
    created_at: new Date().toISOString(),
  });
  state.audit_logs = state.audit_logs.slice(0, 80);
}
