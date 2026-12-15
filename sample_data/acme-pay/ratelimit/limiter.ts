// SAMPLE: fictional demo code for the WhyGraph demo (acme-pay).

export interface BucketOptions {
  capacity: number;
  refillPerSecond: number;
  now?: () => number;
}

export class TokenBucket {
  private tokens: number;
  private lastRefill: number;
  private readonly now: () => number;

  constructor(private readonly opts: BucketOptions) {
    this.now = opts.now ?? Date.now;
    this.tokens = opts.capacity;
    this.lastRefill = this.now();
  }

  tryRemove(count = 1): boolean {
    this.refill();
    if (this.tokens < count) return false;
    this.tokens -= count;
    return true;
  }

  private refill(): void {
    const now = this.now();
    const elapsedSeconds = (now - this.lastRefill) / 1000;
    this.tokens = Math.min(this.opts.capacity, this.tokens + elapsedSeconds * this.opts.refillPerSecond);
    this.lastRefill = now;
  }
}

const CHECKOUT_CAPACITY = 5;
const CHECKOUT_REFILL_PER_SECOND = 0.5;
const buckets = new Map<string, TokenBucket>();

export function allowCheckout(customerId: string): boolean {
  let bucket = buckets.get(customerId);
  if (!bucket) {
    bucket = new TokenBucket({ capacity: CHECKOUT_CAPACITY, refillPerSecond: CHECKOUT_REFILL_PER_SECOND });
    buckets.set(customerId, bucket);
  }
  return bucket.tryRemove();
}
