---
id: SRCH-NOTE-31
title: "Search indexer timeout tuning"
kind: distractor
dataset: distractors
date: "2025-07-30"
provenance: sample
code_refs: []
---
> SAMPLE: fictional document about another service (search-indexer).

# SRCH-NOTE-31: Search indexer timeout tuning

**Owner:** Aiko (Search infra)

During the catalog re-index, bulk requests timed out at 10s. We raised the bulk timeout to 30s and cut batches to 2,000 documents; failed batches retry 3 times with a 15s pause. Indexing p95 dropped from 41 to 18 minutes.

Timeout changes to the indexer need sign-off from the Search on-call.
