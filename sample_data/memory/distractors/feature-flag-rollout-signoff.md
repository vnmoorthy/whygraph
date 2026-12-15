---
id: FF-POL-05
title: "Feature-flag rollout sign-off"
kind: distractor
dataset: distractors
date: "2025-12-15"
provenance: sample
code_refs: []
---
> SAMPLE: fictional policy for another team (growth experiments).

# FF-POL-05: Feature-flag rollout sign-off

**Owner:** Mia (Growth)

- Flags that change checkout UI copy or layout need sign-off from the Growth PM.
- Ramp 1% → 10% → 50% → 100%, with at least 24 hours per step.
- Roll back automatically if conversion drops more than 2% at any step.
- Flag evaluation times out after 150 ms and falls back to the default; never retry it.
