"""Ingest the sample corpus into Cognee.

    python -m whygraph.seed            # ingest anything not yet in memory
    python -m whygraph.seed --reset    # forget everything, re-ingest (tombstones respected)
    python -m whygraph.seed --hard     # delete .memory entirely, then ingest

Ingestion is idempotent: each doc is keyed by ref + content hash in the
registry, and tombstoned (forgotten) refs are never re-ingested.
"""

from __future__ import annotations

import argparse
import asyncio
import shutil
import sys
import time

from .settings import DATA_DIR, REPO_ROOT

ORDER = [
    "decisions",
    "incidents",
    "reviews",
    "checkpoints_sample",
    "checkpoints_real",
    "security",
    "distractors",
    "code",
    "build",
]


async def seed_all(reset: bool = False, datasets: list[str] | None = None, log=print) -> dict:
    from . import memory, store
    from .corpus import code_map_docs, load_docs

    import cognee

    if reset:
        log("forgetting all memory…")
        try:
            await cognee.forget(everything=True)
        except Exception as exc:  # noqa: BLE001 - empty store
            log(f"  (forget everything: {type(exc).__name__})")
        for ref in list(store.registry()):
            store.unregister(ref)
    docs = load_docs() + code_map_docs()
    reg = store.registry()
    tomb = store.tombstones()
    by_ds: dict[str, list] = {}
    for d in docs:
        if d.ref in tomb or (d.ref in reg and reg[d.ref].get("hash") == d.content_hash):
            continue
        by_ds.setdefault(d.dataset, []).append(d)
    order = [ds for ds in ORDER if ds in by_ds] + [ds for ds in by_ds if ds not in ORDER]
    if datasets:
        order = [ds for ds in order if ds in datasets]
    t_all = time.perf_counter()
    done = {}
    for ds in order:
        batch = by_ds[ds]
        t0 = time.perf_counter()
        log(f"remember {len(batch):>2} doc(s) -> {ds} …")
        ids = await memory.remember_docs(batch, ds)
        done[ds] = len(batch)
        log(f"   ok in {time.perf_counter() - t0:.1f}s ({len(ids)}/{len(batch)} ids mapped)")
    counts = await memory.counts()
    store.set_flag("seeded", {"at": store.now_iso(), "datasets": done, "nodes": counts["nodes"], "edges": counts["edges"]})
    log(f"seeded in {time.perf_counter() - t_all:.1f}s: {counts['nodes']} nodes, {counts['edges']} edges")
    return {"datasets": done, **counts}


def main() -> None:
    ap = argparse.ArgumentParser(description="Seed WhyGraph memory with the sample corpus")
    ap.add_argument("--reset", action="store_true", help="forget everything first (tombstones kept)")
    ap.add_argument("--hard", action="store_true", help="delete the .memory directory first")
    ap.add_argument("--dataset", action="append", help="only seed these datasets")
    args = ap.parse_args()
    if args.hard:
        protected = {REPO_ROOT, REPO_ROOT / "backend", REPO_ROOT / "frontend", REPO_ROOT / "sample_data", REPO_ROOT / "docs"}
        if (not DATA_DIR.is_relative_to(REPO_ROOT) or DATA_DIR in protected
                or any(DATA_DIR == p or p.is_relative_to(DATA_DIR) for p in protected)
                or not DATA_DIR.name.startswith(".")):
            sys.exit(f"refusing to delete {DATA_DIR}: --hard only wipes a dedicated hidden data dir such as .memory")
        shutil.rmtree(DATA_DIR, ignore_errors=True)
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        (DATA_DIR / "meta").mkdir(parents=True, exist_ok=True)
    asyncio.run(seed_all(reset=args.reset, datasets=args.dataset))


if __name__ == "__main__":
    main()
