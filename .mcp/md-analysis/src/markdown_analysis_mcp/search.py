"""Section search engine supporting exact, keyword, and hybrid (exact + BM25) modes."""

from __future__ import annotations

import base64
import json
import math
import re

from markdown_analysis_mcp.models import DocumentRecord, SectionRecord
from markdown_analysis_mcp.token_budget import estimate_json_tokens

_ASCII_TOKEN_RE = re.compile(r"[a-z0-9][a-z0-9_.-]*[a-z0-9]|[a-z0-9]+")
_CJK_RUN_RE = re.compile(r"[\u3040-\u30ff\u3400-\u9fff]+")


def tokenize(text: str) -> list[str]:
    """Tokenize mixed English/Japanese text into lowercase words and CJK bigrams."""
    lowered = text.lower()
    words = _ASCII_TOKEN_RE.findall(lowered)
    cjk_tokens: list[str] = []
    for run in _CJK_RUN_RE.findall(lowered):
        if len(run) == 1:
            cjk_tokens.append(run)
        else:
            cjk_tokens.extend(run[i : i + 2] for i in range(len(run) - 1))
    return words + cjk_tokens


def _bm25_scores(corpus: list[list[str]], query_tokens: list[str]) -> list[float]:
    if not corpus or not query_tokens:
        return [0.0] * len(corpus)
    # Deterministic BM25 with non-negative Lucene IDF (k1=1.5, b=0.75) so small/single-section
    # corpora and common terms never collapse to zero or invert ranking.
    k1 = 1.5
    b = 0.75
    n_docs = len(corpus)
    doc_lens = [len(doc) for doc in corpus]
    avgdl = sum(doc_lens) / n_docs if n_docs else 1.0
    doc_freqs: dict[str, int] = {}
    for doc in corpus:
        for token in set(doc):
            doc_freqs[token] = doc_freqs.get(token, 0) + 1

    idf: dict[str, float] = {}
    for term in set(query_tokens):
        df = doc_freqs.get(term, 0)
        idf[term] = math.log((n_docs - df + 0.5) / (df + 0.5) + 1.0)

    results: list[float] = []
    for doc, dl in zip(corpus, doc_lens, strict=True):
        counts: dict[str, int] = {}
        for tok in doc:
            counts[tok] = counts.get(tok, 0) + 1
        score = 0.0
        for term in query_tokens:
            tf = counts.get(term, 0)
            if tf == 0:
                continue
            denom = tf + k1 * (1.0 - b + b * dl / avgdl)
            score += idf[term] * (tf * (k1 + 1.0)) / denom
        results.append(max(0.0, score))
    return results


def _encode_cursor(offset: int) -> str:
    payload = json.dumps({"o": offset}, separators=(",", ":")).encode("utf-8")
    return base64.urlsafe_b64encode(payload).decode("ascii")


def _decode_cursor(cursor: str | None) -> int:
    if cursor is None or cursor == "":
        return 0
    try:
        decoded = json.loads(base64.urlsafe_b64decode(cursor.encode("ascii")).decode("utf-8"))
        if not isinstance(decoded, dict) or "o" not in decoded:
            raise ValueError("Invalid cursor")
        offset = int(decoded["o"])
    except (ValueError, KeyError, TypeError, UnicodeError) as exc:
        raise ValueError("Invalid cursor") from exc
    if offset < 0:
        raise ValueError("Invalid cursor")
    return offset


def _excerpt(section: SectionRecord, query: str, limit: int) -> str:
    text = section.content.strip()
    if len(text) <= limit:
        return text
    idx = text.casefold().find(query.strip().casefold()) if query.strip() else -1
    if idx == -1:
        return text[: max(0, limit - 1)] + "…"
    start = max(0, idx - limit // 3)
    end = min(len(text), start + limit)
    snippet = text[start:end]
    if start > 0:
        snippet = "…" + snippet
    if end < len(text):
        snippet = snippet + "…"
    return snippet


def search_sections(
    docs: list[DocumentRecord],
    query: str,
    *,
    mode: str = "hybrid",
    max_results: int = 10,
    max_tokens: int = 1500,
    include_content: bool = False,
    output_mode: str = "compact",
    cursor: str | None = None,
) -> dict[str, object]:
    """Rank sections across documents and paginate within the JSON token budget."""
    clean_query = query.strip()
    if not clean_query:
        return {"status": "error", "error": "query must not be empty"}
    if mode not in {"exact", "keyword", "hybrid"}:
        return {"status": "error", "error": "mode must be exact, keyword, or hybrid"}
    if output_mode not in {"compact", "standard", "full"}:
        return {"status": "error", "error": "output_mode must be compact, standard, or full"}
    try:
        offset = _decode_cursor(cursor)
    except ValueError:
        return {"status": "error", "error": "Invalid cursor"}

    all_sections: list[SectionRecord] = [sec for doc in docs for sec in doc.sections]
    if not all_sections:
        return {
            "status": "ok",
            "query": clean_query,
            "total_matches": 0,
            "returned_matches": 0,
            "truncated": False,
            "results": [],
            "next_cursor": None,
        }

    q_lower = clean_query.casefold()
    q_tokens = tokenize(clean_query)
    q_token_set = set(q_tokens)
    raw_corpus = [tokenize(sec.search_text) for sec in all_sections]
    corpus = [toks or ["__empty__"] for toks in raw_corpus]
    bm25 = _bm25_scores(corpus, q_tokens) if mode in {"keyword", "hybrid"} else [0.0] * len(all_sections)
    max_bm25 = max(bm25) if bm25 else 0.0

    scored: list[tuple[float, SectionRecord]] = []
    for sec, sec_toks, raw_bm25 in zip(all_sections, raw_corpus, bm25, strict=True):
        haystack = sec.search_text.casefold()
        has_exact = q_lower in haystack
        has_heading_exact = q_lower in sec.heading.casefold()
        has_req_exact = any(q_lower == rid.casefold() for rid in sec.requirement_ids)
        has_file_exact = q_lower in sec.file_path.casefold()

        if mode == "exact":
            if not has_exact:
                continue
            if has_req_exact or has_heading_exact:
                score = 1.0
            elif has_file_exact:
                score = 0.9
            else:
                score = 0.8
        elif mode == "keyword":
            if not q_token_set:
                continue
            sec_tokens = set(sec_toks)
            overlap = sum(1 for t in q_token_set if t in sec_tokens) / max(1, len(q_token_set))
            if overlap <= 0:
                continue
            norm_bm25 = (raw_bm25 / max_bm25) if max_bm25 > 0 else 0.0
            score = 0.6 * norm_bm25 + 0.4 * overlap
        else:  # hybrid
            norm_bm25 = (raw_bm25 / max_bm25) if max_bm25 > 0 else 0.0
            boost = 0.0
            if has_req_exact:
                boost = 0.6
            elif has_heading_exact:
                boost = 0.45
            elif has_file_exact:
                boost = 0.35
            elif has_exact:
                boost = 0.25
            raw_score = norm_bm25 * 0.65 + boost
            if raw_score <= 0 and not has_exact:
                continue
            score = min(1.0, round(raw_score, 4))

        scored.append((round(score, 4), sec))

    scored.sort(key=lambda item: (-item[0], item[1].file_path, item[1].start_line))
    total_matches = len(scored)
    candidates = scored[offset : offset + max_results]

    excerpt_limit = {"compact": 180, "standard": 400, "full": 900}[output_mode]
    want_content = include_content or output_mode == "full"

    results: list[dict[str, object]] = []
    truncated = False
    consumed = 0

    for score, sec in candidates:
        item: dict[str, object] = {
            "file": sec.file_path,
            "section_id": sec.section_id,
            "heading": sec.heading,
            "level": sec.level,
            "start_line": sec.start_line,
            "end_line": sec.end_line,
            "score": score,
        }
        if output_mode in {"standard", "full"} and sec.requirement_ids:
            item["requirement_ids"] = list(sec.requirement_ids)
        if want_content:
            item["excerpt"] = _excerpt(sec, clean_query, excerpt_limit)

        probe = {
            "status": "ok",
            "query": clean_query,
            "total_matches": total_matches,
            "returned_matches": len(results) + 1,
            "truncated": True,
            "results": [*results, item],
            "next_cursor": "cursor-placeholder",
        }
        if results and estimate_json_tokens(probe) > max_tokens:
            truncated = True
            break
        results.append(item)
        consumed += 1

    next_offset = offset + consumed
    has_more = next_offset < total_matches
    return {
        "status": "ok",
        "query": clean_query,
        "total_matches": total_matches,
        "returned_matches": len(results),
        "truncated": truncated or has_more,
        "results": results,
        "next_cursor": _encode_cursor(next_offset) if has_more else None,
    }
