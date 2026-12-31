"""Approximate token counting and JSON-aware output budget helpers."""

from __future__ import annotations

import hashlib
import json
import math
import os
import tempfile

_CL100K_BLOB_URL = "https://openaipublic.blob.core.windows.net/encodings/cl100k_base.tiktoken"


def _has_local_tiktoken_cache() -> bool:
    """Return True if the cl100k_base BPE file is already cached locally."""
    if os.environ.get("MD_ANALYSIS_ALLOW_TIKTOKEN_DOWNLOAD") == "1":
        return True
    cache_dir = (
        os.environ.get("TIKTOKEN_CACHE_DIR")
        or os.environ.get("DATA_GYM_CACHE_DIR")
        or os.path.join(tempfile.gettempdir(), "data-gym-cache")
    )
    if not cache_dir:
        return False
    cache_key = hashlib.sha1(_CL100K_BLOB_URL.encode("utf-8")).hexdigest()
    return os.path.isfile(os.path.join(cache_dir, cache_key))


def _load_encoder():
    if not _has_local_tiktoken_cache():
        return None
    try:
        import tiktoken

        return tiktoken.get_encoding("cl100k_base")
    except (ImportError, KeyError, OSError, ValueError):
        return None


_ENCODER = _load_encoder()


def estimate_tokens(text: str) -> int:
    """Estimate token count using tiktoken when locally cached, else a CJK-aware heuristic."""
    if not text:
        return 0
    if _ENCODER is not None:
        return len(_ENCODER.encode(text, disallowed_special=()))
    ascii_chars = sum(1 for ch in text if ord(ch) < 128)
    non_ascii_chars = len(text) - ascii_chars
    return math.ceil(ascii_chars / 4) + non_ascii_chars


def estimate_json_tokens(payload: object) -> int:
    """Estimate tokens of the serialized JSON payload including keys and metadata."""
    serialized = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    return estimate_tokens(serialized)


def clamp_budget(requested: int | None, default: int, hard_limit: int) -> int:
    """Clamp requested token budget to a safe range."""
    if requested is None:
        return min(default, hard_limit)
    if isinstance(requested, bool):
        raise ValueError("max_tokens must be an integer")
    return max(50, min(int(requested), hard_limit))


def slice_text_by_blocks(
    text: str,
    max_tokens: int,
    start_offset: int = 0,
) -> tuple[str, int | None]:
    """Slice text within max_tokens preferring paragraph/line boundaries.

    Returns (chunk, next_offset). next_offset is None when the end is reached.
    """
    if start_offset < 0:
        start_offset = 0
    remaining = text[start_offset:]
    if not remaining:
        return "", None
    if estimate_tokens(remaining) <= max_tokens:
        return remaining, None

    # Split into block-level pieces while preserving exact character boundaries.
    pieces: list[str] = []
    pos = 0
    length = len(remaining)
    while pos < length:
        para_idx = remaining.find("\n\n", pos)
        if para_idx != -1:
            end = para_idx + 2
        else:
            nl_idx = remaining.find("\n", pos)
            end = nl_idx + 1 if nl_idx != -1 else length
        pieces.append(remaining[pos:end])
        pos = end

    collected: list[str] = []
    used_tokens = 0
    consumed_chars = 0
    for piece in pieces:
        piece_tokens = estimate_tokens(piece)
        if collected and used_tokens + piece_tokens > max_tokens:
            break
        if not collected and piece_tokens > max_tokens:
            # Single block exceeds budget: fall back to binary search on character index.
            lo, hi = 1, len(piece)
            best = 1
            while lo <= hi:
                mid = (lo + hi) // 2
                if estimate_tokens(piece[:mid]) <= max_tokens:
                    best = mid
                    lo = mid + 1
                else:
                    hi = mid - 1
            collected.append(piece[:best])
            consumed_chars += best
            break
        collected.append(piece)
        used_tokens += piece_tokens
        consumed_chars += len(piece)

    next_offset: int | None = start_offset + consumed_chars
    if next_offset >= len(text):
        next_offset = None
    return "".join(collected), next_offset
