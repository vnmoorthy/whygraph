---
id: ADR-010
title: "Rate limiting without distributed locks"
kind: decision
dataset: decisions
date: "2025-10-20"
provenance: sample
code_refs:
  - {file: ratelimit/limiter.ts, line: 9, symbol: TokenBucket}
  - {file: ratelimit/limiter.ts, line: 39, symbol: allowCheckout}
---
> SAMPLE: fictional architecture decision record.

# ADR-010: Rate limiting without distributed locks

**Status:** Accepted · **Date:** 2025-10-20 · **Owner:** Marcus (SRE)

## Context
Checkout needs a per-customer rate limit. The Redis-lock prototype (checkpoint cp-2b8d) deadlocked under `test_concurrent_checkout`.

## Decision
Use an in-process token bucket per customer (capacity 5, refill 0.5 tokens per second). Limits are per instance; with four instances the effective ceiling is acceptable.

## Rejected alternatives
- Redis locks (SET NX PX): deadlocks, and locks expiring mid-charge.
- A global limiter service: another network hop on the checkout path.
