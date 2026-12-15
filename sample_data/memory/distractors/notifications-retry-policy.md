---
id: NTF-RFC-12
title: "Notifications service retry policy"
kind: distractor
dataset: distractors
date: "2025-06-18"
provenance: sample
code_refs: []
---
> SAMPLE: fictional document about another service (notifications-service).

# NTF-RFC-12: Notifications service retry policy

**Owner:** Tomás (Platform)

Push and email sends retry up to 8 times with exponential backoff capped at 10 minutes, then move to a dead-letter queue for 24 hours. Provider calls use a 10s timeout. Duplicate notifications are tolerated, so no idempotency key is required.

Changes to notification retry or timeout settings need sign-off from the Platform on-call.
