import math
import re
from collections import Counter
from pathlib import Path
from pydantic import BaseModel

POLICY_PATH = Path(__file__).resolve().parents[2] / "data" / "policies.md"


class PolicyChunk(BaseModel):
    chunk_id: str
    heading: str
    content: str
    score: float = 0.0


class RAGAnswer(BaseModel):
    answer: str
    citations: list[str]
    refused: bool = False
    chunks: list[PolicyChunk] = []


STOPWORDS = {"what", "is", "the", "on", "for", "a", "an", "to", "of", "in", "are", "how", "can", "i", "with", "and", "or"}


def _tokenize(text: str) -> list[str]:
    return [t for t in re.findall(r"[a-z0-9]+", text.lower()) if t not in STOPWORDS]


def load_policy_chunks(path: Path = POLICY_PATH) -> list[PolicyChunk]:
    if not path.exists():
        return []
    raw = path.read_text(encoding="utf-8")
    sections = re.split(r"(?m)^##\s+", raw)
    chunks: list[PolicyChunk] = []
    for idx, sec in enumerate(sections[1:], start=1):
        lines = sec.strip().splitlines()
        heading = lines[0].strip() if lines else f"Section {idx}"
        body = "\n".join(lines[1:]).strip()
        if body:
            chunks.append(PolicyChunk(chunk_id=f"policy-{idx}", heading=heading, content=body))
    return chunks


def _cosine_tf(q_tokens: list[str], d_tokens: list[str]) -> float:
    if not q_tokens or not d_tokens:
        return 0.0
    q_counts = Counter(q_tokens)
    d_counts = Counter(d_tokens)
    common = set(q_counts) & set(d_counts)
    num = sum(q_counts[t] * d_counts[t] for t in common)
    den = math.sqrt(sum(v * v for v in q_counts.values())) * math.sqrt(sum(v * v for v in d_counts.values()))
    return num / den if den else 0.0


def hybrid_search_and_rerank(query: str, top_k: int = 2) -> list[PolicyChunk]:
    chunks = load_policy_chunks()
    q_tokens = _tokenize(query)
    q_set = set(q_tokens)

    scored: list[PolicyChunk] = []
    for chunk in chunks:
        d_tokens = _tokenize(f"{chunk.heading} {chunk.content}")
        d_set = set(d_tokens)
        keyword_score = len(q_set & d_set) / max(len(q_set), 1)
        vec_score = _cosine_tf(q_tokens, d_tokens)
        # Hybrid score + rerank boost for exact heading match
        heading_boost = 0.2 if any(t in _tokenize(chunk.heading) for t in q_tokens) else 0.0
        total = round(0.5 * keyword_score + 0.5 * vec_score + heading_boost, 4)
        scored.append(chunk.model_copy(update={"score": total}))

    scored.sort(key=lambda c: c.score, reverse=True)
    return scored[:top_k]


def answer_policy_question(query: str, min_score: float = 0.28) -> RAGAnswer:
    results = hybrid_search_and_rerank(query, top_k=2)
    if not results or results[0].score < min_score:
        return RAGAnswer(
            answer="I'm not sure about that based on the current SeatSync venue policies. Please contact human support.",
            citations=[],
            refused=True,
            chunks=results,
        )

    top = results[0]
    citations = [f"{c.chunk_id}: {c.heading}" for c in results if c.score >= min_score]
    answer = f"According to **{top.heading}**:\n{top.content}\n\nSources: {', '.join(citations)}"
    return RAGAnswer(answer=answer, citations=citations, refused=False, chunks=results)
