---
id: cp-7f3e
title: "Simplify retry.ts by removing the retry loop (reverted)"
kind: checkpoint
dataset: checkpoints_sample
date: "2026-02-11"
provenance: sample
code_refs:
  - {file: payments/retry.ts, line: 42, symbol: retryCharge}
---
> SAMPLE: fictional data, formatted like `entire checkpoint explain` output.

```text
Checkpoint ID: cp-7f3e
Session:       sess-b20f9a (2026-02-11 16:02 UTC)
Agent:         Claude Code
Commit:        4c7a0e1 (reverted by 6f2d8b3)
Intent:        Simplify the charge retry code

Prompts:
  1. "simplify retry.ts, the loop looks redundant"

Files touched:
  M payments/retry.ts  @@ -35,31 +35,12 @@ retryCharge
    - for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) { ... }
    - backoffDelay() sleep and the Idempotency-Key header
    + single gateway call; errors bubble up to the checkout handler

Outcome:       reverted (dead end)

Summary:
  The agent judged the attempt loop redundant and let the checkout
  handler's generic error retry take over. test_gateway_brownout_replay
  then failed: the gateway accepted a charge but answered after the
  timeout, the handler resubmitted at once without an idempotency key, and
  the order was charged twice (duplicate charge). The agent reverted its
  commit and noted: "this loop looks like the guard added after
  the Black Friday incident; do not remove it without sign-off."
```
