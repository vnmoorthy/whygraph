# WhyGraph: 3-minute stage storyboard

Deck: `deck/index.html`. Press **N** for speaker notes and **F** for fullscreen. The app runs at http://localhost:5173 in a second window. Practise switching between them with Cmd+Tab.

**Preflight:**
- `/api/health` shows `seeded: true` and `llm_configured: true`.
- The Benchmark tab has a stored run.
- `retry.ts` is open with the mode switch on **Graph**.

**Rule for the talk:** name a sponsor on every beat. The judges include the sponsors.

| Time | Screen | Sponsor on screen | What you say | What you do |
|---|---|---|---|---|
| 0:00 to 0:12 | **Slide 1**, Title | "Built on Cognee · Entire · Snyk · Novita AI · MCP" chips | "git blame tells you *who*. WhyGraph tells you *why*. It's memory for AI-written code, built on **Cognee** and **Entire**, scanned by **Snyk**, and running on **Novita** models." | |
| 0:12 to 0:30 | **Slide 2**, Problem | | "Agents write most new code now. Six months later nobody knows why a line exists, so the next agent 'simplifies' it. In our sample repo an agent deleted one retry loop, and 1,312 customers were charged twice." | → |
| 0:30 to 0:42 | **Slide 3**, Insight | **Entire** checkpoints, **Snyk** findings | "The *why* already exists. It's in **Entire** checkpoints (the prompts and reasoning behind every agent commit), in incidents, ADRs, and **Snyk** findings. Dead ends live *only* in Entire transcripts. WhyGraph puts all of it in one **Cognee** knowledge graph." | Switch to the app |
| 0:42 to 1:15 | **Live: Why?** | Top bar: **Cognee** node count, **Novita** model, **Entire** checkpoints | "I click line 42. **Cognee** recalls the graph, then WhyGraph walks two hops: `retryCharge` → **Entire** checkpoint cp-5a10 → ADR-007 → incident INC-214. The answer: keep it. Removal was tried in cp-7f3e and reverted, and changes need Ledger on-call sign-off. The model writing this is an open model on **Novita**. Every claim is cited, and this is the exact memory path." | Click line 42 and press **W**. Hover the path, then open the Memory Trace (`cognee.recall · GRAPH_COMPLETION`). |
| 1:15 to 1:35 | **Live: it learns** | Trace shows `cognee.remember` + `cognee.improve` | "Memory has to learn. I correct it: the gateway timeout is 5 seconds since December 1st. That's **Cognee** `remember` plus `improve`, a new fact that supersedes ADR-007." | Click **Correct this**, type the correction, submit. |
| 1:35 to 1:55 | **Live: fresh start** | New session id | "A brand-new session with no context. I ask about the timeout again: *was 3 seconds until December 1st, now 5*. **Cognee** memory survived the fresh start." | Click **New session**, then ask *"What is the gateway timeout in retryCharge?"* |
| 1:55 to 2:15 | **Live: agent guard** | Red **STOP** with an **Entire** checkpoint badge | "This is what Claude Code sees over MCP before it edits. STOP: **Entire** checkpoint cp-7f3e shows this was already tried and reverted. Failed code never reaches git; only Entire remembers it." | Open **Check** and click **Simulate agent edit**. |
| 2:15 to 2:30 | **Slide 7**, Proof | **Cognee** graph vs **Cognee** vector | "Measured, not claimed. Ten gold questions, same model, same prompt. No memory: **2**. Vector RAG: **6**. **Cognee** graph memory: **9**, and **4 of 4** on multi-hop where vector gets 1. Two independent runs gave the same numbers." | Switch back to the deck |
| 2:30 to 2:45 | **Slide 8**, Built with **Entire** | `entire checkpoint explain` | "We built it with **Entire**. Our agent ran that benchmark and switched the default from vector to graph, and that **Entire** checkpoint is now in WhyGraph's own memory. Ask it why it uses graph recall and it cites its own checkpoint." | (Optional) run `entire checkpoint explain 01M9Y190N94JWVHMD79SZBDS0C` |
| 2:45 to 2:55 | **Slide 9**, Trust | **Snyk** scan result | "Secured with **Snyk**: Snyk Code and Open Source scans of this repo, plus a trust gate that quarantines poisoned checkpoints before **Cognee** ever remembers them." | |
| 2:55 to 3:00 | **Slide 10**, Close | All four sponsors | "**Cognee** for memory, **Entire** for provenance, **Snyk** for security, **Novita** for open-model inference. *Blame tells you who. WhyGraph tells you why.*" | |

## If something goes wrong
- **The model is slow:** keep talking over the recall trace, which shows every Cognee call as it happens.
- **The API is down:** show slide 7's measured numbers, then restart with `make api`.
- **No time for the correction:** click *New session* and ask about line 42 again. That still proves the memory survived a fresh start.

## Sponsor checklist for the video and the judges
- [ ] **Cognee**: top-bar node count, `cognee.recall` / `remember` / `improve` / `forget` visible in the Memory Trace, and the Memory tab graph.
- [ ] **Entire**: the "Entire checkpoint" badges, the STOP evidence, the Build story tab, and `entire checkpoint explain` in a terminal.
- [ ] **Snyk**: the slide 9 scan result and security-memory (Snyk finding) nodes in the graph.
- [ ] **Novita**: the model name in the top bar and footer (`novita/...`) once the account has credit.

For the 10-minute table version, see `docs/demo-script.md`.
