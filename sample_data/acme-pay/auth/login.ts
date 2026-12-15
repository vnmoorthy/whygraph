// SAMPLE: fictional demo code for the WhyGraph demo (acme-pay).
import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "acme_session";
const SESSION_TTL_SECONDS = 60 * 60 * 8;

export interface Session {
  userId: string;
  issuedAt: number;
}

export class UnauthorizedError extends Error {
  readonly status = 401;
}

function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function requireSession(req: { headers: Record<string, string | undefined> }): Session {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not set");
  const raw = readCookie(req.headers["cookie"], SESSION_COOKIE);
  if (!raw) throw new UnauthorizedError("missing session");
  const [payload, mac = ""] = raw.split(".");
  const expected = Buffer.from(sign(payload, secret));
  const given = Buffer.from(mac);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw new UnauthorizedError("bad session signature");
  }
  const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Session;
  if (Date.now() / 1000 - session.issuedAt > SESSION_TTL_SECONDS) {
    throw new UnauthorizedError("session expired");
  }
  return session;
}
