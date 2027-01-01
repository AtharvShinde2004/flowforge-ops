import { NextResponse } from "next/server";
import { executeWorkflow } from "@/lib/engine";
import { getSessionUser, hasRole } from "@/lib/security";
import { appendAudit, readStore, writeStore } from "@/lib/store";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (!hasRole(user, ["owner", "operator"])) {
    return NextResponse.json({ error: `Role '${user.role}' cannot retry failed runs` }, { status: 403 });
  }

  const { id } = await context.params;
  const store = readStore();
  const original = store.runs.find((r) => r.id === id);
  if (!original) return NextResponse.json({ error: "Run not found" }, { status: 404 });
  const wf = store.workflows.find((w) => w.id === original.workflow_id);
  if (!wf) return NextResponse.json({ error: "Parent workflow no longer exists" }, { status: 404 });

  const retried = executeWorkflow(store, wf, original.payload, {
    triggerSource: "retry",
    idempotencyKey: original.idempotency_key,
    signatureValid: true,
    simulateFailure: false,
    retriedFromRunId: original.id,
  });
  appendAudit(
    store,
    user.name,
    user.role,
    "run.retried",
    original.id,
    `Retried failed run on ${wf.slug} -> ${retried.status} (${retried.id})`
  );
  writeStore(store);
  return NextResponse.json(retried, { status: 201 });
}
