---
id: EMQ-DEC-03
title: "Email queue backoff decision"
kind: distractor
dataset: distractors
date: "2025-05-22"
provenance: sample
code_refs: []
---
> SAMPLE: fictional decision record for another service (email-queue).

# EMQ-DEC-03: Email queue backoff

**Status:** Accepted · **Owner:** Ravi (Messaging)

## Decision
Transactional email jobs retry with linear backoff (30s, 2m, 10m, 30m): 4 retries, then dead-letter. SMTP relay calls use a 20s timeout.

## Rejected
Exponential backoff with jitter: queue depth stays low, so it adds complexity for no gain here.

Changes to the email queue need sign-off from the Messaging team lead.
