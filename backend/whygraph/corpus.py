"""Sample corpus, code maps and safe repository browsing.

Memory documents live under ``sample_data/memory/<dataset>/*.md`` with a YAML
front-matter block (id, title, kind, dataset, date, provenance, code_refs).
``manifest.json`` lists them; real Entire checkpoint excerpts in
``checkpoints_real/`` and WhyGraph's own decision records in ``docs/decisions``
are picked up by directory scan.
"""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

import yaml

from .settings import ACME_DIR, MEMORY_DIR, REPO_ROOT, SAMPLE_DIR

KIND_BY_DATASET = {
    "incidents": "incident",
    "decisions": "decision",
    "reviews": "review",
    "checkpoints_sample": "checkpoint",
    "checkpoints_real": "checkpoint",
    "security": "security",
    "distractors": "document",
    "code": "code",
    "corrections": "correction",
    "build": "build",
    "notes": "document",
}

# Recall never reads quarantined memory.
RECALL_DATASETS = [
    "incidents",
    "decisions",
    "reviews",
    "checkpoints_sample",
    "checkpoints_real",
    "security",
    "distractors",
    "code",
    "corrections",
    "build",
    "notes",
]
BUILD_DATASETS = ["checkpoints_real", "build", "corrections"]

REF_RE = re.compile(
    r"\b(INC-\d{2,4}|ADR-\d{2,4}|PR-\d{2,4}|cp-[0-9a-f]{4,12}|CWE-\d{2,4}|SNYK-[A-Z0-9-]+|F-\d+|[0-9a-f]{12})\b"
)


@dataclass
class Doc:
    ref: str
    title: str
    kind: str
    dataset: str
    date: str = ""
    provenance: str = "sample"
    path: str = ""
    body: str = ""
    code_refs: list[dict] = field(default_factory=list)
    meta: dict = field(default_factory=dict)

    @property
    def ingest_text(self) -> str:
        header = (
            f"[{self.ref}] {self.title}\n"
            f"Type: {self.kind}. Dataset: {self.dataset}. Date: {self.date or 'n/a'}. "
            f"Provenance: {self.provenance}."
        )
        return f"{header}\n\n{self.body.strip()}\n"

    @property
    def content_hash(self) -> str:
        return hashlib.sha256(self.ingest_text.encode("utf-8")).hexdigest()[:16]

    @property
    def outcome(self) -> str:
        m = re.search(r"Outcome\**\s*[:\-]\s*\**\s*([A-Za-z]+)", self.body)
        if m:
            return m.group(1).lower()
        return str(self.meta.get("outcome", "")).lower()

    def snippet(self, n: int = 240) -> str:
        text = re.sub(r"\s+", " ", re.sub(r"^#.*$", "", self.body, flags=re.M)).strip()
        return text[:n] + ("…" if len(text) > n else "")

    def public(self) -> dict:
        return {
            "ref": self.ref,
            "title": self.title,
            "kind": self.kind,
            "dataset": self.dataset,
            "date": self.date,
            "provenance": self.provenance,
            "path": self.path,
        }


def _split_front_matter(text: str) -> tuple[dict, str]:
    if text.startswith("---"):
        parts = text.split("\n---", 1)
        if len(parts) == 2:
            head = parts[0][3:]
            body = parts[1].lstrip("-").lstrip("\n")
            try:
                meta = yaml.safe_load(head) or {}
                if isinstance(meta, dict):
                    return meta, body
            except yaml.YAMLError:
                pass
    return {}, text


def _resolve(path_str: str) -> Path | None:
    for base in (MEMORY_DIR, SAMPLE_DIR, REPO_ROOT):
        p = (base / path_str).resolve()
        if p.is_file() and p.is_relative_to(REPO_ROOT):
            return p
    return None


def _doc_from_file(p: Path, defaults: dict | None = None) -> Doc | None:
    try:
        raw = p.read_text(encoding="utf-8")
    except OSError:
        return None
    meta, body = _split_front_matter(raw)
    meta = {**(defaults or {}), **meta}
    ref = str(meta.get("id") or p.stem)
    dataset = str(meta.get("dataset") or p.parent.name)
    kind = str(meta.get("kind") or KIND_BY_DATASET.get(dataset, "document"))
    if kind == "distractor":
        kind = "document"
    return Doc(
        ref=ref,
        title=str(meta.get("title") or ref),
        kind=kind,
        dataset=dataset,
        date=str(meta.get("date") or ""),
        provenance=str(meta.get("provenance") or "sample"),
        path=str(p.relative_to(REPO_ROOT)),
        body=body,
        code_refs=list(meta.get("code_refs") or []),
        meta=meta,
    )


@lru_cache(maxsize=1)
def _load_all_cached(stamp: float) -> list[Doc]:
    docs: dict[str, Doc] = {}
    manifest = MEMORY_DIR / "manifest.json"
    if manifest.exists():
        try:
            entries = json.loads(manifest.read_text(encoding="utf-8"))
            if isinstance(entries, dict):
                entries = entries.get("docs") or entries.get("documents") or []
        except json.JSONDecodeError:
            entries = []
        for e in entries:
            p = _resolve(str(e.get("path", "")))
            if not p:
                continue
            d = _doc_from_file(p, {k: v for k, v in e.items() if k != "path"})
            if d:
                docs[d.ref] = d
    # Directory scan picks up anything the manifest missed (incl. real checkpoints).
    if MEMORY_DIR.exists():
        for p in sorted(MEMORY_DIR.rglob("*.md")):
            if p.name.lower() == "readme.md":
                continue
            d = _doc_from_file(p)
            if d and d.ref not in docs:
                docs[d.ref] = d
    decisions_dir = REPO_ROOT / "docs" / "decisions"
    if decisions_dir.exists():
        for p in sorted(decisions_dir.glob("*.md")):
            d = _doc_from_file(p, {"dataset": "build", "kind": "build", "provenance": "real"})
            if d and d.ref not in docs:
                docs[d.ref] = d
    return list(docs.values())


def _stamp() -> float:
    latest = 0.0
    for base in (MEMORY_DIR, REPO_ROOT / "docs" / "decisions"):
        if base.exists():
            for p in base.rglob("*"):
                try:
                    latest = max(latest, p.stat().st_mtime)
                except OSError:
                    pass
    return latest


def load_docs() -> list[Doc]:
    return _load_all_cached(_stamp())


def doc_by_ref(ref: str) -> Doc | None:
    ref_l = ref.lower()
    for d in load_docs():
        if d.ref.lower() == ref_l:
            return d
    return None


# ------------------------------------------------------------------ code maps
SYMBOL_PATTERNS = [
    (re.compile(r"^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*(\w+)"), "function"),
    (re.compile(r"^\s*(?:export\s+)?(?:abstract\s+)?class\s+(\w+)"), "class"),
    (re.compile(r"^\s*(?:export\s+)?const\s+(\w+)\s*=\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*=>"), "function"),
    (re.compile(r"^\s*(?:async\s+)?def\s+(\w+)"), "function"),
    (re.compile(r"^\s*class\s+(\w+)\s*[:(]"), "class"),
]
CONST_PATTERN = re.compile(r"^\s*(?:export\s+)?(?:const|let)\s+([A-Z][A-Z0-9_]{2,})\s*(?::[^=]+)?=\s*(.+?);?\s*$")


@dataclass
class Symbol:
    name: str
    kind: str
    start: int
    end: int


def parse_symbols(text: str) -> tuple[list[Symbol], list[tuple[str, str, int]]]:
    lines = text.splitlines()
    syms: list[Symbol] = []
    consts: list[tuple[str, str, int]] = []
    for i, line in enumerate(lines, start=1):
        for pat, kind in SYMBOL_PATTERNS:
            m = pat.match(line)
            if m:
                syms.append(Symbol(m.group(1), kind, i, len(lines)))
                break
        else:
            c = CONST_PATTERN.match(line)
            if c:
                consts.append((c.group(1), c.group(2)[:80], i))
    for a, b in zip(syms, syms[1:]):
        a.end = max(a.start, b.start - 1)
    return syms, consts


def enclosing_symbol(text: str, line: int) -> Symbol | None:
    syms, _ = parse_symbols(text)
    best = None
    for s in syms:
        if s.start <= line <= s.end:
            best = s
    return best


def acme_files() -> list[Path]:
    if not ACME_DIR.exists():
        return []
    return sorted(
        p for p in ACME_DIR.rglob("*") if p.is_file() and p.suffix in {".ts", ".tsx", ".js", ".md", ".json"}
    )


def code_map_docs() -> list[Doc]:
    """One code-map card per source file: symbols, constants and the lines memory points at."""
    refs_by_file: dict[str, list[dict]] = {}
    for d in load_docs():
        for r in d.code_refs:
            f = str(r.get("file", "")).lstrip("./")
            if f:
                refs_by_file.setdefault(f, []).append({**r, "doc": d.ref})
    out: list[Doc] = []
    for p in acme_files():
        if p.suffix not in {".ts", ".tsx", ".js"}:
            continue
        rel = str(p.relative_to(ACME_DIR))
        text = p.read_text(encoding="utf-8")
        syms, consts = parse_symbols(text)
        lines = text.splitlines()
        body = [f"Code map of file {rel} in the acme-pay repository (SAMPLE)."]
        for s in syms:
            body.append(f"- The {s.kind} {s.name} is defined in {rel} at lines {s.start}-{s.end}.")
        for name, value, ln in consts:
            owner = enclosing_symbol(text, ln)
            where = f" inside {owner.name}" if owner else ""
            body.append(f"- Constant {name} = {value} is set in {rel} line {ln}{where}.")
        seen_lines: set[int] = set()
        for r in refs_by_file.get(rel, []):
            try:
                ln = int(r.get("line", 0))
            except (TypeError, ValueError):
                continue
            if ln <= 0 or ln > len(lines) or ln in seen_lines:
                continue
            seen_lines.add(ln)
            owner = enclosing_symbol(text, ln)
            where = f" inside the function {owner.name}" if owner else ""
            body.append(f"- Line {ln} of {rel}{where}: `{lines[ln - 1].strip()[:120]}`")
        out.append(
            Doc(
                ref=f"CODE:{rel}",
                title=f"Code map: {rel}",
                kind="code",
                dataset="code",
                provenance="sample",
                path=str(p.relative_to(REPO_ROOT)),
                body="\n".join(body),
            )
        )
    return out


# ------------------------------------------------------------------ repo browsing
REPOS = {
    "acme-pay": ACME_DIR,
    "whygraph": REPO_ROOT,
}
WHYGRAPH_INCLUDE = ("backend/whygraph", "frontend/src", "docs", "README.md", "bench")
ALLOWED_SUFFIXES = {".ts", ".tsx", ".js", ".py", ".md", ".json", ".css", ".yaml", ".yml", ".toml"}
MAX_FILE_BYTES = 200_000


def _repo_root(repo: str) -> Path:
    if repo not in REPOS:
        raise ValueError("unknown repo")
    return REPOS[repo]


def list_repo(repo: str) -> list[Path]:
    root = _repo_root(repo)
    if not root.exists():
        return []
    if repo == "whygraph":
        files: list[Path] = []
        for inc in WHYGRAPH_INCLUDE:
            base = root / inc
            if base.is_file():
                files.append(base)
            elif base.is_dir():
                files.extend(p for p in base.rglob("*") if p.is_file())
    else:
        files = [p for p in root.rglob("*") if p.is_file()]
    safe = []
    for p in files:
        rel_parts = p.relative_to(root).parts
        if any(part.startswith(".") or part in {"node_modules", "dist", "__pycache__"} for part in rel_parts):
            continue
        if p.suffix not in ALLOWED_SUFFIXES or p.stat().st_size > MAX_FILE_BYTES:
            continue
        safe.append(p)
    return sorted(safe)


def safe_repo_path(repo: str, rel: str) -> Path:
    """Resolve a user-supplied path inside an allowlisted repo, or raise ValueError."""
    root = _repo_root(repo).resolve()
    if not rel or len(rel) > 300 or "\x00" in rel:
        raise ValueError("invalid path")
    candidate = (root / rel).resolve()
    if not candidate.is_relative_to(root):
        raise ValueError("path escapes repository")
    allowed = {p.resolve() for p in list_repo(repo)}
    if candidate not in allowed:
        raise ValueError("file not available")
    return candidate


LANG_BY_SUFFIX = {
    ".ts": "typescript",
    ".tsx": "tsx",
    ".js": "javascript",
    ".py": "python",
    ".md": "markdown",
    ".json": "json",
    ".css": "css",
    ".yaml": "yaml",
    ".yml": "yaml",
    ".toml": "toml",
}


def annotations_for(repo: str, rel: str) -> list[dict]:
    if repo != "acme-pay":
        return []
    out = []
    for d in load_docs():
        for r in d.code_refs:
            if str(r.get("file", "")).lstrip("./") == rel:
                try:
                    line = int(r.get("line", 0))
                except (TypeError, ValueError):
                    continue
                if line > 0:
                    out.append(
                        {
                            "line": line,
                            "kind": d.kind,
                            "label": f"{d.ref}: {r.get('label') or r.get('symbol') or d.title}",
                            "ref": d.ref,
                        }
                    )
    out.sort(key=lambda a: a["line"])
    return out


def extract_refs(text: str) -> list[str]:
    seen: list[str] = []
    for m in REF_RE.finditer(text or ""):
        r = m.group(1)
        if r not in seen:
            seen.append(r)
    return seen
