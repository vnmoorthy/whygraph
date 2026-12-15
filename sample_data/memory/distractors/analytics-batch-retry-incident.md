---
id: ANL-PM-58
title: "Analytics batch retry incident"
kind: distractor
dataset: distractors
date: "2026-02-02"
provenance: sample
code_refs: []
---
> SAMPLE: fictional postmortem for another service (analytics pipeline).

# ANL-PM-58: Analytics batch retry incident

**Owner:** Jonas (Analytics)

The event uploader retried batches after a 60s collector timeout, but the collector had already stored them. With no batch id, about 9% of events were double-counted and growth dashboards overstated sign-ups for two days.

**Fix:** batch ids plus dedupe in the collector.

Retry changes in the analytics pipeline need sign-off from the Analytics lead.
