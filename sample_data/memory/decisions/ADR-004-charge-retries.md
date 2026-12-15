---
id: ADR-004
title: "Charge retries"
kind: decision
dataset: decisions
date: "2025-03-10"
provenance: sample
code_refs: []
---
> SAMPLE: fictional architecture decision record.

# ADR-004: Charge retries

**Status:** SUPERSEDED by ADR-007 (2025-12-05) · **Date:** 2025-03-10 · **Owner:** Priya (payments lead)

## Context
Transient card-gateway errors were failing about 0.4% of checkouts.

## Decision
The charge path retries failed gateway calls: up to 5 retries with a fixed 100 ms delay. Duplicate protection is left to the gateway.

## Consequences
Simple and quick to ship. Revisit if gateway latency grows.
