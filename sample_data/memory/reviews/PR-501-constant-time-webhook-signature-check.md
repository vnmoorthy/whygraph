---
id: PR-501
title: "Constant-time webhook signature check"
kind: review
dataset: reviews
date: "2025-09-11"
provenance: sample
code_refs:
  - {file: payments/webhook.ts, line: 19, symbol: verifySignature}
  - {file: payments/webhook.ts, line: 30, symbol: timingSafeEqual}
---
> SAMPLE: fictional pull request thread.

# PR #501: Constant-time webhook signature check

**Author:** Lena (AppSec), with a Claude Code session (checkpoint cp-e3f9) · **Reviewer:** Dev · **Status:** merged 2025-09-11
**Changes:** `payments/webhook.ts` (+14 −9)

**Description:** Fixes the Snyk CWE-208 finding and closes the INC-198 replay path: HMAC over the raw body, `crypto.timingSafeEqual` with a length check, and a 300s timestamp tolerance. Agent transcript: checkpoint cp-e3f9.

**Dev:** Why not verify after parsing? It's simpler.

**Lena:** The signature covers the exact bytes the gateway sent. Re-serializing the parsed body is what INC-198 exploited.

**Dev:** Approved. AppSec on-call sign-off recorded, per INC-198.
