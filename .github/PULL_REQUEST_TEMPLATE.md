## What and why

<!-- What changed, and WHY. The why is the point of this project: name the decision,
     incident, review or measurement behind the change. -->

## Type of change

- [ ] Bug fix
- [ ] Feature
- [ ] Recall or benchmark change
- [ ] Docs
- [ ] Security hardening

## Checklist

- [ ] `make test` passes, and `cd frontend && npm run build` passes if the UI changed
- [ ] Recall or benchmark changes: `make bench` was run, and the numbers in README.md come from that run (not edited by hand)
- [ ] Benchmark gold answers stay in `bench/questions.yaml` and were not added to any ingested file (`sample_data/memory/`, `docs/decisions/`)
- [ ] New write paths go through the trust gate (`gate.screen`) and the `trusted` dependency
- [ ] No secrets, `.env` contents or real personal data in code, fixtures or sample data
- [ ] `make scan` shows no new high or critical Snyk issues (if you have the Snyk CLI)
- [ ] Docs updated (README.md, docs/api.md, docs/mcp.md, SECURITY.md) where behavior changed

## Entire checkpoint

<!-- If an agent wrote this change with Entire enabled, paste the checkpoint ID so
     reviewers can run `entire checkpoint explain <id>`. -->

Checkpoint:
