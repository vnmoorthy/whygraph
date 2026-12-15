---
id: ADR-WG-001
title: "Graph recall over vector-only recall for why-questions"
kind: build
dataset: build
provenance: real
status: Accepted
date: "2026-12-15"
checkpoint: "{{CHECKPOINT_ID}}"
---

<!-- Maintainers: this file is ingested into WhyGraph's own memory (dataset "build").
Keep it free of sample-repository facts (document IDs, names, owners), or it will leak
benchmark answers into recall. Fill every {{...}} placeholder before running `make seed`. -->

# ADR-WG-001: Graph recall over vector-only recall for why-questions

- **Status:** Accepted
- **Date:** 2026-12-15
- **Decision checkpoint:** Entire checkpoint `{{CHECKPOINT_ID}}`. Inspect it with `entire checkpoint explain {{CHECKPOINT_ID}}`.
- **Decided:** after measuring, not before. The benchmark below was built and run first, and the decision follows its result.

## Context

WhyGraph answers the question *why does this line of code exist?* In the projects WhyGraph is built for, that answer is several links away from the code. A line sits inside a function. An agent checkpoint connects the function to a decision record. The decision record cites an incident. The incident sets an approval rule for future changes. The decision record and the incident describe the code in business terms and never name the file or the function, so the one document that holds the answer shares almost no words with the question.

The rest of a realistic corpus makes this harder. Many documents about other services use the same operational vocabulary, so they look similar to the question without answering it. A retriever that ranks by similarity alone tends to return those look-alikes, or the right document without the link that makes it relevant.

We had to pick the retrieval path for multi-hop why-questions, for the Dead-End Radar (plans) and for the Fence Guard (diffs).

## Decision

Use **Cognee graph completion** (`SearchType.GRAPH_COMPLETION`, `top_k = 12`, context only) plus a **supersession closure** for multi-hop recall: the Graph mode of `/api/why` and `/api/ask`, and every Dead-End Radar and Fence Guard check. The supersession closure injects reviewer corrections, each with a `SUPERSEDES` link to the source it replaces, as authoritative facts that are newer than that source.

Keep **vector-only recall** (`SearchType.CHUNKS`, k = 5) available as a comparison arm in the UI and the benchmark, and keep an **Off** arm to show that memory is load-bearing.

## How we decided: measure first

Before choosing, we built a three-arm benchmark. Every arm uses the same model, the same synthesis prompt and the same questions. Only the memory context differs, so the comparison isolates retrieval. The vector arm's k was fixed at 5 before the first run and was not tuned afterwards. Scoring is deterministic from gold answers kept outside memory: required IDs or phrases must appear, forbidden phrases fail a question unless the sentence marks them as outdated, and one question must be answered with an abstention. There is no LLM judge.

| Arm | Memory context | Hits | Multi-hop hits |
|---|---|:---:|:---:|
| Off | none | {{OFF_HITS}} / {{N}} | – |
| Vector-only | `CHUNKS`, k = 5 | {{VECTOR_HITS}} / {{N}} | {{MH_VECTOR}} / {{MH_TOTAL}} |
| Graph | `GRAPH_COMPLETION`, `top_k = 12`, plus supersession closure | {{GRAPH_HITS}} / {{N}} | {{MH_GRAPH}} / {{MH_TOTAL}} |

Run on {{BENCH_DATE}} with {{MODEL}}. n = {{N}} questions on a fictional sample corpus.

The decision checkpoint `{{CHECKPOINT_ID}}` records the same reasoning in three parts:

- **Tried:** vector-only recall over the full corpus, distractors included, on the multi-hop questions.
- **Learned:** similarity ranking surfaces documents that share vocabulary with the question rather than the document linked to the code, so multi-hop questions fail or pick the wrong owner.
- **Changed:** multi-hop recall moved to graph completion with a supersession closure, and the vector arm stayed as a measured baseline.

## Consequences

**Positive**

- Answers can follow links across document types: code, checkpoint, decision, incident, rule.
- The UI can show the provenance path behind an answer, because recall returns graph elements, not just text.
- A correction can supersede an older source without deleting it, so answers can say "was X until a date, now Y".
- The Fence Guard can connect a diff that deletes code to the incident and decision that protect it.

**Negative**

- Graph completion is slower than a chunk lookup, and building the graph costs LLM calls at ingest time.
- Graph quality depends on the extraction model. A different provider or Cognee version can change results, so we re-measure after changing either.
- n = {{N}} is small and we wrote the corpus, so this is evidence for the design, not proof of real-world accuracy.

## Alternatives considered

1. **Vector-only recall with a larger k.** Not adopted. A larger k adds more look-alike documents and still does not supply the missing link between code and decision. We fixed k before measuring so that we would not tune the baseline to the test.
2. **Put every document in the prompt.** Not adopted for the product setting. Agents call WhyGraph before every edit, so per-call cost and latency matter, and a prompt dump offers no provenance path, no supersession and no verifiable forget. We have not measured this arm yet, and it is on the roadmap.
3. **A hand-maintained index from code to documents.** Not adopted. Those links are exactly what teams fail to maintain, and agent checkpoints already record them as a side effect of the work.

## Provenance

This record is real WhyGraph build history (`provenance: real`). It is ingested into the `build` dataset so that WhyGraph can explain its own design: ask *Why does WhyGraph use graph recall instead of vector-only search?* with `scope: build`, and the answer should cite this record and checkpoint `{{CHECKPOINT_ID}}`.
