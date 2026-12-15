---
id: ADR-007
title: "Bounded retries with jitter and idempotency"
kind: decision
dataset: decisions
date: "2025-12-05"
provenance: sample
code_refs: []
---
> SAMPLE: fictional architecture decision record.

# ADR-007: Bounded retries with jitter and idempotency

**Status:** Accepted · **Date:** 2025-12-05 · **Deciders:** Priya (payments lead), Marcus (SRE), Dev (staff eng) · **Supersedes:** ADR-004

## Context
INC-214: on Black Friday the charge path resubmitted slow gateway calls immediately and without limit, and 1,312 customers were charged twice.

## Decision
Every gateway call in the charge path uses:
- at most 3 attempts (1 call + 2 retries);
- exponential backoff with full jitter (base 200 ms, cap 1.6 s);
- a mandatory idempotency key derived from the order id, identical on every attempt;
- a 3s gateway timeout per attempt.

## Rejected alternatives
- No retries: transient gateway errors would become lost revenue.
- Async charge queue: too slow for an interactive checkout.

## Consequences
Retry and timeout values are now incident-backed; changing them follows the sign-off rule in INC-214.
