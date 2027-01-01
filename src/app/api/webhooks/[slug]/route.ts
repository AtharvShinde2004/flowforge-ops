import { NextResponse } from "next/server";
import { executeWorkflow } from "@/lib/engine";
import { verifyWebhookSignature } from "@/lib/security";
import { readStore, writeStore } from "@/lib/store";

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const store = readStore();
  const wf = store.workflows.find((w) => w.slug === slug);
  if (!wf) {
    return NextResponse.json({ error: `No workflow registered for webhook slug '${slug}'` }, { status: 404 });
  }
  if (!wf.is_active) {
    return NextResponse.json({ error: `Workflow '${slug}' is currently paused` }, { status: 409 });
  }

  const rawBody = await req.text();
  const sigHeader = req.headers.get("x-flowforge-signature");
  const timestamp = req.headers.get("x-flowforge-timestamp");
  const idemKey = req.headers.get("idempotency-key")?.trim() || null;
  const triggerSource =
    req.headers.get("x-flowforge-source") === "simulator" ? "simulator" : "webhook";
  const simulateFailure = req.headers.get("x-flowforge-simulate-failure") === "true";

  // Verify timestamp freshness if provided (5 minute replay window).
  if (timestamp) {
    const tsNum = Number(timestamp);
    if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > 300) {
      return NextResponse.json(
        { error: "Webhook timestamp expired or invalid (replay protection)" },
        { status: 401 }
      );
    }
  }

  // Always enforce HMAC-SHA256 signature verification when header is supplied,
  // or require it strictly on all webhook POST deliveries.
  const sigOk = verifyWebhookSignature(rawBody, wf.signing_secret, sigHeader, timestamp);
  if (!sigOk) {
    return NextResponse.json(
      {
        error: "Invalid or missing X-FlowForge-Signature (HMAC-SHA256 verification failed)",
        expected_format: "X-FlowForge-Signature: sha256=<hex_digest>",
      },
      { status: 401 }
    );
  }

  let payload: Record<string, unknown>;
  try {
    const parsed = JSON.parse(rawBody || "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Payload must be a JSON object");
    }
    payload = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON object payload" }, { status: 400 });
  }

  const run = executeWorkflow(store, wf, payload, {
    triggerSource,
    idempotencyKey: idemKey,
    signatureValid: true,
    simulateFailure,
  });
  writeStore(store);

  const statusCode = run.status === "failed" ? 502 : 200;
  return NextResponse.json(
    {
      status: run.status,
      run_id: run.id,
      duration_ms: run.duration_ms,
      workflow_slug: wf.slug,
      error: run.error_message,
      run,
    },
    { status: statusCode }
  );
}
