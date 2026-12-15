"""Runtime configuration for WhyGraph.

Import this module BEFORE importing ``cognee`` anywhere. Cognee reads its LLM,
embedding and storage configuration from environment variables at import time,
so this module loads ``.env`` and maps the selected provider onto Cognee's
variables first.

Provider selection order: ``WHYGRAPH_PROVIDER`` (novita | openai | ollama) if
set, otherwise the first key found (NOVITA_API_KEY, then OPENAI_API_KEY),
otherwise local Ollama.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(REPO_ROOT / ".env", override=False)

DATA_DIR = Path(os.getenv("WG_DATA_DIR", str(REPO_ROOT / ".memory"))).resolve()
META_DIR = DATA_DIR / "meta"
SAMPLE_DIR = REPO_ROOT / "sample_data"
MEMORY_DIR = SAMPLE_DIR / "memory"
ACME_DIR = SAMPLE_DIR / "acme-pay"
BENCH_FILE = REPO_ROOT / "bench" / "questions.yaml"

HOST = os.getenv("WG_HOST", "127.0.0.1")
PORT = int(os.getenv("WG_PORT", "8787"))
ALLOWED_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "WG_ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if o.strip()
]
# Optional shared secret for mutating endpoints (MCP / CLI clients send X-WG-Token).
ADMIN_TOKEN = os.getenv("WG_ADMIN_TOKEN", "")

NOVITA_BASE_URL = os.getenv("NOVITA_BASE_URL", "https://api.novita.ai/openai/v1")
OLLAMA_HOST = os.getenv("OLLAMA_HOST_URL", "http://localhost:11434")

# Benchmark arm (b) uses a fixed k, chosen before the first run and shown in the UI.
VECTOR_TOP_K = 5
GRAPH_TOP_K = 12


@dataclass(frozen=True)
class Provider:
    name: str
    chat_model: str
    base_url: str | None
    api_key: str
    embedding_model: str
    embedding_dims: int

    @property
    def label(self) -> str:
        return f"{self.name}/{self.chat_model}"


def _pick_provider() -> Provider:
    forced = os.getenv("WHYGRAPH_PROVIDER", "").strip().lower()
    novita_key = os.getenv("NOVITA_API_KEY", "").strip()
    openai_key = os.getenv("OPENAI_API_KEY", "").strip()
    if forced == "novita" or (not forced and novita_key):
        return Provider(
            name="novita",
            chat_model=os.getenv("NOVITA_MODEL", "deepseek/deepseek-v3.2"),
            base_url=NOVITA_BASE_URL,
            api_key=novita_key,
            embedding_model=os.getenv("NOVITA_EMBEDDING_MODEL", "baai/bge-m3"),
            embedding_dims=int(os.getenv("NOVITA_EMBEDDING_DIMENSIONS", "1024")),
        )
    if forced == "openai" or (not forced and openai_key):
        return Provider(
            name="openai",
            chat_model=os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
            base_url=None,
            api_key=openai_key,
            embedding_model=os.getenv("OPENAI_EMBEDDING_MODEL", "text-embedding-3-small"),
            embedding_dims=int(os.getenv("OPENAI_EMBEDDING_DIMENSIONS", "1536")),
        )
    return Provider(
        name="ollama",
        chat_model=os.getenv("OLLAMA_MODEL", "llama3.1:8b"),
        base_url=f"{OLLAMA_HOST}/v1",
        api_key="ollama",
        embedding_model=os.getenv("OLLAMA_EMBEDDING_MODEL", "nomic-embed-text:latest"),
        embedding_dims=int(os.getenv("OLLAMA_EMBEDDING_DIMENSIONS", "768")),
    )


PROVIDER = _pick_provider()


def _apply_cognee_env(p: Provider) -> None:
    env = os.environ
    # Single-tenant local mode: one shared graph so multi-hop recall can cross datasets.
    env.setdefault("ENABLE_BACKEND_ACCESS_CONTROL", "false")
    env.setdefault("COGNEE_SKIP_CONNECTION_TEST", "true")
    env.setdefault("TELEMETRY_DISABLED", "1")
    if p.name == "novita":
        env["LLM_PROVIDER"] = "custom"
        env["LLM_MODEL"] = f"openai/{p.chat_model}"
        env["LLM_ENDPOINT"] = p.base_url or ""
        env["LLM_API_KEY"] = p.api_key
        env["EMBEDDING_PROVIDER"] = "openai"
        env["EMBEDDING_MODEL"] = f"openai/{p.embedding_model}"
        env["EMBEDDING_ENDPOINT"] = p.base_url or ""
        env["EMBEDDING_API_KEY"] = p.api_key
        env["EMBEDDING_DIMENSIONS"] = str(p.embedding_dims)
    elif p.name == "openai":
        env["LLM_PROVIDER"] = "openai"
        env["LLM_MODEL"] = f"openai/{p.chat_model}"
        env["LLM_API_KEY"] = p.api_key
        env["EMBEDDING_PROVIDER"] = "openai"
        env["EMBEDDING_MODEL"] = f"openai/{p.embedding_model}"
        env["EMBEDDING_API_KEY"] = p.api_key
        env["EMBEDDING_DIMENSIONS"] = str(p.embedding_dims)
    else:
        env["LLM_PROVIDER"] = "ollama"
        env["LLM_MODEL"] = p.chat_model
        env["LLM_ENDPOINT"] = OLLAMA_HOST
        env["LLM_API_KEY"] = "ollama"
        env["EMBEDDING_PROVIDER"] = "ollama"
        env["EMBEDDING_MODEL"] = p.embedding_model
        env["EMBEDDING_ENDPOINT"] = f"{OLLAMA_HOST}/api/embed"
        env["EMBEDDING_DIMENSIONS"] = str(p.embedding_dims)
        env.setdefault("HUGGINGFACE_TOKENIZER", "nomic-ai/nomic-embed-text-v1.5")


_apply_cognee_env(PROVIDER)
DATA_DIR.mkdir(parents=True, exist_ok=True)
META_DIR.mkdir(parents=True, exist_ok=True)
