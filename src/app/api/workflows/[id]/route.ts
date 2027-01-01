import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser, hasRole } from "@/lib/security";
import { appendAudit, readStore, writeStore } from "@/lib/store";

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

const PatchSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  description: z.string().max(400).optional(),
  is_active: z.boolean().optional(),
  steps: z.array(StepSchema).min(1).max(12).optional(),
  sample_payload: z.record(z.unknown()).optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const store = readStore();
  const wf = store.workflows.find((w) => w.id === id || w.slug === id);
  if (!wf) return NextResponse.json({ error: "Workflow not found" }, { status: 404 });
  return NextResponse.json(wf);
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (!hasRole(user, ["owner", "operator"])) {
    return NextResponse.json({ error: `Role '${user.role}' cannot update workflows` }, { status: 403 });
  }
  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
  }
  const store = readStore();
  const wf = store.workflows.find((w) => w.id === id);
  if (!wf) return NextResponse.json({ error: "Workflow not found" }, { status: 404 });

  if (parsed.data.name !== undefined) wf.name = parsed.data.name.trim();
  if (parsed.data.description !== undefined) wf.description = parsed.data.description.trim();
  if (parsed.data.is_active !== undefined) wf.is_active = parsed.data.is_active;
  if (parsed.data.steps !== undefined) wf.steps = parsed.data.steps;
  if (parsed.data.sample_payload !== undefined) wf.sample_payload = parsed.data.sample_payload;
  wf.updated_at = new Date().toISOString();

  appendAudit(
    store,
    user.name,
    user.role,
    "workflow.updated",
    wf.slug,
    `Updated ${Object.keys(parsed.data).join(", ")}`
  );
  writeStore(store);
  return NextResponse.json(wf);
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (!hasRole(user, ["owner"])) {
    return NextResponse.json({ error: "Only workspace owners can delete workflows" }, { status: 403 });
  }
  const { id } = await context.params;
  const store = readStore();
  const idx = store.workflows.findIndex((w) => w.id === id);
  if (idx === -1) return NextResponse.json({ error: "Workflow not found" }, { status: 404 });
  const [removed] = store.workflows.splice(idx, 1);
  appendAudit(store, user.name, user.role, "workflow.deleted", removed.slug, `Deleted workflow "${removed.name}"`);
  writeStore(store);
  return NextResponse.json({ deleted: true, id });
}
