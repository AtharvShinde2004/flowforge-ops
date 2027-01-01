import { NextResponse } from "next/server";
import { z } from "zod";
import { computeWebhookSignature } from "@/lib/security";
import { readStore } from "@/lib/store";

const SignSchema = z.object({
  slug: z.string().min(1),
  rawBody: z.string(),
  timestamp: z.string().optional(),
});

// Helper used exclusively by the built-in interactive Webhook Simulator so users
// can test real HMAC-SHA256 verification without exposing tenant secrets unnecessarily.
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = SignSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid sign request" }, { status: 400 });
  }
  const store = readStore();
  const wf = store.workflows.find((w) => w.slug === parsed.data.slug);
  if (!wf) return NextResponse.json({ error: "Workflow not found" }, { status: 404 });

  const ts = parsed.data.timestamp ?? String(Math.floor(Date.now() / 1000));
  const signature = computeWebhookSignature(parsed.data.rawBody, wf.signing_secret, ts);
  return NextResponse.json({ timestamp: ts, signature });
}
