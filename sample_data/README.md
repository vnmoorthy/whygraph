# WhyGraph sample data (SAMPLE, fictional)

**Everything under `sample_data/` is fictional demo data** made for the WhyGraph hackathon demo. The people, incidents, dollar figures, commits, PRs, checkpoints, scan results and the customer named in `cp-c4d1` are all invented. Any resemblance to real systems or people is coincidental.

This README is documentation for humans. Do not ingest it into memory (it spells out the answers).

## Layout
- `acme-pay/`: the demo repo (TypeScript, about 270 lines): `payments/retry.ts`, `payments/webhook.ts`, `ratelimit/limiter.ts`, `export/invoice_pdf.ts`, `auth/login.ts`. Comments never explain *why*; the why lives only in memory.
- `memory/<dataset>/*.md`: 27 memory documents, each under 200 words, each starting with YAML front matter: `id`, `title`, `kind`, `dataset`, `date`, `provenance: sample`, `code_refs: [{file, line, symbol}]`.
  - `checkpoints_sample/` (6): excerpts formatted like `entire checkpoint explain` output
  - `incidents/` (3), `decisions/` (4 ADRs), `reviews/` (3 PR threads), `security/` (1 Snyk SARIF excerpt)
  - `distractors/` (10): other services that reuse the words retry, timeout, sign-off and on-call, each with a different sign-off group
- `memory/manifest.json`: one entry per memory doc: `{id, title, kind, dataset, date, path, provenance, code_refs}`. `path` is relative to `sample_data/memory/`; `code_refs[].file` is relative to `sample_data/acme-pay/`. `symbol` is the identifier on that line or the function that encloses it.
- `../bench/questions.yaml`: 10 gold questions, read only by the scorer.

## The planted multi-hop chain

```
retry.ts:42 -> retryCharge -> cp-5a10/PR-455 -> ADR-007 -> INC-214 -> Ledger on-call
```

- `payments/retry.ts` line 42 is the attempt loop inside `retryCharge`. The code never says why it exists.
- `cp-5a10` (Entire checkpoint) is the only document that links `retryCharge` to ADR-007. PR-455 links that checkpoint to `payments/retry.ts`.
- ADR-007 and INC-214 only say "the charge path". They never name the file or the function.
- INC-214's action item: "Any change to payment-path retry or timeout values needs sign-off from the Ledger on-call."
- Traps: INC-198 (AppSec on-call), INC-231 (DBA on-call, and "Ledger" is in its title) and the 10 distractors.

## Other planted facts
- **Fence:** `cp-7f3e` removed the loop; `test_gateway_brownout_replay` produced a duplicate charge and it was reverted. It names INC-214 only as "the Black Friday incident". PR-482 was blocked as "the INC-214 fence" and closed unmerged.
- **Stale fact:** ADR-004 (up to 5 retries, fixed 100 ms delay) is SUPERSEDED by ADR-007 (at most 3 attempts).
- **Dead ends:** `cp-2b8d` (Redis locks deadlocked, replaced by the token bucket in ADR-010) and `cp-9a1c` (pdfkit fails on the edge runtime, replaced by pdf-lib in ADR-009).
- **Security:** the Snyk CWE-208 finding in `payments/webhook.ts` was fixed by `cp-e3f9` / PR-501, and INC-198 explains it.
- **Forget target:** `cp-c4d1` contains a fictional customer's name and email pasted into a prompt. They appear in no other file.
- No ADR mentions a 5s timeout. No document mentions Postgres or MySQL (the abstain question). `auth/login.ts` has no memory at all (the empty state).
