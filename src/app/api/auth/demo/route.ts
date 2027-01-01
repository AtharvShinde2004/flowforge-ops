import { NextResponse } from "next/server";
import { z } from "zod";
import { sanitizeUser, setSessionCookie } from "@/lib/security";
import { appendAudit, readStore, writeStore } from "@/lib/store";

const DemoSchema = z.object({ role: z.enum(["owner", "operator", "viewer"]) });

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = DemoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid role selection" }, { status: 400 });
  }
  const store = readStore();
  const user = store.users.find((u) => u.role === parsed.data.role);
  if (!user) {
    return NextResponse.json({ error: "Demo account not found" }, { status: 404 });
  }
  await setSessionCookie(user);
  appendAudit(store, user.name, user.role, "auth.demo_login", user.email, `Switched session to ${user.role}`);
  writeStore(store);
  return NextResponse.json({ user: sanitizeUser(user) });
}
