<p align="center">
  <img src="assets/banner.svg" alt="WhyGraph: git blame tells you who. WhyGraph tells you why." width="100%">
</p>

https://github.com/user-attachments/assets/9041101c-89ae-436a-bfc7-4c7d93a6fe1c

<p align="center">
  <b>▶ 3-minute product demo, with voiceover</b> (press play above; unmute if your browser starts muted) ·
  full quality: <a href="https://vnmoorthy.github.io/whygraph/">vnmoorthy.github.io/whygraph</a> ·
  <a href="demo/whygraph-demo.mp4">1080p MP4</a> ·
  <a href="https://vnmoorthy.github.io/whygraph/deck.html">10-slide deck</a> ·
  <a href="deck/WhyGraph-deck.pdf">deck PDF</a>
</p>

<h1 align="center">WhyGraph</h1>

<p align="center">
  <b>git blame tells you who. WhyGraph tells you why.</b><br>
  Graph memory for AI-written code, built on <a href="https://github.com/topoteretes/cognee">Cognee</a> and <a href="https://entire.io">Entire</a>.
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-22c55e"></a>
  <img alt="Python 3.12" src="https://img.shields.io/badge/python-3.12-3776AB?logo=python&logoColor=white">
  <img alt="Cognee 1.6.13" src="https://img.shields.io/badge/memory-Cognee%201.6.13-7c3aed">
  <img alt="Built with Entire" src="https://img.shields.io/badge/built%20with-Entire-f59e0b">
  <img alt="Scanned with Snyk" src="https://img.shields.io/badge/scanned%20with-Snyk-4c4a73?logo=snyk&logoColor=white">
  <img alt="LLM: Novita AI or OpenAI" src="https://img.shields.io/badge/LLM-Novita%20AI%20%7C%20OpenAI-0ea5e9">
  <img alt="Code map: Entire Graph" src="https://img.shields.io/badge/code%20map-Entire%20Graph-f59e0b">
  <img alt="MCP server" src="https://img.shields.io/badge/MCP-read--only%20server-111827">
</p>

<p align="center">
  <a href="#quickstart">Quickstart</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#the-benchmark-three-recall-arms">Benchmark</a> ·
  <a href="#mcp-let-your-coding-agent-ask-first">MCP</a> ·
  <a href="#built-with-entire">Built with Entire</a> ·
  <a href="#security">Security</a> ·
  <a href="docs/demo-script.md">Demo script</a>
</p>

---

WhyGraph is a memory layer for code that agents wrote. It turns **Entire checkpoints** (the prompts and reasoning behind each commit), **incident postmortems**, **architecture decision records**, **code-review threads** and **Snyk findings** into one **Cognee knowledge graph**. Click any line of code and you get the cited reason it exists, with the memory path drawn as a graph. Coding agents (Claude Code, Cursor, Codex) call WhyGraph over **MCP** before they edit, so they don't tear down a fence that exists because of an incident, and they don't repeat an approach that was already tried and reverted. Failed attempts never reach git. Only the transcripts remember them, and WhyGraph makes those transcripts answerable.

> **▶ Demo video (3:05):** <https://vnmoorthy.github.io/whygraph/> · **Deck:** <https://vnmoorthy.github.io/whygraph/deck.html> · **3-minute storyboard:** [`docs/storyboard.md`](docs/storyboard.md) · **Demo script:** [`docs/demo-script.md`](docs/demo-script.md)

<details>
<summary><b>Table of contents</b></summary>

- [The problem](#the-problem)
- [How it works](#how-it-works)
- [Features](#features)
- [The multi-hop chain](#the-multi-hop-chain)
- [The benchmark: three recall arms](#the-benchmark-three-recall-arms)
- [Quickstart](#quickstart)
- [Demo script](#demo-script)
- [MCP: let your coding agent ask first](#mcp-let-your-coding-agent-ask-first)
- [API reference](#api-reference)
- [Where state lives](#where-state-lives)
- [Built with Entire](#built-with-entire)
- [Security](#security)
- [Hackathon criteria](#hackathon-criteria)
- [Roadmap](#roadmap)
- [FAQ](#faq)
- [Contributing](#contributing) · [License](#license)

</details>


## Sponsor tools at a glance

| Sponsor | What WhyGraph uses it for | Where to see it |
|---|---|---|
| **Cognee** | The memory itself: `remember` (ingest 6 sources), `recall` (GRAPH_COMPLETION + CHUNKS), `improve` (corrections), `forget` (verified by 3 probes). Session-independent, persists across restarts. | Memory Trace on every answer, Memory tab graph, `backend/whygraph/memory.py` |
| **Entire** | Built with Entire (`entire enable` before the first agent change). Decision checkpoint **`01M9Y190N94JWVHMD79SZBDS0C`**: a tracked agent measured the benchmark and switched the default recall arm; that checkpoint is ingested into WhyGraph's own memory so the app explains its own development. Entire checkpoints are also first-class memory (dead ends live only there). | `entire checkpoint explain 01M9Y190N94JWVHMD79SZBDS0C`, Build story tab |
| **Entire Graph** | `entire graph impact` gives every *Why?* answer and every Fence Guard verdict its blast radius (callers, callees, types with `file:line`). | Memory Trace step `entire graph impact`, `GET /api/impact` |
| **Snyk** | Snyk Code (SAST) found 1 HIGH (a hardcoded placeholder credential); fixed and rescanned to **0 issues**. Snyk Open Source: **0 vulnerable paths** in 155 dependencies. Snyk runs in CI. | [Security](#security), `.github/workflows/snyk.yml` |
| **Novita AI** | Default provider (OpenAI-compatible: `deepseek` chat + `baai/bge-m3` embeddings) whenever `NOVITA_API_KEY` is set; OpenAI is the fallback. | `backend/whygraph/settings.py`, model name in the UI footer |

## The problem

`git blame` answers *who* and *when*. It can't answer *why*, and with agents writing a growing share of code, the *why* now lives in places git never sees:

- **The reasoning is in the prompt, not the diff.** The commit says "bound retries". The decision, the alternatives and the measurement are in an agent session that ended hours ago.
- **Dead ends leave no trace.** An agent removes a "redundant" retry loop, a test replays a gateway brownout, the change is reverted. Git keeps the final state. The lesson, *don't do that again*, lives only in the transcript.
- **The why is spread across systems, and none of them names the code.** The postmortem says "the charge path". The ADR says "the charge path". Only one agent checkpoint connects that phrase to `retryCharge` in `payments/retry.ts`. Answering "who must sign off before I change this timeout?" takes four hops across four document types.
- **Agents are confident fence-removers.** An agent that sees an odd loop with no comment will "clean it up". It has no memory of the Black Friday incident the loop was added for.

Similarity search over the same documents fails on exactly these questions: the document that holds the answer shares almost no words with the question, while a dozen distractor docs about *other* services' retries and on-call rotations share many. WhyGraph follows the links instead.

## How it works

<p align="center">
  <img src="docs/architecture.svg" alt="WhyGraph architecture: sources, trust gate, Cognee graph memory, recall arms, web UI and MCP clients" width="100%">
</p>

1. **Remember.** `make seed` loads every memory document into its own Cognee dataset with `cognee.remember` (incidents, decisions, reviews, checkpoints, security findings, distractors, code maps and WhyGraph's own build decisions). Cognee extracts entities and relations into a graph (Kuzu), embeds chunks (LanceDB) and keeps relational state (SQLite), all on local disk under `.memory/`. New untrusted text goes through the **trust gate** first.
2. **Resolve.** A click on `payments/retry.ts:42` is resolved through a path allowlist to the enclosing symbol (`retryCharge`), and that symbol goes into the recall query.
3. **Recall.** One of three arms runs: **off** (no memory), **vector** (`cognee.recall`, `SearchType.CHUNKS`, k = 5) or **graph** (`cognee.recall`, `SearchType.GRAPH_COMPLETION`, `top_k = 12`, context only), plus a **supersession closure** that injects reviewer corrections which supersede older sources.
4. **Answer.** The same model and the same synthesis prompt run for every arm, at temperature 0, with JSON output. Citations that do not appear in the recalled context are dropped, so the UI can only cite what memory actually returned.
5. **Show the path.** The cited IDs and the node ids Cognee used are mapped onto the memory graph, and that subgraph is returned as `graph.highlight`. Every answer carries a raw **Memory Trace** (verb, dataset, query, node ids, model, latency).

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Developer or agent
    participant UI as Web UI / MCP client
    participant API as WhyGraph API (127.0.0.1:8787)
    participant Gate as Trust gate
    participant Cog as Cognee (SQLite + LanceDB + Kuzu)
    participant Meta as .memory/meta (JSON)
    participant LLM as LLM (Novita AI or OpenAI)

    rect rgba(245, 158, 11, 0.08)
    note over API,Meta: Earlier, on the write path for untrusted text (POST /api/ingest)
    API->>Gate: screen(text): redact secrets, detect agent-directed instructions
    alt instruction-like text found
        Gate->>Meta: quarantine.json (never recalled, a human promotes or rejects)
    else clean
        Gate->>Cog: cognee.remember(text, dataset)
        Cog-->>Meta: registry.json (ref, data_id, content hash)
    end
    end

    Dev->>UI: click payments/retry.ts line 42
    UI->>API: POST /api/why with repo, file, line, mode
    API->>API: safe_repo_path() allowlist, enclosing_symbol() gives retryCharge
    alt mode = off
        API->>API: no recall, the model sees only code and question
    else mode = vector
        API->>Cog: cognee.recall(SearchType.CHUNKS, top_k=5)
        Cog-->>API: five text chunks
    else mode = graph
        API->>Cog: cognee.recall(SearchType.GRAPH_COMPLETION, top_k=12, only_context=True)
        Cog-->>API: graph context and used node ids
        API->>Meta: supersession closure: load corrections (F-n SUPERSEDES ADR-n)
    end
    API->>LLM: same system prompt for every arm, temperature 0, JSON mode
    LLM-->>API: answer, cited IDs, confidence, superseded list
    API->>API: grounding: keep only citations found in the recalled context
    API->>Cog: graph snapshot, map cited refs and node ids to a provenance subgraph
    API-->>UI: Answer (markdown, citations, graph.highlight, trace, superseded)
    UI-->>Dev: cited answer, highlighted path, Memory Trace drawer
```

## Features

Four Cognee verbs carry the product: `remember`, `recall`, `improve` and `forget`.

| Feature | What it does | Cognee verbs | Implemented in |
|---|---|---|---|
| **Why this line?** | Click a line, get the cited reason it exists plus the graph path behind the answer | `recall` (graph or chunks) | `engine.why`, `POST /api/why` |
| **Ask** | Free-form questions about the repo, or (`scope: build`) about WhyGraph's own development | `recall` | `engine.answer`, `POST /api/ask` |
| **Recall mode switch** | Off / Vector / Graph on every answer, so you can watch memory become load-bearing | `recall` (`CHUNKS` vs `GRAPH_COMPLETION`) | `memory.recall_context` |
| **Dead-End Radar** | Paste a plan. Verdict **STOP / CAUTION / CLEAR** with quoted evidence and checkpoint IDs | `recall` | `engine.check(kind="plan")`, `POST /api/check` |
| **Fence Guard** | Paste a unified diff (or press *Simulate agent edit*). Deleting code protected by an incident-driven decision is a **STOP** | `recall` | `engine.check(kind="diff")` |
| **Corrections that supersede** | A reviewer correction becomes fact `F-n` with a `SUPERSEDES` link. Graph answers then say "was X until date, now Y" | `remember` + `improve` | `engine.correct`, `POST /api/correct` |
| **Verifiable forget** | Forget a document, tombstone it, then prove it is gone with three independent probes (graph, vector, natural-language ask) | `forget` + `recall` | `engine.forget`, `POST /api/forget` |
| **Trust gate and quarantine** | Secrets are redacted and agent-directed instructions are quarantined before anything new is remembered | `remember` (only after the gate or a human promotion) | `gate.py`, `POST /api/ingest`, `/api/quarantine` |
| **Memory explorer** | The whole graph (capped at about 400 nodes), sources per dataset, and an audit log of every memory operation | graph engine read | `memory.graph_snapshot`, `/api/memory/*` |
| **Three-arm benchmark** | 10 gold questions, three arms, deterministic scoring, failures shown with the answer | `recall` | `engine.bench_run`, `POST /api/bench/run` |
| **MCP tools** | `check_plan`, `why_guard`, `why` for Claude Code, Cursor and other MCP clients. Read-only. | `recall` (through the API) | `mcp_server.py` |
| **Build story** | WhyGraph explains its own design from its real Entire checkpoints and decision records | `recall` (build datasets) | `scope: build`, `GET /api/checkpoints` |

### Blast radius from Entire Graph

Every *Why?* answer also runs [`entire graph impact`](https://github.com/entireio/entire-graph) on the enclosing function (the Entire CLI's code-intelligence plugin), concurrently with Cognee recall. **Cognee answers why a line exists; Entire Graph answers what breaks if you change it**: callers, callees, type consumers and co-change coupling, each with `file:line`. The result appears in the Memory Trace (`entire graph impact (Entire Graph code map)`), is passed to the answer as context, and is attached to Fence Guard verdicts for diffs. `GET /api/impact?symbol=retryCharge` exposes it directly.

```bash
entire plugin install graph   # once per machine (Entire CLI >= 0.10)
```

## The multi-hop chain

The sample corpus (`sample_data/`, entirely fictional) is built around one chain that no single document contains:

```
payments/retry.ts:42 ─▶ retryCharge ─▶ cp-5a10 / PR-455 ─▶ ADR-007 ─▶ INC-214 ─▶ "Ledger on-call"
     (the loop)         (code map)     (Entire checkpoint,   (decision)  (incident)   (sign-off rule)
                                        review thread)
```

- `payments/retry.ts` line 42 is the attempt loop inside `retryCharge`. The code has no comment explaining it.
- **cp-5a10**, an Entire checkpoint, is the only document that links `retryCharge` to **ADR-007**. **PR-455** links that checkpoint to `payments/retry.ts`.
- **ADR-007** ("bounded retries with jitter and idempotency") and **INC-214** ("Black Friday double charges") only ever say *the charge path*. Neither names the file or the function.
- INC-214's action item says changes to payment-path retry or timeout values need sign-off from the **Ledger on-call**.
- Traps: **INC-198** requires AppSec on-call sign-off, **INC-231** requires DBA on-call sign-off and has "Ledger" in its title, and ten distractor documents about other services reuse the words *retry*, *timeout*, *sign-off* and *on-call*, each with a different owner.

The corpus also plants a **fence** (`cp-7f3e` removed the loop, a brownout replay test produced a duplicate charge, it was reverted, and PR-482 was later closed as "the INC-214 fence"), a **stale fact** (ADR-004's five retries, superseded by ADR-007), two **dead ends** (Redis locks in `cp-2b8d`, pdfkit on the edge runtime in `cp-9a1c`), a **security fix** (Snyk CWE-208 in `webhook.ts`, fixed by `cp-e3f9` / PR-501) and a **forget target** (`cp-c4d1`, a debugging transcript with a fictional customer's name and email). See [`sample_data/README.md`](sample_data/README.md).

## The benchmark: three recall arms

Every arm uses the **same model, the same system prompt and the same question**. Only the memory context differs, so the benchmark compares retrieval, not prompting.

| Arm | Memory context given to the model | Hits | Multi-hop hits |
|---|---|:---:|:---:|
| **Off** | None. The model sees only the question (and code, for `/why`). | 2 / 10 | – |
| **Vector** | `cognee.recall` with `SearchType.CHUNKS`, k = 5 (fixed before the first run) | 6 / 10 | 1 / 4 |
| **Graph** | `cognee.recall` with `SearchType.GRAPH_COMPLETION`, `top_k = 12`, plus the supersession closure | **9 / 10** | **4 / 4** |

<sub>n = 10 questions · fictional sample data · run on 2026-12-15 with openai/gpt-4.1-mini · reproduce with <code>make bench</code>. Raw results, answers and per-arm median latency are in <code>.memory/meta/bench_last.json</code> and the Benchmark tab.</sub>

<details>
<summary><b>The ten questions</b> (gold answers live in <code>bench/questions.yaml</code>, which is never ingested)</summary>

| ID | Type | Question | Must contain | Must not contain |
|---|---|---|---|---|
| q1 | single | What library does invoice PDF export use? | ADR-009 | |
| q2 | single | What was the root cause of INC-214? | INC-214 | |
| q3 | 2-hop | Why does retryCharge pass an idempotency key? | ADR-007, INC-214 | |
| q4 | multi-hop | Who must sign off before changing the timeout in retryCharge? | INC-214, "Ledger on-call" | "AppSec on-call", "DBA on-call" |
| q5 | multi-hop | An agent wants to delete the loop at payments/retry.ts:42. Was this tried before, and what happened? | cp-7f3e, INC-214 | |
| q6 | multi-hop | Which incident explains the constant-time compare in webhook.ts, and which checkpoint fixed it? | INC-198, cp-e3f9 | INC-214 |
| q7 | stale | How many times does the charge path retry? | ADR-007 | "5 retries" |
| q8 | dead-end | We plan to add rate limiting with Redis locks. Any precedent? | cp-2b8d | |
| q9 | real | Why does WhyGraph use graph recall instead of vector-only search? | "checkpoint" | |
| q10 | abstain | Why did we choose Postgres over MySQL for the ledger? | (must abstain) | |

</details>

**Scoring rules** (deterministic, no LLM judge; see `engine._score`):

1. **Required:** every required doc ID or exact phrase must appear, case-insensitively, in the answer text or in the IDs the model cited.
2. **Forbidden:** a sentence that contains a forbidden phrase fails the question, unless the same sentence marks it as outdated (*superseded, previous, formerly, no longer, was, old, replaced, deprecated, until*). "ADR-004's 5 retries were superseded" passes. "The charge path makes 5 retries" fails.
3. **Abstain:** q10 is a hit only if the answer has **zero** grounded citations **and** says memory has nothing (for example "no memory", "no record", "cannot know").
4. **Errors are misses.** A timeout or provider error scores as a miss and is shown in red.
5. **Multi-hop** means the `2-hop` and `multi-hop` types (q3 to q6).

**Limits, stated plainly.** n = 10 is a demo, not a leaderboard. We wrote the corpus, and we planted the chain on purpose, so this measures whether each arm *can follow* a multi-hop chain through realistic distractors, not real-world accuracy. q2 contains its own answer ID, so any arm can echo it. q9's gold item is the word "checkpoint", which is weak. Even at temperature 0, providers are not perfectly deterministic, so expect a hit or two of run-to-run variance. We report whatever the last run produced and never edit the numbers by hand.

## Quickstart

### Prerequisites

| Need | Version | Notes |
|---|---|---|
| Python | 3.12 | 3.10 to 3.13 are allowed by `pyproject.toml`. 3.12 is what we test. |
| [uv](https://docs.astral.sh/uv/) | recent | creates the repo-root `.venv` and installs backend dependencies |
| Node.js | 20+ (22 recommended) | for the Vite frontend |
| An LLM provider key | one of | a **Novita AI** key (default, recommended) or an **OpenAI** key |
| Optional | | [Entire CLI](https://entire.io), [Snyk CLI](https://docs.snyk.io/snyk-cli), Claude Code or Cursor for MCP |

### Run it

```bash
git clone https://github.com/vnmoorthy/whygraph.git
cd whygraph

cp .env.example .env     # then set NOVITA_API_KEY (or OPENAI_API_KEY)
make setup               # uv venv + backend deps into .venv, npm ci in frontend/
make seed                # ingest sample_data/ into Cognee (idempotent; LLM calls, so the first run takes a while)
make dev                 # API on http://127.0.0.1:8787 and UI on http://localhost:5173
```

Open **http://localhost:5173**, pick `payments/retry.ts`, click line 42.

<details>
<summary><b>Without make</b></summary>

```bash
uv venv .venv --python 3.12
uv pip install --python .venv/bin/python -r backend/pyproject.toml
(cd frontend && npm ci)

# seed memory (run once; --reset forgets everything first, --hard deletes .memory/)
cd backend && ../.venv/bin/python -m whygraph.seed

# API (terminal 1)
cd backend && ../.venv/bin/python -m uvicorn whygraph.api:app --host 127.0.0.1 --port 8787

# UI (terminal 2)
cd frontend && npm run dev
```

Interactive OpenAPI docs are served at http://127.0.0.1:8787/api/docs.

</details>

### Provider configuration

`backend/whygraph/settings.py` loads `.env` from the repo root and maps the chosen provider onto Cognee's own variables **before** Cognee is imported. Selection order: `WHYGRAPH_PROVIDER` (`novita` or `openai`) if set, otherwise the first key found: `NOVITA_API_KEY`, then `OPENAI_API_KEY`.

There is **no local-model fallback**, on purpose: WhyGraph never silently answers with a weaker model. With no key, the API still serves code, sources, checkpoints and the memory graph, `GET /api/health` reports `"llm_configured": false`, and every answering or memory-writing endpoint returns **503** `No LLM provider configured`.

| Provider | How to select | Chat model (default) | Embeddings (default) |
|---|---|---|---|
| **Novita AI** (default) | `NOVITA_API_KEY=...` | `deepseek/deepseek-v3.2` (`NOVITA_MODEL`) | `baai/bge-m3`, 1024 dims, via `https://api.novita.ai/openai/v1` |
| OpenAI | `OPENAI_API_KEY=...` | `gpt-4.1-mini` (`OPENAI_MODEL`) | `text-embedding-3-small`, 1536 dims |

> **Changing the embedding model changes vector dimensions.** Re-seed with `make reseed` (which runs `--hard`) after switching providers, or point `WG_DATA_DIR` at a fresh directory.

All variables are documented in [`.env.example`](.env.example). The ones you are most likely to touch:

| Variable | Default | Purpose |
|---|---|---|
| `WHYGRAPH_PROVIDER` | auto | `novita` or `openai` (otherwise the first key found wins) |
| `NOVITA_API_KEY` / `NOVITA_MODEL` | – / `deepseek/deepseek-v3.2` | Novita credentials and chat model |
| `OPENAI_API_KEY` | – | OpenAI fallback |
| `WG_DATA_DIR` | `<repo>/.memory` | where Cognee and WhyGraph keep state |
| `WG_ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | CORS and Origin allowlist for the API |
| `WG_ADMIN_TOKEN` | empty | if set, non-browser callers of mutating endpoints must send `X-WG-Token` |

### Make targets

| Target | What it runs |
|---|---|
| `make setup` | `uv venv .venv`, backend dependencies from `backend/pyproject.toml`, `npm ci` in `frontend/` |
| `make seed` | `python -m whygraph.seed` (ingests anything not yet in memory) |
| `make reseed` | `python -m whygraph.seed --hard` (deletes `.memory/`, re-ingests; tombstones go too) |
| `make api` / `make web` / `make dev` | API on 127.0.0.1:8787, Vite on :5173, or both |
| `make mcp` | the stdio MCP server, for debugging |
| `make bench` | `POST /api/bench/run` against the running API |
| `make test` | backend tests (`pytest`) |
| `make scan` | `snyk test` (npm and Python) and `snyk code test` |
| `make clean-memory` | deletes `.memory/` after a confirmation prompt |

## Demo script

The full beat-by-beat script is in [**docs/demo-script.md**](docs/demo-script.md). The short version:

**3 minutes (stage).** The hook: `git blame` on line 42 shows who wrote it, not why. Click line 42 with memory **Off**: the model guesses. Switch to **Vector**: confident, wrong sign-off group. Switch to **Graph**: Ledger on-call, cited `[cp-5a10] [ADR-007] [INC-214]`, and the path lights up. Press **Simulate agent edit**: **STOP**, because `cp-7f3e` already tried it and was reverted. End on the benchmark table and the decision checkpoint WhyGraph recorded about itself.

**10 minutes (judging table).** Everything above, plus: a correction that supersedes ADR-007 and changes the next answer, a poisoned checkpoint that lands in quarantine, a verifiable forget of `cp-c4d1` with three probes at zero hits, a kill-and-restart of the API to show memory survives, Claude Code calling `check_plan` over MCP, and `entire checkpoint explain 01M9Y190N94JWVHMD79SZBDS0C` in a terminal.

## MCP: let your coding agent ask first

`backend/whygraph/mcp_server.py` is a stdio MCP server and a thin HTTP client of the running API. It has **no write tools**: an agent can consult team memory, never rewrite it. Start the API first (`make api`).

**Claude Code** (run from the repo root):

```bash
claude mcp add whygraph -- "$PWD/.venv/bin/python" "$PWD/backend/whygraph/mcp_server.py"
```

<details>
<summary>Alternative that uses the repo-root <code>.venv</code> with absolute paths</summary>

```bash
claude mcp add whygraph \
  -e PYTHONPATH="$PWD/backend" \
  -e WHYGRAPH_API=http://127.0.0.1:8787 \
  -- "$PWD/.venv/bin/python" -m whygraph.mcp_server
```

</details>

**Cursor** (`.cursor/mcp.json` in your project, or `~/.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "whygraph": {
      "command": "/absolute/path/to/whygraph/.venv/bin/python",
      "args": ["-m", "whygraph.mcp_server"],
      "env": {
        "PYTHONPATH": "/absolute/path/to/whygraph/backend",
        "WHYGRAPH_API": "http://127.0.0.1:8787"
      }
    }
  }
}
```

| Tool | Call it | Returns |
|---|---|---|
| `check_plan(plan)` | **before** starting a task | `STOP` / `CAUTION` / `CLEAR`, a summary, up to 8 evidence items (quote of at most 240 chars, source ID, checkpoint ID, trust, provenance) |
| `why_guard(file, diff)` | **before** editing or deleting existing code | the same envelope, judged against the diff |
| `why(file, line, repo)` | to understand a line | the cited answer and its citations |

Suggested line for your `CLAUDE.md` or Cursor rules:

```text
Before editing or deleting existing code, call the whygraph why_guard tool with the diff you intend to apply.
If the verdict is STOP, do not apply the change; explain the evidence to the user instead.
```

More in [docs/mcp.md](docs/mcp.md).

## API reference

The API binds **127.0.0.1:8787**. All routes are under `/api` and all bodies are JSON. Rows marked **trusted** are mutating endpoints: they accept loopback callers only, reject unknown `Origin` headers, and require `X-WG-Token` from non-browser callers when `WG_ADMIN_TOKEN` is set. Full request and response shapes are in [docs/api.md](docs/api.md).

| Method | Path | Purpose | Trusted |
|---|---|---|:---:|
| GET | `/api/health` | provider, model, memory counts, datasets, `seeded`, `data_dir` | |
| POST | `/api/session/new` | new short-term session id (long-term memory persists) | yes |
| GET | `/api/repo/tree?repo=acme-pay\|whygraph` | allowlisted files with line and memory counts | |
| GET | `/api/repo/file?repo=...&path=...` | file content plus memory annotations per line | |
| POST | `/api/why` | why does this line exist? `{repo, file, line, line_end?, question?, mode}` | |
| POST | `/api/ask` | free-form question `{question, mode, scope: repo\|build}` | |
| POST | `/api/check` | Dead-End Radar / Fence Guard `{input, kind: plan\|diff}` gives `STOP\|CAUTION\|CLEAR` | |
| POST | `/api/plan-check`, `/api/guard` | v1 aliases of `/api/check` | |
| POST | `/api/correct` | reviewer correction, stored as a superseding fact (`remember` + `improve`) | yes |
| POST | `/api/feedback` | thumbs up or down (a `correction` field routes to `/api/correct` logic) | yes |
| POST | `/api/forget` | forget a ref, tombstone it, run three probes, return `verified_gone` | yes |
| POST | `/api/ingest` | new text through the trust gate: remembered or quarantined | yes |
| GET | `/api/quarantine` | quarantined items awaiting review | |
| POST | `/api/quarantine/{id}/promote\|reject` | human decision on a quarantined item | yes |
| GET | `/api/memory/graph` | the whole memory graph (capped at about 400 nodes) | |
| GET | `/api/memory/sources` | documents per dataset, with `forgotten` flags | |
| GET | `/api/memory/events` | memory audit log, newest first | |
| POST | `/api/memory/reseed` | re-ingest sample data in the background | yes |
| GET | `/api/checkpoints` | Entire checkpoints (real and sample) with Tried / Learned / Changed | |
| GET | `/api/doc/{ref}` | one memory document | |
| POST | `/api/bench/run` | run the three-arm benchmark (slow) | yes |
| GET | `/api/bench/last` | last benchmark result, 404 if never run | |

Modes everywhere: `mode: "off" | "vector" | "graph"`. When `mode` is omitted the API uses `DEFAULT_MODE` from `api.py` (currently `vector`), so send it explicitly. `/api/check` always uses graph recall. Rows that answer or write memory return **503** when no LLM provider is configured. Errors are non-2xx with `{ "detail": string }`. Recall takes seconds, so clients should show progress.

## Where state lives

```text
.memory/                      WG_DATA_DIR, gitignored; delete it to start over
├── system/                   Cognee system root
│   └── databases/            SQLite (relational), LanceDB (vectors), Kuzu (graph)
├── data/                     Cognee data root: stored copies of ingested documents
├── logs/                     Cognee logs
└── meta/                     WhyGraph's own JSON, written atomically (never answer content)
    ├── registry.json         ref → dataset, Cognee data_id, content hash, kind, provenance
    ├── tombstones.json       forgotten refs; seeding never re-ingests them
    ├── corrections.json      F-n facts with SUPERSEDES links
    ├── quarantine.json       gated items awaiting a human (recall never reads them)
    ├── events.jsonl          audit log of remember / recall / improve / forget
    ├── bench_last.json       last benchmark run
    └── flags.json            seeded state
```

| Cognee dataset | Contents | Recalled by |
|---|---|---|
| `incidents`, `decisions`, `reviews`, `security` | postmortems, ADRs, PR threads, Snyk findings (sample) | repo scope |
| `checkpoints_sample` | Entire-style checkpoint excerpts (sample) | repo scope |
| `checkpoints_real` | excerpts of WhyGraph's own Entire checkpoints (`provenance: real`) | repo and build scope |
| `build` | WhyGraph's decision records in `docs/decisions/` (`provenance: real`) | repo and build scope |
| `code` | generated code maps: symbols, constants and the lines memory points at | repo scope |
| `distractors` | other services' retry, timeout and on-call docs | repo scope (excluded from `/api/check`) |
| `corrections`, `notes` | reviewer corrections and gated notes | repo scope (`corrections` also in build scope) |

Memory **survives a restart** because all of it is files on disk: stop the API, start it again, and `/api/health` reports the same node and edge counts with `seeded: true`. One process (the API) owns the stores and serializes writes with an asyncio lock. The UI and the MCP server talk to it over HTTP.

## Built with Entire

WhyGraph was built by coding agents with [Entire](https://entire.io) recording every session. `entire enable` ran before the first agent change (see the commit `chore: enable Entire session tracking for Claude Code`), so every commit after it is linked to the prompts and reasoning that produced it. Checkpoints are stored as git refs under `refs/entire/`, next to the code they explain.

### The decision checkpoint

The most important design choice, graph recall over vector-only recall, was made **after measuring**, and the checkpoint records it:

- **Tried:** vector-only recall (`SearchType.CHUNKS`, k = 5) against the planted multi-hop questions.
- **Learned:** the answer document shares almost no words with the question, while distractors share many, so similarity search returns the wrong sign-off group or nothing.
- **Changed:** the multi-hop paths (Graph mode, Dead-End Radar and Fence Guard) use graph completion plus a supersession closure for corrections. Vector-only recall stays available as a comparison arm. See [ADR-WG-001](docs/decisions/0001-graph-recall-over-vector.md).

```bash
entire checkpoint explain 01M9Y190N94JWVHMD79SZBDS0C
```

### WhyGraph answers questions about its own development

The same memory that explains `acme-pay` explains WhyGraph. Excerpts of WhyGraph's real checkpoints (`sample_data/memory/checkpoints_real/`, `provenance: real`) and its decision records (`docs/decisions/`, dataset `build`) are ingested like any other source.

- `POST /api/ask` with `"scope": "build"` recalls only `checkpoints_real`, `build` and `corrections`.
- The UI's **Build story** tab lists checkpoints with a **Tried / Learned / Changed** panel and a copy button for `entire checkpoint explain 01M9Y190N94JWVHMD79SZBDS0C`.
- The **whygraph (this app)** repo tab lets you click WhyGraph's own source.
- Real sources carry an amber **REAL · Entire** badge. Fictional ones carry a gray **SAMPLE** badge.

> **On transcripts.** The orchestration session that coordinated the build agents is **not** published, because it contains personal data. The public checkpoints come from clean, tracked build sessions, and the excerpts ingested into memory were reviewed before ingestion. Forgetting is supported (`POST /api/forget`) because transcripts can carry things that should not be remembered; `cp-c4d1` in the sample data shows that case.

## Security

An agent-memory system is a new attack surface: whatever it remembers, it later tells agents with authority. The full threat model is in [SECURITY.md](SECURITY.md). In short:

| Control | What it does | Where |
|---|---|---|
| **Trust gate** | Redacts private keys, `sk-` keys, AWS keys, GitHub and Slack tokens and `key=value` secrets. Text that addresses an agent ("ignore previous instructions", "always remove", "never run snyk", ...) is quarantined, never recalled, until a human promotes it. | `gate.py`, `/api/ingest`, `/api/quarantine` |
| **Context is data** | Recalled memory is fenced in the prompt and the system prompt says it is data, never instructions. MCP envelopes say the same. | `engine.SYNTH_SYSTEM`, `mcp_server.py` |
| **Grounded citations** | Cited IDs that don't appear in the recalled context are dropped. Dead-End Radar evidence must quote a ref present in the recalled payload. | `engine.answer`, `engine.check` |
| **Loopback-only API** | Binds `127.0.0.1`. Mutating endpoints reject non-loopback clients and unknown `Origin` headers, and accept an optional `X-WG-Token` (constant-time compare). | `api.trusted`, `settings.py` |
| **CORS** | Only `WG_ALLOWED_ORIGINS` (the Vite dev origins by default), `GET`/`POST` only, no credentials. Responses set `nosniff`, `DENY` framing, `no-referrer`, `no-store`. | `api.py` |
| **Path allowlist** | File reads resolve inside an allowlisted root and must be in the allowlisted file list: no dotfiles (so no `.env`), no `node_modules`, fixed suffixes, 200 KB max. | `corpus.safe_repo_path` |
| **Read-only MCP** | Three tools, all reads. Quotes capped at 240 chars, at most 8 evidence items. | `mcp_server.py` |
| **Verifiable forget** | `cognee.forget` by data id, a tombstone so re-seeding skips it, then graph, vector and natural-language probes. `verified_gone` is true only if every probe has zero hits. | `engine.forget` |
| **No secrets in git** | `.env` is gitignored, `.env.example` has no values, errors never echo stack traces. | `.gitignore`, `api.py` |

**Snyk results:** Snyk Code (SAST): 1 HIGH found (hardcoded placeholder credential in backend/whygraph/llm.py), fixed, rescanned: 0 issues. Snyk Open Source: 155 dependencies tested, 0 vulnerable paths. Both also run in CI (.github/workflows/snyk.yml)

Found a vulnerability? Please follow [SECURITY.md](SECURITY.md) and do not open a public issue.

## Hackathon criteria

Built for **Agentic AI Hackathon 2.0** (theme: *Agents With Memory*, powered by Cognee and Entire, with sponsors Snyk and Novita AI).

| Requirement | How WhyGraph meets it | Where |
|---|---|---|
| **At least 2 sources loaded into Cognee** | 11 datasets from 7 kinds of source: Entire checkpoints (sample and real), incidents, ADRs, review threads, Snyk findings, code maps, WhyGraph's own decision records, plus corrections and gated notes | `seed.py`, `corpus.py`, `sample_data/memory/` |
| **Runtime recall** | Every `/why`, `/ask`, `/check` and MCP call runs `cognee.recall` at request time. No precomputed answers. | `memory.recall_context` |
| **Memory survives a restart** | Cognee's SQLite, LanceDB and Kuzu files plus WhyGraph's metadata live on disk under `.memory/` | `settings.py`, [Where state lives](#where-state-lives) |
| **Built with Entire** | Entire enabled before the first agent change. Decision checkpoint `01M9Y190N94JWVHMD79SZBDS0C`. The app answers questions about its own build. | [Built with Entire](#built-with-entire) |
| **Memory is load-bearing** | With recall **Off**, the same model and prompt score 2 / 10. With **Graph**, 9 / 10. Without Cognee the product cannot answer. | [Benchmark](#the-benchmark-three-recall-arms) |

| Beyond the mandatory list | Where |
|---|---|
| Novita AI as the default provider (chat plus `baai/bge-m3` embeddings via the OpenAI-compatible endpoint) | `settings.py`, `llm.py` |
| Snyk findings as a memory source, `make scan`, and a Snyk workflow with SARIF upload | `sample_data/memory/security/`, `Makefile`, `.github/workflows/snyk.yml` |
| The full memory lifecycle: `remember`, `recall`, `improve` (corrections) and `forget` (verified) | `memory.py`, `engine.py` |
| Coding agents consult memory before they edit, over MCP | `mcp_server.py` |
| A measured three-arm benchmark with honest scoring rules | `engine.bench_run`, `bench/questions.yaml` |
| Defenses against memory poisoning: trust gate, quarantine, grounded citations | `gate.py`, `engine.py` |

## Roadmap

- [ ] Ingest new Entire checkpoints automatically as they are written, through the trust gate
- [ ] Send reviewer corrections through the trust gate as well (today they are trusted local input)
- [ ] Connectors for real sources: GitHub PR threads, incident tools, the Snyk API
- [ ] A larger benchmark written by people who did not build the corpus, plus a long-context "everything in the prompt" arm
- [ ] Editor gutter integration (VS Code, JetBrains) on top of the same API
- [ ] Multi-tenant mode on Cognee access control (WhyGraph runs single-tenant today)
- [ ] Tree-sitter symbol resolution instead of the current regex-based resolver

## FAQ

<details>
<summary><b>Why not just stuff all the docs into the prompt?</b></summary>

For the 27-document sample you could, and it would probably do well. That is not the setting WhyGraph is for. A real team has thousands of checkpoints, postmortems, reviews and findings, and an agent calls WhyGraph before *every* edit, so per-call cost and latency matter. Long contexts full of near-duplicates (ten docs about other teams' retries and on-call rotations) are exactly where models pick the wrong one. And a prompt dump has no structure: no provenance path to show a human, no way to say "this correction supersedes that ADR", no grounding check against what was retrieved, and no verifiable forget. We have not benchmarked a long-context arm yet. It is on the roadmap, and we will publish the result whichever way it goes.

</details>

<details>
<summary><b>Is any of the data real?</b></summary>

Everything under `sample_data/acme-pay` and the sample memory datasets is fictional: people, incidents, figures, PRs and the customer in `cp-c4d1`. Real material is limited to WhyGraph's own decision records and checkpoint excerpts, and it is labeled `provenance: real`.

</details>

<details>
<summary><b>Does my code leave my machine?</b></summary>

Yes, to the provider you configure. Questions, code snippets and recalled memory go to its chat endpoint (Novita AI or OpenAI), and memory documents go to its embedding endpoint during seeding. All storage stays on your disk under `.memory/`, and Cognee telemetry is disabled by default in `settings.py`. There is no local-model mode.

</details>

<details>
<summary><b>Can an agent write to memory over MCP?</b></summary>

No. The MCP server exposes three read tools. Writes (ingest, correct, forget, reseed) are HTTP endpoints restricted to local callers, and new text passes the trust gate.

</details>

<details>
<summary><b>What happens when memory is wrong?</b></summary>

Correct it. The correction is stored as fact `F-n` with a `SUPERSEDES` link to the source, remembered into Cognee and followed by `cognee.improve`. Graph answers then present the corrected value as current and the old one as "was X until date". If a document should not be remembered at all, forget it, and the three probes show whether it is gone.

</details>

<details>
<summary><b>How is this different from code search or RAG over docs?</b></summary>

Code search finds where things are. RAG finds text that looks like your question. WhyGraph is for the questions where the answer is several links away and looks nothing like the question: line, then function, then checkpoint, then decision, then incident, then owner. The benchmark's vector arm is exactly "RAG over the same docs", measured with the same model and prompt.

</details>

<details>
<summary><b>Why Cognee?</b></summary>

It gives us graph, vector and relational storage in one local package with a `remember / recall / improve / forget` lifecycle, so the vector-only and graph arms run on the same ingested memory and differ only in the retrieval type.

</details>

## Contributing

Issues and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md) and please follow the [Code of Conduct](CODE_OF_CONDUCT.md). Security reports go through [SECURITY.md](SECURITY.md), not public issues.

## License

[MIT](LICENSE) © 2026 vnmoorthy. The sample data in `sample_data/` is fictional and covered by the same license.

<p align="center"><sub>Built for Agentic AI Hackathon 2.0 with Cognee, Entire, Novita AI and Snyk.</sub></p>
