import { NextResponse } from "next/server";
import { z } from "zod";
import { generateWebhookSecret, getSessionUser, hasRole } from "@/lib/security";
import { appendAudit, newId, readStore, writeStore } from "@/lib/store";

const StepSchema = z.object({
  id: z.string().min(1),
  type: z.enum([
    "webhook.received",
    "schedule.cron",
    "form.submitted",
    "condition.branch",
    "transform.map",
    "lead.upsert",
    "sheet.append",
    "email.notify",
    "http.webhook",
  ]),
  label: z.string().min(2).max(100),
  config: z.record(z.union([z.string(), z.number(), z.boolean()])),
});

const CreateWorkflowSchema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().max(400).default(""),
  category: z.enum(["sales", "billing", "support", "devops", "operations"]).default("operations"),
  steps: z.array(StepSchema).min(1).max(12),
  sample_payload: z.record(z.unknown()).default({ name: "Sample User", email: "user@example.com", score: 80 }),
});

export async function GET() {
  const store = readStore();
  const items = store.workflows.map((w) => ({
    ...w,
    run_count: store.runs.filter((r) => r.workflow_id === w.id).length,
    failed_count: store.runs.filter((r) => r.workflow_id === w.id && r.status === "failed").length,
  }));
  return NextResponse.json({ items });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (!hasRole(user, ["owner", "operator"])) {
    return NextResponse.json({ error: `Role '${user.role}' cannot create workflows` }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateWorkflowSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid workflow schema", details: parsed.error.flatten() }, { status: 400 });
  }

  const store = readStore();
  const baseSlug = parsed.data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  let slug = baseSlug || `flow-${Date.now()}`;
  if (store.workflows.some((w) => w.slug === slug)) {
    slug = `${slug}-${Math.floor(100 + Math.random() * 899)}`;
  }

  const now = new Date().toISOString();
  const workflow = {
    id: newId("wf"),
    workspace_id: "ws_primary",
    name: parsed.data.name.trim(),
    slug,
    description: parsed.data.description.trim(),
    category: parsed.data.category,
    is_active: true,
    signing_secret: generateWebhookSecret(),
    steps: parsed.data.steps,
    sample_payload: parsed.data.sample_payload,
    created_at: now,
    updated_at: now,
  };
  store.workflows.unshift(workflow);
  appendAudit(store, user.name, user.role, "workflow.created", slug, `Created workflow "${workflow.name}" (${workflow.steps.length} steps)`);
  writeStore(store);
  return NextResponse.json(workflow, { status: 201 });
}
