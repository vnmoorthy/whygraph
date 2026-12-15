---
id: cp-2b8d
title: "Add rate limiting with Redis locks (abandoned)"
kind: checkpoint
dataset: checkpoints_sample
date: "2025-10-14"
provenance: sample
code_refs:
  - {file: ratelimit/limiter.ts, line: 9, symbol: TokenBucket}
---
> SAMPLE: fictional data, formatted like `entire checkpoint explain` output.

```text
Checkpoint ID: cp-2b8d
Session:       sess-3d9e77 (2025-10-14 09:40 UTC)
Agent:         Claude Code
Commit:        none (branch discarded)
Intent:        Rate-limit checkout per customer

Prompts:
  1. "add rate limiting with Redis locks"

Files touched:
  A ratelimit/limiter.ts  @@ -0,0 +1,64 @@ acquireLock / releaseLock
    + SET NX PX lock per customer and per cart around checkout
    + Lua script for lock release

Outcome:       abandoned; replaced by the in-process token bucket (ADR-010)

Summary:
  test_concurrent_checkout deadlocked: two checkout workers each held one
  lock (customer, cart) and waited on the other until both lock TTLs
  expired mid-charge. Lock ordering made the test flaky instead of green.
  The agent abandoned distributed locks; the team moved to an in-process
  TokenBucket per customer (ADR-010).
```
