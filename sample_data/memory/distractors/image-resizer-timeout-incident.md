---
id: IMG-PM-41
title: "Image resizer timeout incident"
kind: distractor
dataset: distractors
date: "2025-08-12"
provenance: sample
code_refs: []
---
> SAMPLE: fictional postmortem for another service (image-resizer).

# IMG-PM-41: Image resizer timeout incident

**Owner:** Kwame (Media)

The image resizer had a 2s timeout and clients retried immediately, up to 3 times. During a cold-start spike the retries tripled load and thumbnails failed for 35 minutes.

**Fix:** an 8s timeout for originals over 10 MB, and client retries with backoff.

Resizer config changes need sign-off from the Media on-call.
