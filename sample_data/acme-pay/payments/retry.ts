// SAMPLE: fictional demo code for the WhyGraph demo (acme-pay).
import { setTimeout as sleep } from "node:timers/promises";
import type { Logger } from "pino";

export const MAX_ATTEMPTS = 3;
export const GATEWAY_TIMEOUT_MS = 3000;
const BASE_DELAY_MS = 200;
const MAX_DELAY_MS = 1600;
const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);

export interface Charge {
  orderId: string;
  amountCents: number;
  currency: "usd" | "eur" | "gbp";
  paymentMethodId: string;
}

export interface RetryOptions {
  gatewayUrl: string;
  apiKey: string;
  logger?: Logger;
}

export type ChargeResult = { chargeId: string; status: "succeeded" | "declined"; attempts: number };

export function backoffDelay(attempt: number): number {
  const ceiling = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** (attempt - 1));
  return Math.floor(Math.random() * ceiling);
}

export function idempotencyKey(charge: Charge): string {
  return `chg_${charge.orderId}`;
}

export async function retryCharge(charge: Charge, opts: RetryOptions): Promise<ChargeResult> {
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${opts.apiKey}`,
    "Idempotency-Key": idempotencyKey(charge),
  };
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(`${opts.gatewayUrl}/v1/charges`, {
        method: "POST",
        headers,
        body: JSON.stringify(charge),
        signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
      });
      if (res.ok) {
        const body = (await res.json()) as { id: string; status: ChargeResult["status"] };
        return { chargeId: body.id, status: body.status, attempts: attempt };
      }
      if (!RETRYABLE_STATUS.has(res.status)) {
        throw new ChargeError(`gateway rejected charge: ${res.status}`, res.status);
      }
      lastError = new ChargeError(`gateway status ${res.status}`, res.status);
    } catch (err) {
      if (err instanceof ChargeError && !RETRYABLE_STATUS.has(err.status)) throw err;
      lastError = err;
    }
    opts.logger?.warn({ orderId: charge.orderId, attempt }, "charge attempt failed");
    if (attempt < MAX_ATTEMPTS) await sleep(backoffDelay(attempt));
  }
  throw lastError;
}

export class ChargeError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ChargeError";
  }
}
