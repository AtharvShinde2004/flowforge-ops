import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { PublicUser, Role, UserRecord } from "./types";

const SESSION_COOKIE = "ff_session";
const FALLBACK_SECRET = crypto.randomBytes(32).toString("hex");

function getSecret(): string {
  // Prefer persistent env secret in production; ephemeral CSPRNG keeps dev/demo safe with zero hardcoded secrets.
  const globalHolder = globalThis as typeof globalThis & { __ffSessionSecret?: string };
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16) {
    return process.env.SESSION_SECRET.trim();
  }
  if (!globalHolder.__ffSessionSecret) {
    globalHolder.__ffSessionSecret = FALLBACK_SECRET;
  }
  return globalHolder.__ffSessionSecret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function computeWebhookSignature(
  rawBody: string,
  secret: string,
  timestamp?: string | null
): string {
  const signingInput = timestamp ? `${timestamp}.${rawBody}` : rawBody;
  const mac = crypto.createHmac("sha256", secret).update(signingInput, "utf8").digest("hex");
  return `sha256=${mac}`;
}

export function verifyWebhookSignature(
  rawBody: string,
  secret: string,
  providedHeader: string | null,
  timestamp?: string | null
): boolean {
  if (!providedHeader || !providedHeader.startsWith("sha256=")) return false;
  const expected = computeWebhookSignature(rawBody, secret, timestamp);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(providedHeader.trim(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateApiKey(): { plaintext: string; prefix: string; hash: string } {
  const raw = crypto.randomBytes(20).toString("base64url");
  const plaintext = `ff_live_${raw}`;
  return {
    plaintext,
    prefix: plaintext.slice(0, 14) + "…",
    hash: sha256Hex(plaintext),
  };
}

export function generateWebhookSecret(): string {
  return `whsec_${crypto.randomBytes(16).toString("hex")}`;
}

export function signSessionToken(user: UserRecord): string {
  const payload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 12,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", getSecret()).update(encoded, "utf8").digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): PublicUser | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto.createHmac("sha256", getSecret()).update(encoded, "utf8").digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (typeof payload.exp !== "number" || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      role: payload.role as Role,
      created_at: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<PublicUser | null> {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  return verifySessionToken(raw);
}

export async function setSessionCookie(user: UserRecord): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, signSessionToken(user), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export function sanitizeUser(u: UserRecord): PublicUser {
  return { id: u.id, email: u.email, name: u.name, role: u.role, created_at: u.created_at };
}

export function hasRole(user: PublicUser | null, allowed: Role[]): boolean {
  return Boolean(user && allowed.includes(user.role));
}

export function isSafeOutboundUrl(rawUrl: string): { ok: boolean; reason?: string } {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { ok: false, reason: "Only http/https protocols are allowed" };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith(".internal")
    ) {
      return { ok: false, reason: "Blocked private/loopback host (SSRF protection)" };
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: "Invalid URL format" };
  }
}
