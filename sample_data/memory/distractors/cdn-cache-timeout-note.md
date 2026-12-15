---
id: CDN-NOTE-19
title: "CDN cache timeout note"
kind: distractor
dataset: distractors
date: "2025-10-02"
provenance: sample
code_refs: []
---
> SAMPLE: fictional document about another system (CDN / edge config).

# CDN-NOTE-19: CDN cache timeout note

**Owner:** Elif (Edge infra)

Static assets: cache TTL of 7 days with stale-while-revalidate. Product pages: TTL of 60s. The origin fetch timeout is 12s, and the CDN retries the origin once on 502 or 504.

Edge config changes need sign-off from the Infra on-call.
