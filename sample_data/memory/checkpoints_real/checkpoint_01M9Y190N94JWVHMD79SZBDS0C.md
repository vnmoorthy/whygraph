---
id: 01M9Y190N94JWVHMD79SZBDS0C
title: "Decision: graph recall becomes the default recall arm, by measurement"
kind: checkpoint
dataset: checkpoints_real
provenance: real
date: "2026-12-15"
decision: true
tried: "Ran the three-arm WhyGraph benchmark (off, vector-only CHUNKS k=5, graph completion plus supersession closure) with the same model, prompt and 10 questions."
learned: "Graph scored 9/10 hits with 4/4 multi-hop, vector-only 6/10 with 1/4 and off 2/10 with 0/4, at a median of 4192 ms for graph against 2668 ms for vector."
changed: "DEFAULT_MODE in backend/whygraph/api.py moved from vector to graph, and ADR-WG-001 records the measurements and the trade-off."
intent: "Benchmark the three WhyGraph recall arms and decide the default recall mode from measured numbers"
---

Entire checkpoint 01M9Y190N94JWVHMD79SZBDS0C: the decision that made graph recall WhyGraph's default arm. This is an excerpt of `entire checkpoint explain 01M9Y190N94JWVHMD79SZBDS0C` (default view). Personal data, session identifiers and absolute paths are removed.

- **Created:** 2026-12-15 23:40:51
- **Commit:** `677a8ee feat(api): default recall arm vector -> graph, by measurement (ADR-WG-001)`
- **Decision record:** ADR-WG-001 (`docs/decisions/0001-graph-recall-over-vector.md`)

## Intent

Benchmark the three WhyGraph recall arms and decide the default recall mode from measured numbers. The open decision was `DEFAULT_MODE = "vector"` in `backend/whygraph/api.py`, a placeholder chosen because it is cheapest, with a note to revisit it once the three-arm benchmark had real numbers. That default is the arm every API, MCP and CLI client gets when it does not pick one.

## Summary of the prompts

One task prompt asked the agent to do the following:

1. Confirm that the API is healthy and memory is seeded (not reseeding).
2. Run `POST /api/bench/run` for real and save the response to `bench/results/run-1.json`.
3. Analyze the per-question results, focusing on the multi-hop, stale, dead-end and abstain questions.
4. Switch the default to graph only if graph beats vector on the multi-hop questions, and never fake a result.
5. Fill in ADR-WG-001 with real values.
6. Run the backend tests, then commit only the API default, the decision record and the results.
7. Write this checkpoint excerpt, so that WhyGraph can explain its own development.

## Files touched

- `backend/whygraph/api.py`
- `bench/results/run-1.json`
- `docs/decisions/0001-graph-recall-over-vector.md`

## Reasoning (from the transcript)

- **Health check.** `/api/health` reported `seeded: true` and `reseeding: false` with model `openai/gpt-4.1-mini`, so the benchmark ran at once.
- **Pre-existing ADR.** The ADR template already said "Accepted" for graph before any measurement. The agent treated that as a claim, not as evidence, and planned to write the alternative record instead if vector won.
- **Scorer review.** The agent read the scorer in `backend/whygraph/engine.py` before trusting the numbers. Scoring is deterministic: required IDs must appear, forbidden phrases fail unless hedged as outdated, and abstain means no citations plus an abstention. It noted that every question runs with the repo scope, including the build-history question.
- **Measured results.**
  - Graph: 9/10 hits, 4/4 multi-hop, median 4192 ms.
  - Vector: 6/10 hits, 1/4 multi-hop, median 2668 ms.
  - Off: 2/10 hits, 0/4 multi-hop, median 944 ms.
  - Median synthesis context was about 4.3k tokens for graph and 1.2k for vector.
- **Multi-hop findings.** On three of the four multi-hop questions, vector retrieved the first document but not the linked one. It described the incident in prose without identifying it, or said that sign-off "is required" without naming the approver. Graph followed the link each time. The stale, dead-end and abstain questions passed on both memory arms, so they did not separate the arms.
- **Anomalies checked.**
  - The build-history question quoted figures identical to this run. The agent traced this to an earlier, real decision record of the same choice already in memory. This run reproduced those totals independently.
  - That question missed on every arm because the scorer requires the literal word "checkpoint".
  - Off's single-hop "hit" was the question's own ID echoed back.
  - All three issues are documented in the ADR rather than hidden.
- **Decision.** Graph beats vector on multi-hop, 4/4 against 1/4, and is never worse on any question, so `DEFAULT_MODE` became `"graph"`. The cost is about 1.5 s more median latency and about 3.5x the context tokens. Vector stays as an explicit opt-in.
- **Leak guard.** The ADR and this excerpt are ingested into WhyGraph's memory. The agent kept sample-repository gold facts (document IDs, names, owners) out of both, so they cannot leak benchmark answers into recall. The verbatim per-arm answers live only in `bench/results/run-1.json`, which is never ingested.
- **Verification.** Backend tests: 10 passed.
