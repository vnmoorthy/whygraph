# WhyGraph HTTP API

Base URL `http://127.0.0.1:8787`. All routes are under `/api` and all bodies are JSON. Interactive OpenAPI docs are at `/api/docs` and the schema at `/api/openapi.json`. Source: `backend/whygraph/api.py` and `backend/whygraph/engine.py`.

## Conventions

- **Modes.** `mode: "off" | "vector" | "graph"`. `off` sends only the question (and code) to the model. `vector` runs `cognee.recall` with `SearchType.CHUNKS`, k = 5. `graph` runs `SearchType.GRAPH_COMPLETION` with `top_k = 12` and context only, plus the supersession closure. When `mode` is omitted the API uses `DEFAULT_MODE` from `api.py` (currently `vector`). The v1 field `memory: false` means `mode: "off"`.
- **Trusted endpoints** (marked **[trusted]** below) are mutating. They reject non-loopback clients (403), reject an `Origin` header that is not in `WG_ALLOWED_ORIGINS` (403), and, when `WG_ADMIN_TOKEN` is set, require `X-WG-Token` from callers that send no `Origin` (401).
- **LLM endpoints** (marked **[LLM]**) return **503** `No LLM provider configured...` when neither `NOVITA_API_KEY` nor `OPENAI_API_KEY` is set. Everything else keeps working without a key.
- **Errors** are non-2xx with `{ "detail": string }`: 400 bad id, 401 token, 403 not local or bad origin, 404 not found, 409 benchmark already running, 422 validation, 500 internal (type name only), 502 provider error (truncated), 503 no provider.
- **Latency.** Recall plus synthesis takes seconds. Show progress and allow cancel.

## Shared types

```ts
type NodeType = 'incident' | 'decision' | 'review' | 'checkpoint' | 'security' | 'chat' | 'code'
              | 'person' | 'concept' | 'document' | 'correction' | 'build';
interface GNode { id: string; label: string; type: NodeType; dataset?: string | null; weight?: number }
interface GEdge { source: string; target: string; label?: string }
interface Graph { nodes: GNode[]; edges: GEdge[]; highlight?: string[] }   // highlight = provenance path
interface Citation { id: string; kind: NodeType; title: string; snippet: string; path?: string; date?: string;
                     provenance: 'real' | 'sample' }
interface TraceStep { op: 'recall' | 'remember' | 'improve' | 'forget' | 'llm' | 'guard' | 'route';
                      label: string; detail?: string; ms: number;
                      dataset?: string; query?: string; nodes?: string[]; writes?: string[]; model?: string }
interface MemoryEvent { ts: string; op: 'remember' | 'recall' | 'improve' | 'forget'; summary: string; detail?: string }

interface Answer {
  answer: string;                 // markdown with inline refs like [INC-214]
  cited: string[];                // IDs the model cited plus IDs found in the text
  citations: Citation[];          // grounded: only IDs present in the recalled context
  graph: Graph;
  trace: TraceStep[];
  mode: 'off' | 'vector' | 'graph';
  memory: boolean;                // mode !== 'off'
  session_id: string;
  empty: boolean;                 // true: "No memory behind this yet"
  latency_ms: number;
  confidence: 'high' | 'medium' | 'low';
  superseded: { old: string; new: string; since?: string; ref?: string }[];   // graph mode only
  context_chars?: number;
}
```

## Status

### `GET /api/health` (also `GET /healthz`)

```json
{
  "ok": true,
  "llm_configured": true,
  "provider": { "llm": "novita/deepseek/deepseek-v3.2", "embedding": "novita/baai/bge-m3" },
  "model": "novita/deepseek/deepseek-v3.2",
  "memory": { "nodes": 0, "edges": 0, "datasets": [{ "name": "decisions", "docs": 4 }] },
  "checkpoints": 6,
  "seeded": true,
  "seeded_at": "2026-12-15T12:00:00+00:00",
  "data_dir": ".memory",
  "vector_top_k": 5,
  "reseeding": false
}
```

Values above are illustrative. `data_dir` is shown relative to the repository so local usernames are not exposed.

### [trusted] `POST /api/session/new`
Returns `{ "session_id": "<12 hex>" }`. Short-term context is per session. Long-term memory persists.

## Repository browsing

### `GET /api/repo/tree?repo=acme-pay|whygraph`
`{ repo, files: { path, lines, memories }[] }`. `whygraph` lists WhyGraph's own source (`backend/whygraph`, `frontend/src`, `docs`, `README.md`, `bench`).

### `GET /api/repo/file?repo=...&path=...`
`{ repo, path, language, content, annotations: { line, kind, label, ref }[] }`. Paths go through `safe_repo_path`: they must resolve inside the repo root and be on the allowlisted file list (no dotfiles, no `node_modules`, known suffixes only, 200 KB max). Anything else is a 404.

## Answers

### [LLM] `POST /api/why`
```json
{ "repo": "acme-pay", "file": "payments/retry.ts", "line": 42, "line_end": null,
  "question": null, "session_id": "", "mode": "graph" }
```
Resolves the enclosing symbol, builds the default question (why the code exists, what explains it, what was tried, who must sign off) unless `question` is given, and returns an `Answer` plus `question` and `location: { repo, file, line, line_end, symbol }`. At most 13 lines of code are sent as context.

### [LLM] `POST /api/ask`
```json
{ "question": "Why does retryCharge pass an idempotency key?", "mode": "graph", "scope": "repo", "session_id": "" }
```
`scope: "build"` restricts recall to WhyGraph's own development memory (`checkpoints_real`, `build`, `corrections`). Returns an `Answer` plus `question`.

### [LLM] `POST /api/check` (Dead-End Radar and Fence Guard)
```json
{ "input": "Add rate limiting with Redis distributed locks", "kind": "plan", "session_id": "" }
```
`kind: "diff"` takes a unified diff. Recall always uses graph mode over every dataset except `distractors`. Response:

```ts
{ verdict: 'STOP' | 'CAUTION' | 'CLEAR'; summary: string;
  evidence: { quote: string; source: string; kind: NodeType; relation: 'same_attempt_failed' | 'constraint' | 'related';
              checkpoint_id: string | null; trust: 'high' | 'medium'; provenance: string; title: string }[];
  graph: Graph; trace: TraceStep[]; latency_ms: number }
```

Verdict rules (`engine.check`): evidence must reference an ID present in the recalled text. **STOP** when a checkpoint shows the same attempt failed (outcome reverted, abandoned or failed), or when a diff removes lines that a decision or incident constrains. **CAUTION** when an incident, decision, review, security finding or correction constrains the change. Otherwise **CLEAR**.

`POST /api/plan-check` and `POST /api/guard` are v1 aliases (`kind` fixed to `plan` and `diff`).

## Learning

### [trusted] [LLM] `POST /api/correct`
```json
{ "session_id": "", "question": "...", "answer": "...", "correction": "The gateway timeout is 2.5 s since 2026-02-01." }
```
The model parses the correction into `{subject, old, new, since, supersedes}`. It is stored as fact `F-n` in `.memory/meta/corrections.json`, remembered into the `corrections` dataset (`cognee.remember`), then `cognee.improve(dataset="corrections")` runs (best effort, 90 s timeout). Response: `{ ok, fact, event, trace }`.

### [trusted] [LLM] `POST /api/feedback`
`{ session_id, question, answer, rating: 'up' | 'down', correction? }`. Without `correction` it logs the rating and returns `{ ok, event }`. With `correction` it runs the correction path and also returns `fact`.

### [trusted] [LLM] `POST /api/forget`
`{ "ref": "cp-c4d1" }` (pattern `^[A-Za-z0-9:._/-]+$`, max 64). 404 if the ref is not in memory. Calls `cognee.forget` for the item, tombstones the ref, then probes:

```ts
{ ok: true; removed: string; dataset: string;
  probes: { mode: 'graph' | 'vector' | 'ask'; query: string; hits: number; ms?: number; sample?: string }[];
  verified_gone: boolean;            // every probe has 0 hits
  tokens: string[];                  // probe tokens: the ref, emails and person names from the document
  event: MemoryEvent; note: string }
```

## Trust gate

### [trusted] [LLM] `POST /api/ingest`
`{ title, text, source: 'checkpoint' | 'note' | 'incident' | 'decision' }`. The text is redacted, then screened for agent-directed instructions.
- Quarantined: `{ ok, quarantined: true, item: { id, title, text, reason, source, ts }, redactions }`
- Remembered: `{ ok, quarantined: false, ref: "NOTE-xxxxxx", dataset, redactions }` (dataset `checkpoints_real` for `source: checkpoint`, otherwise `notes`)

### `GET /api/quarantine`
`{ items: { id, title, reason, text, source, ts }[] }`

### [trusted] [LLM] `POST /api/quarantine/{id}/promote` and `POST /api/quarantine/{id}/reject`
Promote remembers the item into `notes` and returns `{ ok, action: "promoted", ref }`. Reject returns `{ ok, action: "rejected" }`.

## Memory views

| Route | Response |
|---|---|
| `GET /api/memory/graph` | `Graph` of the whole memory. Chunks fold into their documents. Capped at about 400 nodes by degree. |
| `GET /api/memory/sources` | `{ datasets: { name, docs: { ref, title, kind, dataset, date, provenance, path, forgotten }[] }[] }` |
| `GET /api/memory/events?limit=120` | `MemoryEvent[]`, newest first (limit 1 to 500) |
| [trusted] [LLM] `POST /api/memory/reseed` | `{ ok, started }`. Re-ingests sample data in the background. `started: false` if a reseed is already running. |
| `GET /api/checkpoints` | `{ checkpoints: { id, title, intent, date, files, decision, source, provenance, outcome, tried, learned, changed, summary }[] }`. Real checkpoints first, then decision checkpoints. |
| `GET /api/doc/{ref}` | one memory document: public fields plus `body` and `outcome` |

## Benchmark

### [trusted] [LLM] `POST /api/bench/run`
Runs every question in `bench/questions.yaml` through the three arms (at most 3 calls in flight). 409 if a run is already in progress.

```ts
{ ran_at: string; n: number; arms: ['off', 'vector', 'graph']; model: string; vector_top_k: number;
  results: { id: string; type: string; question: string; expected: string[];
             arms: Record<'off' | 'vector' | 'graph',
                          { hit: boolean; answer: string; cited: string[]; ms: number; context_tokens?: number }> }[];
  summary: Record<'off' | 'vector' | 'graph',
                  { hits: number; multihop_hits: number; multihop_total: number; median_ms: number }> }
```

`context_tokens` is an estimate (characters / 4). Scoring rules are in the README's benchmark section and `engine._score`.

### `GET /api/bench/last`
The last result (stored in `.memory/meta/bench_last.json`), or 404 if the benchmark has never run.
