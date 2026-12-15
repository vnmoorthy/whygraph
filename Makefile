# WhyGraph: git blame tells you who. WhyGraph tells you why.
# Run `make` or `make help` to list targets.

SHELL          := /bin/bash
.DEFAULT_GOAL  := help

ROOT           := $(abspath $(dir $(lastword $(MAKEFILE_LIST))))
VENV           := $(ROOT)/.venv
PY             := $(VENV)/bin/python
PYTHON_VERSION ?= 3.12
API_HOST       ?= 127.0.0.1
API_PORT       ?= 8787
API_URL        ?= http://$(API_HOST):$(API_PORT)
SNYK_REQS      := $(ROOT)/.snyk-requirements.txt

.PHONY: help setup setup-backend setup-frontend seed reseed api web dev mcp bench test scan clean-memory

help: ## Show this help
	@awk 'BEGIN {FS = ":.*## "; printf "\nWhyGraph make targets\n\n"} /^[a-zA-Z_-]+:.*## / {printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)
	@printf "\nQuickstart: cp .env.example .env (add NOVITA_API_KEY) && make setup seed dev\n\n"

setup: setup-backend setup-frontend ## Create .venv with uv, install backend deps from backend/pyproject.toml, npm ci in frontend/
	@test -f $(ROOT)/.env || echo "Next: cp .env.example .env and set NOVITA_API_KEY (or OPENAI_API_KEY)."

setup-backend:
	@command -v uv >/dev/null 2>&1 || { echo "uv is required: https://docs.astral.sh/uv/getting-started/installation/"; exit 1; }
	@test -x $(PY) || uv venv $(VENV) --python $(PYTHON_VERSION)
	uv pip install --python $(PY) -r backend/pyproject.toml
	uv pip install --python $(PY) "pytest>=8" "pytest-asyncio>=0.23"

setup-frontend:
	@command -v npm >/dev/null 2>&1 || { echo "Node.js 20+ and npm are required"; exit 1; }
	cd frontend && npm ci

seed: ## Ingest sample_data/ into Cognee (idempotent; forgotten refs stay forgotten)
	cd backend && $(PY) -m whygraph.seed

reseed: ## Delete .memory/ and re-ingest everything (tombstones and corrections are deleted too)
	cd backend && $(PY) -m whygraph.seed --hard

api: ## Run the API on 127.0.0.1:8787 (OpenAPI docs at /api/docs)
	cd backend && $(PY) -m uvicorn whygraph.api:app --host $(API_HOST) --port $(API_PORT)

web: ## Run the Vite dev server on http://localhost:5173 (proxies /api to the API)
	cd frontend && npm run dev

dev: ## Run the API and the web UI together (Ctrl-C stops both)
	@echo "API -> $(API_URL)    UI -> http://localhost:5173"
	@trap 'kill 0' INT TERM; \
	(cd backend && $(PY) -m uvicorn whygraph.api:app --host $(API_HOST) --port $(API_PORT)) & \
	(cd frontend && npm run dev) & \
	wait

mcp: ## Run the read-only MCP server on stdio (your MCP client normally starts it)
	cd backend && $(PY) -m whygraph.mcp_server

bench: ## Run the three-arm benchmark (POST /api/bench/run) against the running API; slow
	@token="$${WG_ADMIN_TOKEN:-$$(sed -n 's/^WG_ADMIN_TOKEN=//p' $(ROOT)/.env 2>/dev/null | tail -n 1)}"; \
	echo "POST $(API_URL)/api/bench/run (this makes 3 x n LLM calls) ..."; \
	curl -fsS --max-time 900 -X POST "$(API_URL)/api/bench/run" \
	  -H "content-type: application/json" $${token:+-H "x-wg-token: $$token"} \
	| $(PY) -c 'import json,sys; d=json.load(sys.stdin); print("n = %s | model = %s | ran_at = %s" % (d["n"], d.get("model"), d["ran_at"])); [print("%7s  hits %s/%s   multi-hop %s/%s   median %s ms" % (a, d["summary"][a]["hits"], d["n"], d["summary"][a]["multihop_hits"], d["summary"][a]["multihop_total"], d["summary"][a]["median_ms"])) for a in d["arms"]]'
	@echo "Full results: GET $(API_URL)/api/bench/last (saved in .memory/meta/bench_last.json)"

test: ## Run backend tests with pytest
	@cd backend && $(PY) -m pytest -q; status=$$?; \
	if [ $$status -eq 5 ]; then echo "pytest: no tests collected"; exit 0; fi; exit $$status

scan: ## Snyk Open Source (npm + Python) and Snyk Code; needs the Snyk CLI and `snyk auth`
	@command -v snyk >/dev/null 2>&1 || { echo "Snyk CLI not found: npm install -g snyk && snyk auth"; exit 1; }
	@rc=0; \
	echo "== Snyk Open Source: frontend (package-lock.json) =="; \
	(cd frontend && snyk test) || rc=1; \
	echo "== Snyk Open Source: backend (dependencies resolved from .venv) =="; \
	uv pip freeze --python $(PY) --exclude-editable > $(SNYK_REQS) && \
	  (snyk test --file=$(notdir $(SNYK_REQS)) --package-manager=pip --command=$(PY) --project-name=whygraph-backend || rc=1); \
	rm -f $(SNYK_REQS); \
	echo "== Snyk Code (SAST) =="; \
	snyk code test || rc=1; \
	exit $$rc

clean-memory: ## Delete local memory in .memory/ after confirmation (run `make seed` afterwards)
	@read -r -p "Delete $(ROOT)/.memory (Cognee stores, corrections, tombstones, audit log, benchmark)? [y/N] " ans; \
	if [ "$$ans" = "y" ] || [ "$$ans" = "Y" ]; then rm -rf "$(ROOT)/.memory" && echo "Deleted .memory/. Run 'make seed' to rebuild."; else echo "Kept .memory/."; fi; \
	echo "Note: a custom WG_DATA_DIR outside the repo is never touched by this target."
