---
id: PR-455
title: "Implement ADR-007 bounded retries"
kind: review
dataset: reviews
date: "2025-12-09"
provenance: sample
code_refs:
  - {file: payments/retry.ts, line: 5, symbol: MAX_ATTEMPTS}
  - {file: payments/retry.ts, line: 6, symbol: GATEWAY_TIMEOUT_MS}
  - {file: payments/retry.ts, line: 26, symbol: backoffDelay}
  - {file: payments/retry.ts, line: 31, symbol: idempotencyKey}
---
> SAMPLE: fictional pull request thread.

# PR #455: Implement ADR-007 bounded retries

**Author:** Priya, with a Claude Code session (Entire checkpoint cp-5a10) · **Reviewers:** Marcus, Dev · **Status:** merged 2025-12-09
**Changes:** `payments/retry.ts` (+48 −9)

**Description:** Implements ADR-007: `MAX_ATTEMPTS = 3`, `backoffDelay` with full jitter, `idempotencyKey` from the order id, `GATEWAY_TIMEOUT_MS = 3000`. Agent transcript: checkpoint cp-5a10.

**Marcus:** Is this full jitter or ±10%?

**Priya:** Full jitter: a random delay between 0 and the exponential ceiling.

**Dev:** The key comes from the order id only, so every attempt reuses it. LGTM.

**Marcus:** Approved.
