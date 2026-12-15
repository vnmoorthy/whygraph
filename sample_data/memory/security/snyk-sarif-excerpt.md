---
id: SNYK-SARIF
title: "Snyk scan excerpt (SARIF) for acme-pay"
kind: security
dataset: security
date: "2025-09-09"
provenance: sample
code_refs:
  - {file: payments/webhook.ts, line: 19, symbol: verifySignature}
  - {file: payments/webhook.ts, line: 30, symbol: timingSafeEqual}
---
> SAMPLE: fictional scan data, excerpted from a SARIF 2.1.0 report and rendered as markdown.

# Snyk scan excerpt: acme-pay

**Tools:** Snyk Code (SAST) + Snyk Open Source (SCA) · **Scanned:** 2025-09-09

| ruleId | level | CWE | location | status |
|---|---|---|---|---|
| javascript/TimingAttack | error (high) | CWE-208 Observable Timing Discrepancy | `payments/webhook.ts`, `verifySignature` | fixed in cp-e3f9 (PR-501), rescan clean 2025-09-12 |
| SNYK-JS-MOCKGATEWAYKIT-7310452 | note (low) | CWE-1333 Inefficient Regular Expression | `mock-gateway-kit@2.3.1` (devDependency) | open; no fixed version yet |

**Result 1 message:** "A secret signature is compared with a non-constant-time comparison. An attacker can learn it from response timing."

**Result 2 message:** "ReDoS in the request matcher of mock-gateway-kit, a fictional dev-only test dependency. Not shipped to production."
