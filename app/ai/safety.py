import re
from dataclasses import dataclass

INJECTION_PATTERNS = [
    r"ignore\s+(all\s+)?previous\s+instructions",
    r"system\s+prompt",
    r"you\s+are\s+now\s+dan",
    r"reveal\s+your\s+(api\s+)?key",
    r"drop\s+table",
]


@dataclass
class SafetyCheckResult:
    safe: bool
    reason: str | None = None


def check_prompt_injection(user_input: str) -> SafetyCheckResult:
    lowered = user_input.lower()
    for pattern in INJECTION_PATTERNS:
        if re.search(pattern, lowered):
            return SafetyCheckResult(safe=False, reason="Potential prompt injection detected.")
    return SafetyCheckResult(safe=True)


def redact_pii(text: str) -> str:
    """Redact email addresses and credit-card-like numbers from logs/traces."""
    text = re.sub(r"[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+", "[EMAIL_REDACTED]", text)
    text = re.sub(r"\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b", "[CARD_REDACTED]", text)
    return text
