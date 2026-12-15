"""Code impact from Entire Graph (the Entire CLI's code-intelligence plugin).

Cognee answers WHY a line exists (decisions, incidents, dead ends). Entire Graph
answers WHAT depends on it: callers, callees, type consumers and co-change
coupling, each with file:line. WhyGraph shows both, so an agent sees the reason
for a fence and its blast radius before it edits.

Runs ``entire graph impact --format json --head`` (cached committed-tree index)
as a subprocess with a fixed argument list and a timeout. If the plugin is not
installed the feature degrades to "unavailable" and nothing else changes.
"""

from __future__ import annotations

import asyncio
import json
import re
import shutil
import time

from .settings import REPO_ROOT

SYMBOL_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_.$]{0,80}$")
TIMEOUT_S = 40


def _entry(e: dict) -> dict | None:
    ep = e.get("endpoint") or {}
    if not ep.get("name"):
        return None
    loc = f"{ep.get('file_path')}:{ep.get('start_line')}" if ep.get("file_path") else "external"
    return {"name": ep.get("name"), "kind": ep.get("kind"), "relation": e.get("relation"), "location": loc}


async def impact(symbol: str, limit: int = 6) -> dict:
    """Blast radius of changing ``symbol``. Never raises: returns {"available": False, ...} on failure."""
    t0 = time.perf_counter()
    if not symbol or not SYMBOL_RE.match(symbol):
        return {"available": False, "reason": "invalid symbol"}
    entire = shutil.which("entire")
    if not entire:
        return {"available": False, "reason": "entire CLI not installed"}
    cmd = [entire, "graph", "impact", "--repo", str(REPO_ROOT), "--symbol", symbol,
           "--format", "json", "--limit", str(int(limit)), "--head"]
    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL, cwd=str(REPO_ROOT)
        )
        out, _ = await asyncio.wait_for(proc.communicate(), timeout=TIMEOUT_S)
        data = json.loads(out.decode("utf-8", "replace") or "{}")
    except (asyncio.TimeoutError, json.JSONDecodeError, OSError) as exc:
        return {"available": False, "reason": type(exc).__name__, "ms": int((time.perf_counter() - t0) * 1000)}
    focus = data.get("focus") or {}
    if not focus:
        return {"available": False, "reason": "symbol not found in Entire Graph index",
                "ms": int((time.perf_counter() - t0) * 1000)}

    def section(name: str) -> list[dict]:
        return [x for x in (_entry(e) for e in (data.get(name) or {}).get("entries", [])) if x]

    return {
        "available": True,
        "tool": "entire graph impact",
        "symbol": focus.get("name"),
        "kind": focus.get("kind"),
        "location": f"{focus.get('file_path')}:{focus.get('start_line')}-{focus.get('end_line')}",
        "callers": section("callers"),
        "callees": section("callees"),
        "types": section("type_consumers"),
        "co_change": section("co_change") or section("cochange"),
        "commit": (data.get("commit") or "")[:12],
        "ms": int((time.perf_counter() - t0) * 1000),
    }


def summarize(imp: dict) -> str:
    if not imp.get("available"):
        return ""
    def names(xs: list[dict]) -> str:
        return ", ".join(f"{x['name']} ({x['location']})" for x in xs[:6]) or "none"
    return (
        f"CODE IMPACT (Entire Graph, commit {imp.get('commit')}): {imp['symbol']} {imp['kind']} at {imp['location']}. "
        f"Callers: {names(imp['callers'])}. Callees: {names(imp['callees'])}. Types: {names(imp['types'])}."
    )
