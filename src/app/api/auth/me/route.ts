import { NextResponse } from "next/server";
import { clearSessionCookie, getSessionUser } from "@/lib/security";

export async function GET() {
  const user = await getSessionUser();
  return NextResponse.json({ user });
}

export async function DELETE() {
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
