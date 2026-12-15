---
id: INC-231
title: "Ledger reconciliation lag"
kind: incident
dataset: incidents
date: "2026-01-19"
provenance: sample
code_refs: []
---
> SAMPLE: fictional postmortem.

# INC-231: Ledger reconciliation lag

**Severity:** SEV-3 · **Date:** 2026-01-19 · **Duration:** 9 h · **Incident lead:** Marcus (SRE)

## Impact
Nightly ledger reconciliation finished 9 hours late; finance dashboards showed stale balances until mid-morning.

## Root cause
A config change raised the reconciliation batch size from 500 to 5,000 rows. Larger batches held row locks longer, hit the 30s statement timeout and were retried from the start, so the job fell further behind with every retry.

## Action items
1. Restore the batch size to 500 and alert when reconciliation lags by more than 1 hour.
2. Batch size changes need sign-off from the DBA on-call.
