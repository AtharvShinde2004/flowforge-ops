import { NextResponse } from "next/server";
import { z } from "zod";
import { generateApiKey, getSessionUser, hasRole } from "@/lib/security";
import { appendAudit, newId, readStore, writeStore } from "@/lib/store";

const KeyCreateSchema = z.object({
  label: z.string().min(2).max(80),
  scope: z.enum(["webhooks:write", "workflows:read", "admin:full"]),
});

export async function GET() {
  const store = readStore();
  return NextResponse.json({
    items: store.api_keys.map(({ key_hash: _hidden, ...rest }) => rest),
  });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (!hasRole(user, ["owner"])) {
    return NextResponse.json({ error: "Only workspace owners can issue API keys" }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const parsed = KeyCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid API key request" }, { status: 400 });
  }
  const generated = generateApiKey();
  const store = readStore();
  const record = {
    id: newId("key"),
    label: parsed.data.label.trim(),
    prefix: generated.prefix,
    key_hash: generated.hash,
    scope: parsed.data.scope,
    created_by: user.name,
    created_at: new Date().toISOString(),
    last_used_at: null,
  };
  store.api_keys.unshift(record);
  appendAudit(store, user.name, user.role, "api_key.created", record.label, `Scope: ${record.scope}`);
  writeStore(store);

  const { key_hash: _hidden, ...safeRecord } = record;
  return NextResponse.json({ key: safeRecord, plaintext: generated.plaintext }, { status: 201 });
}

export async function DELETE(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (!hasRole(user, ["owner"])) {
    return NextResponse.json({ error: "Only workspace owners can revoke API keys" }, { status: 403 });
  }
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const store = readStore();
  const idx = store.api_keys.findIndex((k) => k.id === id);
  if (idx === -1) return NextResponse.json({ error: "API key not found" }, { status: 404 });
  const [removed] = store.api_keys.splice(idx, 1);
  appendAudit(store, user.name, user.role, "api_key.revoked", removed.label, `Revoked ${removed.prefix}`);
  writeStore(store);
  return NextResponse.json({ deleted: true, id });
}
