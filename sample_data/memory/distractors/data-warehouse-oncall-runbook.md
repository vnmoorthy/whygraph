---
id: DWH-RB-04
title: "Data warehouse on-call runbook"
kind: distractor
dataset: distractors
date: "2025-11-03"
provenance: sample
code_refs: []
---
> SAMPLE: fictional document about another service (data warehouse).

# DWH-RB-04: Data warehouse on-call runbook

**Owner:** Noor (Data platform)

- Failed loads: retry the task once from the orchestrator UI; if it fails again, check upstream freshness.
- Query timeouts: dashboards time out at 120s; kill ad-hoc queries running over 15 minutes.
- Backfills longer than 30 days need sign-off from the Data on-call before they start.
- Escalate warehouse outages to the Data on-call, then the Data engineering manager.
