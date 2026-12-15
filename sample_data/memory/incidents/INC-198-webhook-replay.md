---
id: INC-198
title: "Webhook replay"
kind: incident
dataset: incidents
date: "2025-09-03"
provenance: sample
code_refs: []
---
> SAMPLE: fictional postmortem.

# INC-198: Webhook replay

**Severity:** SEV-2 · **Date:** 2025-09-03 · **Duration:** 3 h 10 min · **Incident lead:** Lena (AppSec)

## Impact
Replayed gateway webhooks marked 23 unpaid orders as paid before fraud review caught them.

## Root cause
The webhook handler compared the signature with `==` against an HMAC of the parsed, re-serialized body instead of the raw bytes, and it had no timestamp check. Captured events could be replayed, and the early-exit string compare leaked timing information.

## Action items
1. Verify the HMAC over the raw request body with a constant-time compare.
2. Reject events outside a 300-second timestamp tolerance.
3. Webhook changes need sign-off from the AppSec on-call.
