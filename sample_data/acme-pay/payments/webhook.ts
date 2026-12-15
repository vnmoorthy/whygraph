// SAMPLE: fictional demo code for the WhyGraph demo (acme-pay).
import crypto from "node:crypto";

export const SIGNATURE_HEADER = "acme-signature";
const TOLERANCE_SECONDS = 300;

export interface ParsedSignature {
  timestamp: number;
  signatures: string[];
}

export function parseSignatureHeader(header: string): ParsedSignature {
  const parts = header.split(",").map((part) => part.trim().split("="));
  const timestamp = Number(parts.find(([key]) => key === "t")?.[1] ?? Number.NaN);
  const signatures = parts.filter(([key]) => key === "v1").map(([, value]) => value);
  return { timestamp, signatures };
}

export function verifySignature(rawBody: Buffer, header: string, secret: string): boolean {
  const { timestamp, signatures } = parseSignatureHeader(header);
  if (!Number.isFinite(timestamp) || signatures.length === 0) return false;
  if (Math.abs(Date.now() / 1000 - timestamp) > TOLERANCE_SECONDS) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.`)
    .update(rawBody)
    .digest();
  return signatures.some((sig) => {
    const given = Buffer.from(sig, "hex");
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
  });
}

export interface WebhookRequest {
  rawBody: Buffer;
  headers: Record<string, string | undefined>;
}

export function handleGatewayWebhook(req: WebhookRequest, secret: string): { status: number; body: string } {
  const header = req.headers[SIGNATURE_HEADER];
  if (!header || !verifySignature(req.rawBody, header, secret)) {
    return { status: 400, body: "invalid signature" };
  }
  const event = JSON.parse(req.rawBody.toString("utf8")) as { id: string; type: string };
  return { status: 200, body: `accepted ${event.type} ${event.id}` };
}
