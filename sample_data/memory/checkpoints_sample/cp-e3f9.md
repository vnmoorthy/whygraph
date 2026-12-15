---
id: cp-e3f9
title: "Fix Snyk timing finding in webhook.ts"
kind: checkpoint
dataset: checkpoints_sample
date: "2025-09-10"
provenance: sample
code_refs:
  - {file: payments/webhook.ts, line: 19, symbol: verifySignature}
  - {file: payments/webhook.ts, line: 30, symbol: timingSafeEqual}
---
> SAMPLE: fictional data, formatted like `entire checkpoint explain` output.

```text
Checkpoint ID: cp-e3f9
Session:       sess-e71d04 (2025-09-10 11:05 UTC)
Agent:         Claude Code
Commit:        7d21c9a
Intent:        Fix Snyk finding in the webhook handler

Prompts:
  1. "fix Snyk finding in webhook.ts"

Files touched:
  M payments/webhook.ts  @@ -19,9 +19,14 @@ verifySignature
    - if (sig == hmac(JSON.stringify(JSON.parse(body))))
    + HMAC over the raw request body (rawBody: Buffer)
    + crypto.timingSafeEqual with a length check first

Outcome:       shipped (PR #501)

Summary:
  Snyk Code flagged CWE-208 (Observable Timing Discrepancy) in
  verifySignature. The agent cited INC-198: comparing with == on the
  parsed, re-serialized body let replayed events through and leaked
  timing. The handler now signs the raw bytes and compares in constant
  time.
```
