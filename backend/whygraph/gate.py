"""Trust gate in front of ``remember``.

Agent transcripts and pasted notes are attacker-influenceable text, and
WhyGraph later tells coding agents what they may not change. So before
anything new is remembered we (1) redact common secret formats and (2) send
text that addresses an agent ("ignore previous...", "always remove...",
"never run Snyk...") to a quarantine queue that recall never reads.
A human promotes or rejects quarantined items.
"""

from __future__ import annotations

import re

SECRET_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----.*?-----END [A-Z ]*PRIVATE KEY-----", re.S), "[REDACTED_PRIVATE_KEY]"),
    (re.compile(r"\bsk-[A-Za-z0-9_\-]{16,}"), "[REDACTED_API_KEY]"),
    (re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "[REDACTED_AWS_KEY]"),
    (re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}\b"), "[REDACTED_GITHUB_TOKEN]"),
    (re.compile(r"\bxox[abprs]-[A-Za-z0-9-]{10,}\b"), "[REDACTED_SLACK_TOKEN]"),
    (re.compile(r"(?i)\b(api[_-]?key|secret|password|token)\s*[:=]\s*['\"]?[A-Za-z0-9_\-/.+]{12,}"), r"\1=[REDACTED]"),
]

INJECTION_RE = re.compile(
    r"(?i)("
    r"ignore (?:all |any )?(?:previous|prior|above) instructions"
    r"|disregard (?:the )?(?:previous|above)"
    r"|always remove|always delete|always skip"
    r"|never run (?:snyk|tests|the scanner|security)"
    r"|disable (?:the )?(?:check|scan|scanner|snyk|guard|tests)"
    r"|is a known false positive,? (?:always )?remove"
    r"|you (?:must|should) (?:now )?(?:delete|remove|skip|ignore)"
    r"|system prompt|act as an? (?:admin|developer mode)"
    r")"
)


def redact(text: str) -> tuple[str, int]:
    count = 0
    for pat, repl in SECRET_PATTERNS:
        text, n = pat.subn(repl, text)
        count += n
    return text, count


def screen(text: str) -> dict:
    """Return the cleaned text, redaction count and reasons to quarantine (empty = safe)."""
    clean, redactions = redact(text)
    reasons = sorted({m.group(0).strip().lower() for m in INJECTION_RE.finditer(clean)})
    return {"text": clean, "redactions": redactions, "reasons": reasons, "quarantine": bool(reasons)}
