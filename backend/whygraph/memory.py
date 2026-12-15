"""The only module that talks to Cognee.

One process (the API) owns the Cognee stores under ``.memory/`` (SQLite for
relational state, LanceDB for vectors, Kuzu for the graph). Writes are
serialised with an asyncio lock; MCP and CLI clients go through HTTP.
"""

from __future__ import annotations

import asyncio
import re
import time
import uuid
from pathlib import Path
from typing import Any, Iterable

from . import settings  # noqa: F401  (must configure env before cognee import)
from . import store
from .corpus import KIND_BY_DATASET, Doc, load_docs
from .settings import DATA_DIR, GRAPH_TOP_K, VECTOR_TOP_K

import cognee  # noqa: E402
from cognee import SearchType  # noqa: E402

cognee.config.system_root_directory(str(DATA_DIR / "system"))
cognee.config.data_root_directory(str(DATA_DIR / "data"))

_write_lock = asyncio.Lock()
_graph_cache: dict[str, Any] = {"ts": 0.0, "data": None}
UUID_RE = re.compile(r"\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b")


def _invalidate() -> None:
    _graph_cache["ts"] = 0.0


# ------------------------------------------------------------------ datasets
async def dataset_names() -> dict[str, str]:
    """name -> dataset id (as str) for datasets that exist in Cognee."""
    try:
        dss = await cognee.datasets.list_datasets()
    except Exception:  # noqa: BLE001 - empty store raises in some versions
        return {}
    out = {}
    for d in dss or []:
        name = getattr(d, "name", None) or (d.get("name") if isinstance(d, dict) else None)
        did = getattr(d, "id", None) or (d.get("id") if isinstance(d, dict) else None)
        if name:
            out[str(name)] = str(did)
    return out


async def existing(datasets: Iterable[str]) -> list[str]:
    names = await dataset_names()
    return [d for d in datasets if d in names]


async def _data_items(dataset: str) -> list[Any]:
    names = await dataset_names()
    did = names.get(dataset)
    if not did:
        return []
    try:
        return list(await cognee.datasets.list_data(uuid.UUID(did)) or [])
    except Exception:  # noqa: BLE001
        return []


def _item_text(item: Any) -> str:
    loc = str(getattr(item, "raw_data_location", "") or "")
    if loc.startswith("file://"):
        loc = loc[len("file://") :]
    try:
        return Path(loc).read_text(encoding="utf-8") if loc else ""
    except OSError:
        return ""


async def _map_ids(dataset: str, docs: list[Doc]) -> dict[str, str]:
    items = await _data_items(dataset)
    by_text: dict[str, str] = {}
    for it in items:
        txt = _item_text(it).strip()
        if txt:
            by_text[txt] = str(getattr(it, "id", ""))
    out = {}
    for d in docs:
        did = by_text.get(d.ingest_text.strip())
        if not did:  # fall back to a header match
            head = d.ingest_text.strip().splitlines()[0]
            did = next((v for k, v in by_text.items() if k.startswith(head)), None)
        if did:
            out[d.ref] = did
    return out


# ------------------------------------------------------------------ remember
async def remember_docs(docs: list[Doc], dataset: str) -> dict[str, str]:
    tomb = store.tombstones()
    docs = [d for d in docs if d.ref not in tomb]
    if not docs:
        return {}
    texts = [d.ingest_text for d in docs]
    t0 = time.perf_counter()
    async with _write_lock:
        await cognee.remember(texts if len(texts) > 1 else texts[0], dataset_name=dataset, self_improvement=False)
    ids = await _map_ids(dataset, docs)
    for d in docs:
        store.register(
            d.ref,
            {
                "dataset": dataset,
                "data_id": ids.get(d.ref),
                "hash": d.content_hash,
                "title": d.title,
                "kind": d.kind,
                "provenance": d.provenance,
            },
        )
    _invalidate()
    store.log_event(
        "remember",
        f"remembered {len(docs)} doc(s) into '{dataset}'",
        f"{', '.join(d.ref for d in docs)} in {time.perf_counter() - t0:.1f}s",
    )
    return ids


async def remember_text(ref: str, title: str, text: str, dataset: str, kind: str, provenance: str = "real") -> str | None:
    doc = Doc(ref=ref, title=title, kind=kind, dataset=dataset, provenance=provenance, body=text)
    ids = await remember_docs([doc], dataset)
    return ids.get(ref)


# ------------------------------------------------------------------ recall
def _entry_text(e: Any) -> str:
    if isinstance(e, str):
        return e
    if isinstance(e, dict):
        for k in ("text", "context", "content", "answer"):
            if e.get(k):
                return str(e[k])
        return str(e)
    for attr in ("text", "context", "content"):
        v = getattr(e, attr, None)
        if v:
            return v if isinstance(v, str) else str(v)
    raw = getattr(e, "raw", None)
    if isinstance(raw, dict):
        for k in ("text", "context", "content"):
            if raw.get(k):
                return str(raw[k])
    if raw:
        return str(raw)
    return str(e)


def _entry_ids(e: Any) -> list[str]:
    ids: list[str] = []
    used = getattr(e, "used_graph_element_ids", None)
    if isinstance(used, (list, tuple, set)):
        ids.extend(str(x) for x in used)
    elif isinstance(used, dict):
        for v in used.values():
            if isinstance(v, (list, tuple, set)):
                ids.extend(str(x) for x in v)
    for attr in ("structured", "raw", "metadata"):
        v = getattr(e, attr, None)
        if v:
            ids.extend(UUID_RE.findall(str(v)))
    return list(dict.fromkeys(ids))


async def recall_context(query: str, mode: str, datasets: list[str]) -> dict:
    """Return the retrieved memory context for one arm: 'vector' or 'graph'."""
    ds = await existing(datasets)
    if not ds:
        return {"text": "", "node_ids": [], "ms": 0, "datasets": [], "entries": 0}
    t0 = time.perf_counter()
    if mode == "vector":
        res = await cognee.recall(
            query, query_type=SearchType.CHUNKS, datasets=ds, top_k=VECTOR_TOP_K, auto_route=False
        )
    else:
        res = await cognee.recall(
            query,
            query_type=SearchType.GRAPH_COMPLETION,
            datasets=ds,
            top_k=GRAPH_TOP_K,
            auto_route=False,
            only_context=True,
        )
    ms = int((time.perf_counter() - t0) * 1000)
    entries = list(res or [])
    texts = [t for t in (_entry_text(e) for e in entries) if t and t.strip()]
    node_ids: list[str] = []
    for e in entries:
        node_ids.extend(_entry_ids(e))
    return {
        "text": "\n\n".join(texts)[:24000],
        "node_ids": list(dict.fromkeys(node_ids)),
        "ms": ms,
        "datasets": ds,
        "entries": len(entries),
    }


async def recall_doc_text(ref: str) -> str | None:
    """Read one remembered document back out of Cognee (never from disk), or None if forgotten."""
    entry = store.registry().get(ref)
    if not entry or ref in store.tombstones():
        return None
    try:
        res = await cognee.recall(
            f"[{ref}] {entry.get('title', '')}",
            query_type=SearchType.CHUNKS,
            datasets=[entry["dataset"]],
            top_k=3,
            auto_route=False,
        )
    except Exception:  # noqa: BLE001
        return None
    for e in res or []:
        t = _entry_text(e)
        if f"[{ref}]".lower() in t.lower():
            return t
    return None


# ------------------------------------------------------------------ improve / forget
async def improve(dataset: str, session_ids: list[str] | None = None) -> int:
    t0 = time.perf_counter()
    names = await dataset_names()
    if dataset not in names:
        return 0
    async with _write_lock:
        try:
            await asyncio.wait_for(cognee.improve(dataset=dataset, session_ids=session_ids), timeout=90)
        except Exception as exc:  # noqa: BLE001 - improve is best-effort enrichment
            store.log_event("improve", f"improve on '{dataset}' did not finish", repr(exc)[:300])
            return int((time.perf_counter() - t0) * 1000)
    _invalidate()
    ms = int((time.perf_counter() - t0) * 1000)
    store.log_event("improve", f"improved '{dataset}' from feedback", f"{ms} ms")
    return ms


async def forget_ref(ref: str) -> dict:
    entry = store.registry().get(ref)
    if not entry:
        raise KeyError(ref)
    dataset = entry["dataset"]
    data_id = entry.get("data_id")
    t0 = time.perf_counter()
    async with _write_lock:
        if data_id:
            await cognee.forget(data_id=uuid.UUID(data_id), dataset=dataset)
        else:  # no item id recorded: rebuild the dataset without this doc
            await cognee.forget(dataset=dataset)
    store.add_tombstone(ref, entry.get("hash"))
    store.unregister(ref)
    if ref.startswith("F-"):  # a forgotten correction must stop superseding anything
        store.remove_correction(ref)
    if not data_id:
        rest = [d for d in load_docs() if d.dataset == dataset and d.ref != ref]
        if rest:
            await remember_docs(rest, dataset)
    _invalidate()
    ms = int((time.perf_counter() - t0) * 1000)
    store.log_event("forget", f"forgot {ref} from '{dataset}'", f"data_id={data_id} in {ms} ms")
    return {"dataset": dataset, "data_id": data_id, "ms": ms}


# ------------------------------------------------------------------ graph
REF_TYPES = [
    (re.compile(r"^inc-\d+", re.I), "incident"),
    (re.compile(r"^adr-\d+", re.I), "decision"),
    (re.compile(r"^(pr-\d+|pr #?\d+)", re.I), "review"),
    (re.compile(r"^(cp-[0-9a-f]{4,12}|checkpoint)", re.I), "checkpoint"),
    (re.compile(r"(cwe-\d+|snyk)", re.I), "security"),
    (re.compile(r"^f-\d+", re.I), "correction"),
    (re.compile(r"(\.(ts|tsx|js|py)\b|/)", re.I), "code"),
]


def _norm_node(raw: Any) -> tuple[str, dict]:
    if isinstance(raw, (list, tuple)) and len(raw) >= 2:
        return str(raw[0]), dict(raw[1] or {})
    if isinstance(raw, dict):
        return str(raw.get("id")), raw
    return str(raw), {}


def _norm_edge(raw: Any) -> tuple[str, str, str]:
    if isinstance(raw, (list, tuple)) and len(raw) >= 3:
        return str(raw[0]), str(raw[1]), str(raw[2])
    if isinstance(raw, dict):
        return (
            str(raw.get("source") or raw.get("source_node_id")),
            str(raw.get("target") or raw.get("target_node_id")),
            str(raw.get("relationship_name") or raw.get("label") or ""),
        )
    return "", "", ""


async def graph_snapshot(force: bool = False) -> dict:
    """Whole memory graph collapsed for display: chunks fold into their documents."""
    if not force and _graph_cache["data"] is not None and time.time() - _graph_cache["ts"] < 8:
        return _graph_cache["data"]
    try:
        from cognee.infrastructure.databases.graph import get_graph_engine

        engine = await get_graph_engine()
        raw_nodes, raw_edges = await engine.get_graph_data()
    except Exception:  # noqa: BLE001 - empty store
        raw_nodes, raw_edges = [], []

    reg = store.registry()
    by_data_id = {v.get("data_id"): (ref, v) for ref, v in reg.items() if v.get("data_id")}
    props: dict[str, dict] = {}
    for rn in raw_nodes:
        nid, p = _norm_node(rn)
        props[nid] = p

    chunk_to_doc: dict[str, str] = {}
    entity_type_of: dict[str, str] = {}
    edges_raw = [_norm_edge(e) for e in raw_edges]
    for s, t, rel in edges_raw:
        ps, pt = props.get(s, {}), props.get(t, {})
        if ps.get("type") == "DocumentChunk" and "Document" in str(pt.get("type", "")):
            chunk_to_doc[s] = t
        if rel == "is_a" and pt.get("type") == "EntityType":
            entity_type_of[s] = str(pt.get("name", "")).lower()

    nodes: dict[str, dict] = {}

    def node_for(nid: str) -> str | None:
        nid = chunk_to_doc.get(nid, nid)
        p = props.get(nid)
        if p is None:
            return None
        ptype = str(p.get("type", ""))
        if ptype in {"DocumentChunk", "TextSummary", "EntityType", "NodeSet"}:
            return None
        if nid not in nodes:
            name = str(p.get("name") or p.get("text") or nid)[:80]
            if "Document" in ptype:
                ref, entry = by_data_id.get(nid, (None, None))
                label = ref or name
                ntype = (entry or {}).get("kind") or "document"
                dataset = (entry or {}).get("dataset")
            else:
                label = name
                ntype = "concept"
                for pat, t in REF_TYPES:
                    if pat.search(name):
                        ntype = t
                        break
                if ntype == "concept" and entity_type_of.get(nid) in {"person", "people"}:
                    ntype = "person"
                dataset = None
            nodes[nid] = {"id": nid, "label": label, "type": ntype, "dataset": dataset}
        return nid

    edges: dict[tuple[str, str, str], dict] = {}
    for s, t, rel in edges_raw:
        a, b = node_for(s), node_for(t)
        if a and b and a != b:
            key = (a, b, rel)
            if key not in edges:
                edges[key] = {"source": a, "target": b, "label": rel}

    degree: dict[str, int] = {}
    for e in edges.values():
        degree[e["source"]] = degree.get(e["source"], 0) + 1
        degree[e["target"]] = degree.get(e["target"], 0) + 1
    for n in nodes.values():
        n["weight"] = degree.get(n["id"], 0)
    if len(nodes) > 400:
        keep = set(sorted(nodes, key=lambda k: -degree.get(k, 0))[:400])
        nodes = {k: v for k, v in nodes.items() if k in keep}
        edges = {k: v for k, v in edges.items() if v["source"] in keep and v["target"] in keep}

    data = {"nodes": list(nodes.values()), "edges": list(edges.values())}
    _graph_cache.update(ts=time.time(), data=data)
    return data


async def subgraph_for(context: str, refs: list[str], node_ids: list[str], limit: int = 30) -> dict:
    """The memory behind one answer: the cited memories first, then the entities that link them."""
    g = await graph_snapshot()
    nodes = {n["id"]: n for n in g["nodes"]}
    adj: dict[str, set[str]] = {}
    for e in g["edges"]:
        adj.setdefault(e["source"], set()).add(e["target"])
        adj.setdefault(e["target"], set()).add(e["source"])
    refs_l = [r.lower() for r in refs]
    ctx = (context or "").lower()
    # 1) cited memories (documents and the ID entities that name them)
    primary = [nid for nid, n in nodes.items()
               if any(r == str(n["label"]).lower() or r in str(n["label"]).lower() for r in refs_l)]
    # 2) nodes Cognee itself reported as used
    used = [nid for nid in node_ids if nid in nodes and nid not in primary]
    # 3) typed (non-concept) entities named in the context that touch a primary node
    prim_set = set(primary)
    bridges = [nid for nid, n in nodes.items()
               if nid not in prim_set and n["type"] != "concept" and len(str(n["label"])) >= 5
               and str(n["label"]).lower() in ctx and adj.get(nid, set()) & prim_set]
    highlight = list(dict.fromkeys(primary + used[:4] + bridges))[:14]
    keep = set(highlight)
    for nid in list(highlight):  # one hop of context so the path reads as a graph
        for nb in sorted(adj.get(nid, set()), key=lambda x: -nodes.get(x, {}).get("weight", 0))[:2]:
            if len(keep) >= limit:
                break
            keep.add(nb)
    sub_nodes = [nodes[k] for k in keep if k in nodes]
    sub_edges = [e for e in g["edges"] if e["source"] in keep and e["target"] in keep]
    return {"nodes": sub_nodes, "edges": sub_edges, "highlight": highlight}


async def counts() -> dict:
    g = await graph_snapshot()
    reg = store.registry()
    per: dict[str, int] = {}
    for v in reg.values():
        per[v["dataset"]] = per.get(v["dataset"], 0) + 1
    return {
        "nodes": len(g["nodes"]),
        "edges": len(g["edges"]),
        "datasets": [{"name": k, "docs": v} for k, v in sorted(per.items())],
    }


def kind_for_dataset(dataset: str) -> str:
    return KIND_BY_DATASET.get(dataset, "document")
