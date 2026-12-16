"""WhyGraph's own small metadata store (never answer content).

Holds the ingest registry (doc ref -> Cognee dataset/data id/content hash),
tombstones for forgotten docs, correction facts and their SUPERSEDES links,
the quarantine queue, the memory audit log and the last benchmark run.
Everything is plain JSON under ``.memory/meta`` written atomically.
"""

from __future__ import annotations

import json
import os
import tempfile
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .settings import META_DIR

_lock = threading.RLock()


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _path(name: str) -> Path:
    return META_DIR / name


def _read(name: str, default: Any) -> Any:
    p = _path(name)
    if not p.exists():
        return default
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return default


def _write(name: str, data: Any) -> None:
    p = _path(name)
    p.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=str(p.parent), prefix=".tmp-", suffix=".json")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(data, fh, indent=1, ensure_ascii=False)
        os.replace(tmp, p)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


# ---------------------------------------------------------------- registry
def registry() -> dict[str, dict]:
    with _lock:
        return _read("registry.json", {})


def register(ref: str, entry: dict) -> None:
    with _lock:
        reg = _read("registry.json", {})
        reg[ref] = entry
        _write("registry.json", reg)


def unregister(ref: str) -> dict | None:
    with _lock:
        reg = _read("registry.json", {})
        entry = reg.pop(ref, None)
        _write("registry.json", reg)
        return entry


# ---------------------------------------------------------------- tombstones
def tombstones() -> dict[str, dict]:
    with _lock:
        return _read("tombstones.json", {})


def add_tombstone(ref: str, content_hash: str | None) -> None:
    with _lock:
        t = _read("tombstones.json", {})
        t[ref] = {"hash": content_hash, "ts": now_iso()}
        _write("tombstones.json", t)


# ---------------------------------------------------------------- corrections
def corrections() -> list[dict]:
    with _lock:
        return _read("corrections.json", [])


def add_correction(fact: dict) -> dict:
    with _lock:
        facts = _read("corrections.json", [])
        fact = dict(fact)
        # Unique, never reused: a forgotten fact's id stays tombstoned forever.
        fact["id"] = f"F-{int(time.time()) % 1_000_000}"
        fact.setdefault("created_at", now_iso())
        facts.append(fact)
        _write("corrections.json", facts)
        return fact


def remove_correction(fact_id: str) -> None:
    with _lock:
        facts = [f for f in _read("corrections.json", []) if f.get("id") != fact_id]
        _write("corrections.json", facts)


# ---------------------------------------------------------------- quarantine
def quarantine() -> list[dict]:
    with _lock:
        return _read("quarantine.json", [])


def add_quarantine(item: dict) -> dict:
    with _lock:
        items = _read("quarantine.json", [])
        item = dict(item)
        item["id"] = f"Q-{len(items) + 1}"
        item.setdefault("ts", now_iso())
        items.append(item)
        _write("quarantine.json", items)
        return item


def pop_quarantine(item_id: str) -> dict | None:
    with _lock:
        items = _read("quarantine.json", [])
        found = next((i for i in items if i.get("id") == item_id), None)
        if found:
            items = [i for i in items if i.get("id") != item_id]
            _write("quarantine.json", items)
        return found


# ---------------------------------------------------------------- events
def log_event(op: str, summary: str, detail: str | None = None) -> dict:
    event = {"ts": now_iso(), "op": op, "summary": summary[:300]}
    if detail:
        event["detail"] = detail[:1200]
    with _lock:
        p = _path("events.jsonl")
        p.parent.mkdir(parents=True, exist_ok=True)
        with p.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(event, ensure_ascii=False) + "\n")
    return event


def events(limit: int = 200) -> list[dict]:
    p = _path("events.jsonl")
    if not p.exists():
        return []
    with _lock:
        lines = p.read_text(encoding="utf-8").splitlines()[-limit:]
    out = []
    for line in reversed(lines):
        try:
            out.append(json.loads(line))
        except json.JSONDecodeError:
            continue
    return out


# ---------------------------------------------------------------- bench + flags
def save_bench(result: dict) -> None:
    with _lock:
        _write("bench_last.json", result)


def last_bench() -> dict | None:
    with _lock:
        return _read("bench_last.json", None)


def get_flag(name: str, default: Any = None) -> Any:
    with _lock:
        return _read("flags.json", {}).get(name, default)


def set_flag(name: str, value: Any) -> None:
    with _lock:
        flags = _read("flags.json", {})
        flags[name] = value
        _write("flags.json", flags)
