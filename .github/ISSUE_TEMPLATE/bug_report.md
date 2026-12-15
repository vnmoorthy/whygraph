---
name: Bug report
about: Something in WhyGraph is broken or wrong
title: "bug: "
labels: bug
---

<!-- Security problems: do NOT file them here. Follow SECURITY.md instead. -->
<!-- Never paste API keys, .env contents or personal data into an issue. -->

## What happened

<!-- What you did, what you expected, what you got. -->

## Steps to reproduce

1.
2.
3.

## Recall mode and request

- Mode: Off / Vector / Graph
- Endpoint or UI view (for example `POST /api/why`, Fence Guard):
- Question, file and line, or diff:

## Memory Trace

<!-- Paste the Memory Trace drawer contents (verb, dataset, query, node ids, model, ms).
     It tells us whether recall, the closure or the LLM step misbehaved. -->

```text

```

## Environment

- Output of `curl -s http://127.0.0.1:8787/api/health` (it contains no secrets):
- OS:
- Python version (`.venv/bin/python --version`):
- Node version (`node --version`):
- Provider: Novita AI / OpenAI, and model:
- Commit (`git rev-parse --short HEAD`):

## Logs

<!-- API log lines around the failure, with any secrets removed. -->

```text

```
