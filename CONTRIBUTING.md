# Contributing to WhyGraph

Thanks for helping. WhyGraph is about recording *why* code is the way it is, so we ask the same of contributions: say why.

## Ground rules

- Be kind. Everyone here follows the [Code of Conduct](CODE_OF_CONDUCT.md).
- Security problems go through [SECURITY.md](SECURITY.md), never public issues.
- Never commit secrets, `.env` contents or real personal data. Sample data must stay fictional.

## Development setup

Prerequisites: Python 3.12, [uv](https://docs.astral.sh/uv/), Node.js 20+ and a Novita AI or OpenAI key.

```bash
cp .env.example .env      # add NOVITA_API_KEY or OPENAI_API_KEY
make setup                # .venv with backend deps, npm ci in frontend/
make seed                 # ingest sample_data/ into Cognee
make dev                  # API on 127.0.0.1:8787, UI on http://localhost:5173
```

`make help` lists every target.

## Project layout

```text
backend/whygraph/
  settings.py     env and provider selection; configures Cognee before it is imported
  memory.py       the only module that talks to Cognee (remember, recall, improve, forget, graph)
  engine.py       pipelines: answer, why, check, correct, forget, bench
  gate.py         trust gate: secret redaction and quarantine of agent-directed text
  corpus.py       memory documents, code maps, safe repository browsing
  store.py        WhyGraph's JSON metadata under .memory/meta
  api.py          FastAPI routes, security middleware, trusted dependency
  mcp_server.py   read-only MCP server (HTTP client of the API)
  seed.py         sample corpus ingestion
frontend/src/     React + Vite + TypeScript + Tailwind UI
sample_data/      fictional acme-pay repo and its memory corpus
bench/            benchmark gold answers (read only by the scorer)
docs/             API, MCP, demo script and WhyGraph's own decision records
```

## Rules that keep the benchmark honest

- **Gold answers stay in `bench/questions.yaml`.** Never put them in an ingested file. `sample_data/memory/**` and `docs/decisions/*.md` are ingested into Cognee, so a decision record that spells out a sample answer would leak it into recall.
- **Same model, same prompt, every arm.** Changes to `SYNTH_SYSTEM` apply to all arms. Don't add arm-specific prompting.
- **Don't tune to the test.** The vector arm's k was fixed before the first run. If you change retrieval parameters, say so in the PR and re-run all arms.
- **Numbers come from runs.** README numbers are copied from `GET /api/bench/last` after `make bench`. Never edit them by hand.
- **New questions are welcome.** Add required and forbidden items and a type, and keep the corpus fictional.

## Code style

- Python: type hints, small functions, `from __future__ import annotations`. Only `memory.py` imports Cognee, and only `settings.py` reads provider configuration.
- Every new write path into memory goes through `gate.screen` and the `trusted` dependency.
- Frontend: TypeScript strict. `npm run build` must pass, because it type-checks.
- Keep user-facing claims honest. If a feature is partial, the UI and docs say so.

## Tests and checks

```bash
make test                       # backend pytest
cd frontend && npm run build    # type-check and build
make scan                       # Snyk Open Source + Snyk Code (optional, needs `snyk auth`)
```

## Commits and pull requests

- Commit messages explain **why**, not only what. "Bound retries to 3 because unbounded retries double-charged during INC-214" beats "update retry".
- If an agent helped and Entire is enabled (`entire enable`), the commit is linked to a checkpoint. Put the checkpoint ID in the PR so reviewers can run `entire checkpoint explain <id>`.
- Keep PRs focused, and fill in the PR template checklist.
- Recall or benchmark changes need a fresh `make bench` run in the PR description.

## Questions

Open a discussion or an issue with the `question` label. Thanks for contributing.
