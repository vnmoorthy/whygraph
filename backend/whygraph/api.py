"""WhyGraph HTTP API (FastAPI). Run: ``uvicorn whygraph.api:app --host 127.0.0.1 --port 8787``.

This process is the single owner of the Cognee stores. The web UI, the MCP
server and the CLI are HTTP clients.
"""

from __future__ import annotations

import asyncio
import hmac
import logging
import uuid
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from . import engine, gate, memory, store
from .corpus import annotations_for, doc_by_ref, list_repo, LANG_BY_SUFFIX, REPOS, safe_repo_path, load_docs
from .settings import ADMIN_TOKEN, ALLOWED_HOSTS, ALLOWED_ORIGINS, DATA_DIR, LLM_CONFIGURED, PROVIDER, REPO_ROOT, VECTOR_TOP_K

log = logging.getLogger("whygraph")
app = FastAPI(title="WhyGraph", version="1.0.0", docs_url="/api/docs", redoc_url=None, openapi_url="/api/openapi.json")
app.add_middleware(TrustedHostMiddleware, allowed_hosts=ALLOWED_HOSTS + ["testserver"])
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["content-type", "x-wg-token"],
    allow_credentials=False,
)

LOOPBACK = {"127.0.0.1", "::1", "localhost", "testclient"}
Mode = Literal["off", "vector", "graph"]
# Default recall arm for API / MCP / CLI clients that do not pick one. Chosen by
# measurement (bench/results/run-1.json, gpt-4.1-mini, n=10): graph 9/10 hits and 4/4
# multi-hop, vector 6/10 and 1/4, off 2/10 and 0/4. Graph costs more: median 4192 ms
# against 2668 ms, and about 3.5x the context tokens. Vector stays available as an
# explicit opt-in. See docs/decisions/0001-graph-recall-over-vector.md (ADR-WG-001).
DEFAULT_MODE: Mode = "graph"
_reseed_task: asyncio.Task | None = None
_bench_lock = asyncio.Lock()


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RuntimeError)
async def runtime_error_handler(_: Request, exc: RuntimeError):
    log.warning("runtime error: %s", exc)
    return JSONResponse(status_code=502, content={"detail": str(exc)[:300]})


@app.exception_handler(Exception)
async def unhandled_error_handler(_: Request, exc: Exception):
    log.exception("unhandled error")
    return JSONResponse(status_code=500, content={"detail": f"internal error ({type(exc).__name__})"})


def trusted(request: Request) -> None:
    """Mutating endpoints: loopback callers only, same-origin browsers, optional shared token."""
    host = request.client.host if request.client else ""
    if host not in LOOPBACK:
        raise HTTPException(status_code=403, detail="WhyGraph only accepts local callers")
    origin = request.headers.get("origin")
    if origin and origin not in ALLOWED_ORIGINS:
        raise HTTPException(status_code=403, detail="origin not allowed")
    if ADMIN_TOKEN:
        token = request.headers.get("x-wg-token", "")
        if not origin and not hmac.compare_digest(token, ADMIN_TOKEN):
            raise HTTPException(status_code=401, detail="missing or invalid X-WG-Token")


def require_llm() -> None:
    """Answers need a cloud LLM. WhyGraph never silently falls back to a weaker model."""
    if not LLM_CONFIGURED:
        raise HTTPException(
            status_code=503,
            detail="No LLM provider configured. Add NOVITA_API_KEY (or OPENAI_API_KEY) to .env and restart the API.",
        )


# ------------------------------------------------------------------ models
class WhyReq(BaseModel):
    repo: Literal["acme-pay", "whygraph"] = "acme-pay"
    file: str = Field(min_length=1, max_length=300)
    line: int = Field(ge=1, le=100_000)
    line_end: int | None = Field(default=None, ge=1, le=100_000)
    question: str | None = Field(default=None, max_length=2000)
    session_id: str = Field(default="", max_length=64)
    mode: Mode = DEFAULT_MODE
    memory: bool | None = None  # v1 compatibility: false == mode "off"


class AskReq(BaseModel):
    question: str = Field(min_length=2, max_length=2000)
    session_id: str = Field(default="", max_length=64)
    mode: Mode = DEFAULT_MODE
    memory: bool | None = None
    scope: Literal["repo", "build"] = "repo"


class CheckReq(BaseModel):
    input: str = Field(min_length=3, max_length=20_000)
    kind: Literal["plan", "diff"] = "plan"
    session_id: str = Field(default="", max_length=64)


class FeedbackReq(BaseModel):
    session_id: str = Field(default="", max_length=64)
    question: str = Field(default="", max_length=2000)
    answer: str = Field(default="", max_length=8000)
    rating: Literal["up", "down"]
    correction: str | None = Field(default=None, max_length=2000)


class CorrectReq(BaseModel):
    session_id: str = Field(default="", max_length=64)
    question: str = Field(default="", max_length=2000)
    answer: str = Field(default="", max_length=8000)
    correction: str = Field(min_length=3, max_length=2000)


class ForgetReq(BaseModel):
    ref: str = Field(min_length=2, max_length=64, pattern=r"^[A-Za-z0-9:._/-]+$")


class IngestReq(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    text: str = Field(min_length=10, max_length=20_000)
    source: Literal["checkpoint", "note", "incident", "decision"] = "note"


def _rel(path) -> str:
    """Repo-relative path for display (never leak local usernames)."""
    try:
        return str(path.relative_to(REPO_ROOT))
    except ValueError:
        return path.name


def _mode(mode: str, mem: bool | None) -> str:
    return "off" if mem is False else mode


# ------------------------------------------------------------------ status
@app.get("/api/health")
async def health():
    c = await memory.counts()
    seeded = store.get_flag("seeded")
    return {
        "ok": True,
        "llm_configured": LLM_CONFIGURED,
        "provider": {"llm": PROVIDER.label, "embedding": f"{PROVIDER.name}/{PROVIDER.embedding_model}"},
        "model": PROVIDER.label,
        "memory": c,
        "checkpoints": sum(1 for d in load_docs() if d.kind == "checkpoint"),
        "seeded": bool(seeded),
        "seeded_at": (seeded or {}).get("at"),
        "data_dir": _rel(DATA_DIR),
        "vector_top_k": VECTOR_TOP_K,
        "reseeding": bool(_reseed_task and not _reseed_task.done()),
    }


@app.get("/healthz")
async def healthz():
    return await health()


@app.post("/api/session/new", dependencies=[Depends(trusted)])
async def new_session():
    sid = uuid.uuid4().hex[:12]
    store.log_event("recall", f"new session {sid}", "short-term context cleared; long-term memory persists")
    return {"session_id": sid}


# ------------------------------------------------------------------ repo
@app.get("/api/repo/tree")
async def repo_tree(repo: Literal["acme-pay", "whygraph"] = "acme-pay"):
    root = REPOS[repo]
    files = []
    for p in list_repo(repo):
        rel = str(p.relative_to(root))
        try:
            n = sum(1 for _ in p.open(encoding="utf-8"))
        except (OSError, UnicodeDecodeError):
            continue
        files.append({"path": rel, "lines": n, "memories": len(annotations_for(repo, rel))})
    return {"repo": repo, "files": files}


@app.get("/api/repo/file")
async def repo_file(path: str = Query(min_length=1, max_length=300),
                    repo: Literal["acme-pay", "whygraph"] = "acme-pay"):
    try:
        p = safe_repo_path(repo, path)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {
        "repo": repo,
        "path": path,
        "language": LANG_BY_SUFFIX.get(p.suffix, "text"),
        "content": p.read_text(encoding="utf-8"),
        "annotations": annotations_for(repo, path),
    }


# ------------------------------------------------------------------ answers
@app.post("/api/why", dependencies=[Depends(require_llm)])
async def why(req: WhyReq):
    try:
        return await engine.why(req.repo, req.file, req.line, req.line_end, req.question,
                                _mode(req.mode, req.memory), req.session_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/ask", dependencies=[Depends(require_llm)])
async def ask(req: AskReq):
    res = await engine.answer(req.question, mode=_mode(req.mode, req.memory), scope=req.scope,
                              session_id=req.session_id)
    res["question"] = req.question
    store.log_event("recall", f"ask [{res['mode']}/{req.scope}]: {req.question[:80]}",
                    f"{len(res['citations'])} citation(s)")
    return res


@app.post("/api/check", dependencies=[Depends(require_llm)])
async def check(req: CheckReq):
    return await engine.check(req.input, req.kind, req.session_id)


@app.post("/api/plan-check", dependencies=[Depends(require_llm)])
async def plan_check(req: CheckReq):  # v1 alias
    return await engine.check(req.input, "plan", req.session_id)


@app.post("/api/guard", dependencies=[Depends(require_llm)])
async def guard(req: CheckReq):  # v1 alias
    return await engine.check(req.input, "diff", req.session_id)


# ------------------------------------------------------------------ learning
@app.post("/api/feedback", dependencies=[Depends(trusted), Depends(require_llm)])
async def feedback(req: FeedbackReq):
    if req.correction:
        res = await engine.correct(req.session_id, req.question, req.answer, req.correction)
        return {"ok": True, "event": res["event"], "fact": res["fact"]}
    event = store.log_event("improve", f"feedback {req.rating} on: {req.question[:80]}", req.answer[:200])
    return {"ok": True, "event": event}


@app.post("/api/correct", dependencies=[Depends(trusted), Depends(require_llm)])
async def correct(req: CorrectReq):
    screened = gate.screen(req.correction)
    if screened["quarantine"]:  # a "correction" that addresses an agent is not a fact
        item = store.add_quarantine({"title": f"Correction: {req.question[:80]}", "text": screened["text"],
                                     "reason": "; ".join(screened["reasons"]), "source": "correction"})
        store.log_event("remember", "QUARANTINED correction", item["reason"])
        return {"ok": False, "quarantined": True, "item": item, "trace": []}
    return await engine.correct(req.session_id, req.question, req.answer, screened["text"])


@app.post("/api/forget", dependencies=[Depends(trusted), Depends(require_llm)])
async def forget(req: ForgetReq):
    if req.ref not in store.registry():
        raise HTTPException(status_code=404, detail=f"{req.ref} is not in memory")
    return await engine.forget(req.ref)


# ------------------------------------------------------------------ memory views
@app.get("/api/memory/graph")
async def memory_graph():
    return await memory.graph_snapshot()


@app.get("/api/memory/sources")
async def memory_sources():
    reg = store.registry()
    tomb = store.tombstones()
    by_ds: dict[str, list] = {}
    for d in load_docs():
        if d.ref not in reg and d.ref not in tomb:
            continue
        by_ds.setdefault(d.dataset, []).append({**d.public(), "forgotten": d.ref in tomb})
    for ref, entry in reg.items():
        if entry.get("dataset") in {"corrections", "notes", "quarantine"}:
            by_ds.setdefault(entry["dataset"], []).append({
                "ref": ref, "title": entry.get("title", ref), "kind": entry.get("kind", "document"),
                "provenance": entry.get("provenance", "real"), "forgotten": False,
            })
    return {"datasets": [{"name": k, "docs": v} for k, v in sorted(by_ds.items())]}


@app.get("/api/memory/events")
async def memory_events(limit: int = Query(default=120, ge=1, le=500)):
    return store.events(limit)


@app.post("/api/memory/reseed", dependencies=[Depends(trusted), Depends(require_llm)])
async def reseed():
    global _reseed_task
    if _reseed_task and not _reseed_task.done():
        return {"ok": True, "started": False, "detail": "already running"}
    from .seed import seed_all

    _reseed_task = asyncio.create_task(seed_all(reset=False, log=lambda m: log.info(m)))
    return {"ok": True, "started": True}


@app.get("/api/impact")
async def code_impact(symbol: str = Query(min_length=1, max_length=80, pattern=r"^[A-Za-z_][A-Za-z0-9_.$]*$")):
    """Blast radius of a symbol from Entire Graph (callers, callees, types, co-change)."""
    from . import codegraph

    return await codegraph.impact(symbol)


@app.get("/api/checkpoints")
async def checkpoints():
    return {"checkpoints": engine.checkpoints()}


# ------------------------------------------------------------------ benchmark
@app.post("/api/bench/run", dependencies=[Depends(trusted), Depends(require_llm)])
async def bench_run():
    if _bench_lock.locked():
        raise HTTPException(status_code=409, detail="benchmark already running")
    async with _bench_lock:
        return await engine.bench_run()


@app.get("/api/bench/last")
async def bench_last():
    last = store.last_bench()
    if not last:
        raise HTTPException(status_code=404, detail="benchmark has not been run yet")
    return last


# ------------------------------------------------------------------ trust gate
@app.post("/api/ingest", dependencies=[Depends(trusted), Depends(require_llm)])
async def ingest(req: IngestReq):
    s = gate.screen(req.text)
    if s["quarantine"]:
        item = store.add_quarantine({"title": req.title, "text": s["text"], "reason": "; ".join(s["reasons"]),
                                     "source": req.source})
        store.log_event("remember", f"QUARANTINED '{req.title}'", item["reason"])
        return {"ok": True, "quarantined": True, "item": item, "redactions": s["redactions"]}
    ref = f"NOTE-{uuid.uuid4().hex[:6]}"
    dataset = "checkpoints_real" if req.source == "checkpoint" else "notes"
    await memory.remember_text(ref, req.title, s["text"], dataset, memory.kind_for_dataset(dataset), provenance="real")
    return {"ok": True, "quarantined": False, "ref": ref, "dataset": dataset, "redactions": s["redactions"]}


@app.get("/api/quarantine")
async def quarantine_list():
    return {"items": store.quarantine()}


@app.post("/api/quarantine/{item_id}/{action}", dependencies=[Depends(trusted), Depends(require_llm)])
async def quarantine_action(item_id: str, action: Literal["promote", "reject"]):
    if len(item_id) > 16:
        raise HTTPException(status_code=400, detail="bad id")
    item = store.pop_quarantine(item_id)
    if not item:
        raise HTTPException(status_code=404, detail="no such quarantined item")
    if action == "reject":
        store.log_event("forget", f"rejected quarantined '{item['title']}'")
        return {"ok": True, "action": "rejected"}
    ref = f"NOTE-{uuid.uuid4().hex[:6]}"
    await memory.remember_text(ref, item["title"], item["text"], "notes", "document", provenance="real")
    return {"ok": True, "action": "promoted", "ref": ref}


@app.get("/api/doc/{ref}")
async def get_doc(ref: str):
    if len(ref) > 64:
        raise HTTPException(status_code=400, detail="bad ref")
    d = doc_by_ref(ref)
    if not d:
        raise HTTPException(status_code=404, detail="unknown ref")
    return {**d.public(), "body": d.body, "outcome": d.outcome}
