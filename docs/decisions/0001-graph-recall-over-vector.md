---
id: ADR-WG-001
title: "Graph recall over vector-only recall as the default arm"
kind: build
dataset: build
provenance: real
date: "2026-12-15"
decision: true
tried: "We ran the three-arm benchmark (off, vector-only CHUNKS k=5, graph completion plus supersession closure) on the same 10 questions, model and synthesis prompt."
learned: "Graph recall scored 9/10 with 4/4 multi-hop, vector-only 6/10 with 1/4 multi-hop and off 2/10 with 0/4, at a median of 4192 ms for graph against 2668 ms for vector."
changed: "The default recall arm for API, MCP and CLI clients moved from vector to graph, and vector stays as an explicit opt-in and measured baseline."
---

<!-- Maintainers: this file is ingested into WhyGraph's own memory (dataset "build").
It deliberately contains no sample-repository facts (document IDs, names, owners), so it
cannot leak benchmark answers into recall. Per-question answers live in
bench/results/run-1.json, which is never ingested. -->

# ADR-WG-001: Graph recall over vector-only recall as the default arm

- **Status:** Accepted
- **Date:** 2026-12-15
- **Decided:** after measuring, not before. The benchmark below was run first and the decision follows its numbers.
- **Decision checkpoint:** the Entire checkpoint linked to the commit that introduced this record (its `Entire-Checkpoint:` trailer). The checkpoint excerpt in `sample_data/memory/checkpoints_real/` names it.

## Context

WhyGraph answers the question *why does this line of code exist?* That answer is usually several links away from the code. A function is connected by an agent checkpoint to a decision record, the decision record cites an incident, and the incident sets an approval rule. The decision record and the incident describe the code in business terms and rarely name the file, so the document that holds the answer shares few words with the question. Look-alike documents about other services share the operational vocabulary.

`backend/whygraph/api.py` had `DEFAULT_MODE = "vector"`. That was a placeholder chosen because it is cheapest, with a note to revisit once the benchmark had real numbers. The default matters because it is the arm that every API, MCP and CLI client gets when it does not pick one, and agents usually do not pick one.

## Options

1. **Off:** no memory. A floor that shows whether memory is load-bearing.
2. **Vector-only:** Cognee `SearchType.CHUNKS`, k = 5 (k fixed before the first run and not tuned).
3. **Graph:** Cognee `SearchType.GRAPH_COMPLETION` (context only), plus a supersession closure that injects reviewer corrections with `SUPERSEDES` links as newer, authoritative facts.

All three arms use the same LLM (`openai/gpt-4.1-mini`, as reported by `/api/health`), the same synthesis prompt and the same questions, so the comparison isolates retrieval. Scoring is deterministic from gold answers kept outside memory (`bench/questions.yaml`): required IDs or phrases must appear, a forbidden phrase fails a question unless its sentence marks it as outdated, and the abstain question passes only with no citations and an explicit abstention. There is no LLM judge.

## Measurements

Run on 2026-12-15 (`ran_at` 2026-12-15T23:34:40Z) against the seeded memory (263 nodes, 480 edges). n = 10 questions on a fictional sample corpus, 4 of them multi-hop (type contains "hop"). Raw output: `bench/results/run-1.json`. The median is the engine's upper median over the 10 questions.

| Arm | Hits / n | Multi-hop hits | Median latency | Median context |
|---|:---:|:---:|:---:|:---:|
| Off | 2 / 10 | 0 / 4 | 944 ms | 0 tokens |
| Vector-only (CHUNKS, k = 5) | 6 / 10 | 1 / 4 | 2668 ms | ~1234 tokens |
| Graph (GRAPH_COMPLETION + supersession) | 9 / 10 | 4 / 4 | 4192 ms | ~4322 tokens |

What the per-question results show:

- **Multi-hop.** Vector missed three of the four. In each case it found the first document (the decision record or the reverted checkpoint) but not the linked one. On the 2-hop *why* question and the *was this tried before* question it described the incident in prose without identifying the incident record. On the approval question it said sign-off "is required" without naming who signs off. Graph named the incident and the approving on-call role in all three. Both arms answered the fourth multi-hop question (incident plus fixing checkpoint) correctly.
- **Stale.** Both arms passed. Both gave the current retry count and marked the older, superseded count as replaced. With this corpus, vector chunks happened to contain the superseding record, so this question does not separate the arms.
- **Dead-end.** Both arms passed. Both surfaced the abandoned distributed-lock attempt and the decision that replaced it.
- **Abstain.** All three arms abstained correctly, with no citations. Graph did not invent an answer from loosely related nodes.
- **Real (WhyGraph's own build history).** All arms missed. The bench queries every question with the sample-repo scope, and the scorer requires the literal word "checkpoint". Both memory arms answered from an earlier decision record of this same choice that was already in memory, and cited it, but did not use the word. This question is not evidence for either arm.
- **Scorer artifact.** Off's 2 hits are the abstain question and a single-hop question whose required ID appears in the question itself, which Off echoed while saying it had no memory. Off's real score is closer to 1 / 10.

An earlier run of the same benchmark on this corpus and model, already recorded in memory, measured the same totals (9/4 for graph, 6/1 for vector). This run reproduced them independently.

## Decision

Graph beats vector on the multi-hop questions, 4 / 4 against 1 / 4, which are the questions WhyGraph exists to answer. Overall it scores 9 / 10 against 6 / 10, and it is never worse than vector on any question. `DEFAULT_MODE` becomes `"graph"`. Vector-only stays available as an explicit `mode: "vector"` for clients that put latency or cost first, and Off stays as the control arm.

## Consequences

**Positive**

- Default answers follow links across document types (code, checkpoint, decision, incident, rule) and name the incident and approver behind a guard, which is what the Fence Guard and Dead-End Radar need.
- The provenance path and the supersession closure become the default behaviour, not an opt-in.

**Negative**

- Median latency rises by about 1.5 s (4192 ms against 2668 ms), and synthesis context grows about 3.5x (~4.3k against ~1.2k tokens), which adds per-call LLM cost.
- Graph quality depends on the extraction model and the Cognee version, so we re-run `POST /api/bench/run` after changing either and revisit this record if multi-hop drops.
- n = 10, with 4 multi-hop questions, on a corpus we wrote. This is evidence for the design, not proof of real-world accuracy. The scorer issues above (q9 scope and wording, the Off echo) should be fixed before larger runs.
