import { NextResponse } from "next/server";
import { z } from "zod";
import { sanitizeUser, setSessionCookie, verifyPassword } from "@/lib/security";
import { readStore } from "@/lib/store";

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid email and password" }, { status: 400 });
  }
  const store = readStore();
  const user = store.users.find((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase());
  if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }
  await setSessionCookie(user);
  return NextResponse.json({ user: sanitizeUser(user) });
}
