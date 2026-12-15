---
id: INC-214
title: "Black Friday double charges"
kind: incident
dataset: incidents
date: "2025-11-28"
provenance: sample
code_refs: []
---
> SAMPLE: fictional postmortem.

# INC-214: Black Friday double charges

**Severity:** SEV-1 · **Date:** 2025-11-28 · **Duration:** 47 min · **Incident lead:** Marcus (SRE)

## Impact
1,312 customers were charged twice for a single order. Refunds and support load followed for two weeks.

## Root cause
Under Black Friday load the card gateway's p99 latency reached 4.1s. The charge path treated slow responses as failures and resubmitted them immediately and unboundedly, without an idempotency key, so the gateway accepted many charges twice.

## Timeline (UTC)
- 14:02 gateway p99 crosses 4s
- 14:09 duplicate-charge alerts fire
- 14:21 resubmission disabled with a kill switch
- 14:49 recovered; refunds started

## Action items
1. Bound retries and add backoff with jitter plus a mandatory idempotency key (ADR-007).
2. Set an explicit gateway timeout below the checkout latency budget.
3. Any change to payment-path retry or timeout values needs sign-off from the Ledger on-call.
