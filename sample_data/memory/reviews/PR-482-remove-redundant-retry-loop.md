---
id: PR-482
title: "Remove redundant retry loop"
kind: review
dataset: reviews
date: "2026-02-12"
provenance: sample
code_refs:
  - {file: payments/retry.ts, line: 42, symbol: retryCharge}
---
> SAMPLE: fictional pull request thread.

# PR #482: Remove redundant retry loop

**Author:** Dev, via a Cursor agent session · **Reviewer:** Marcus (SRE) · **Status:** closed, not merged (2026-02-12)

**Description:** "The attempt loop in `payments/retry.ts` (line 42) looks redundant; one gateway call with a timeout should be enough. Deletes 18 lines."

**Marcus:** Blocking: this is the INC-214 fence — removal was already tried in cp-7f3e and reverted. Read that checkpoint before touching this code again.

**Dev:** Understood. Closing without merging.
