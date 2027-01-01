import { NextResponse } from "next/server";
import { getSessionUser, hasRole } from "@/lib/security";
import { resetStore } from "@/lib/store";

export async function POST() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (!hasRole(user, ["owner"])) {
    return NextResponse.json({ error: "Only workspace owners can reset demo data" }, { status: 403 });
  }
  resetStore();
  return NextResponse.json({ reset: true });
}
