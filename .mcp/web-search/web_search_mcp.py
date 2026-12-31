# /// script
# requires-python = ">=3.11"
# dependencies = [
#   "mcp>=2.0.0,<3",
#   "ddgs>=7.0.0,<10",
#   "httpx>=0.27.0,<1",
#   "trafilatura>=1.12.0,<3",
#   "cachetools>=5.3.0,<7",
#   "rank-bm25>=0.2.2,<1",
# ]
# ///
"""Compact web search and query-focused page reader for MCP (stdio)."""

import codecs
import ipaddress
import logging
import math
import os
import re
import socket
import threading
import time
import warnings
from urllib.parse import parse_qsl, urlencode, urljoin, urlsplit, urlunsplit

import httpx
import trafilatura
from cachetools import TTLCache
from ddgs import DDGS
from ddgs.exceptions import DDGSException
from mcp.server import MCPServer

mcp = MCPServer("web-search-and-reader")
_SEARCH_CACHE = TTLCache(maxsize=256, ttl=1800)
_NEG_SEARCH_CACHE = TTLCache(maxsize=128, ttl=60)
_PAGE_CACHE = TTLCache(maxsize=1_000_000, ttl=600, getsizeof=len)
_LOCK = threading.RLock()
_LAST_SEARCH = 0.0
_MIN_INTERVAL = 1.5
_MAX_DOWNLOAD_BYTES = 2_000_000
_MAX_DOWNLOAD_SECONDS = 20.0
_MAX_REDIRECTS = 4
_PROXY_MODE_ENV_VAR = "WEB_SEARCH_PROXY_MODE"
_PROXY_ENV_VAR = "WEB_SEARCH_PROXY"
_BACKEND_ENV_VAR = "WEB_SEARCH_BACKEND"
_REGION_ENV_VAR = "WEB_SEARCH_REGION"
_TRUNCATED_SUFFIX = "\n[Content truncated or selected; not the full page]"
_HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; MCPWebReader/1.0)",
    "Accept": "text/html,application/xhtml+xml;q=0.9,text/plain;q=0.8",
    "Accept-Language": "ja,en-US;q=0.9,en;q=0.8",
}


def _clean(text: object) -> str:
    return re.sub(r"\s+", " ", str(text or "")).strip()


def _short(text: object, limit: int) -> str:
    value = _clean(text)
    return value if len(value) <= limit else value[: max(0, limit - 1)] + "…"


def get_proxy_config() -> tuple[str | None, bool]:
    """Resolve (proxy_url, trust_env) from WEB_SEARCH_PROXY_MODE and proxy env vars.

    Modes:
      - auto (default): WEB_SEARCH_PROXY -> HTTPS_PROXY -> HTTP_PROXY -> ALL_PROXY.
        Returns (None, False) when no proxy env var is set so IP pinning stays active.
      - proxy: requires WEB_SEARCH_PROXY; fails fast when missing.
      - direct: disables explicit proxy and environment proxy lookup.
    """
    mode = os.getenv(_PROXY_MODE_ENV_VAR, "auto").strip().lower()
    if mode == "direct":
        return None, False
    if mode == "proxy":
        proxy = os.getenv(_PROXY_ENV_VAR, "").strip()
        if not proxy:
            raise ValueError("WEB_SEARCH_PROXY is required in proxy mode")
        return proxy, False
    if mode == "auto":
        proxy = (
            os.getenv(_PROXY_ENV_VAR)
            or os.getenv("HTTPS_PROXY")
            or os.getenv("https_proxy")
            or os.getenv("HTTP_PROXY")
            or os.getenv("http_proxy")
            or os.getenv("ALL_PROXY")
            or os.getenv("all_proxy")
        )
        proxy = proxy.strip() if proxy else None
        return proxy or None, False
    raise ValueError(f"Invalid WEB_SEARCH_PROXY_MODE: {mode}")


def _disable_ddgs_env_proxy() -> None:
    """Remove DDGS_PROXY in direct mode so ddgs cannot pick it up internally."""
    os.environ.pop("DDGS_PROXY", None)


def _is_public_ip(ip_text: str) -> bool:
    addr = ipaddress.ip_address(ip_text.split("%", 1)[0])
    if isinstance(addr, ipaddress.IPv6Address) and addr.ipv4_mapped is not None:
        addr = addr.ipv4_mapped
    return addr.is_global and not (
        addr.is_private
        or addr.is_loopback
        or addr.is_link_local
        or addr.is_multicast
        or addr.is_reserved
        or addr.is_unspecified
    )


_DISALLOWED_HOST_SUFFIXES = (
    ".localhost",
    ".local",
    ".internal",
    ".localdomain",
    ".home.arpa",
)
_NUMERIC_TLD_RE = re.compile(r"^(?:[0-9]+|0[xX][0-9a-fA-F]+)$")


def _is_disallowed_host(host: str) -> bool:
    cleaned = host.strip().lower().rstrip(".")
    if not cleaned:
        return True
    if cleaned == "localhost" or cleaned.endswith(_DISALLOWED_HOST_SUFFIXES):
        return True
    try:
        ipaddress.ip_address(cleaned.split("%", 1)[0])
    except ValueError:
        if "." not in cleaned:
            return True
        labels = cleaned.split(".")
        if any(not label for label in labels) or _NUMERIC_TLD_RE.fullmatch(labels[-1]):
            return True
        return False
    return not _is_public_ip(cleaned)


def _normalize_url(url: str) -> str:
    parts = urlsplit(url.strip())
    if parts.scheme.lower() not in ("http", "https") or not parts.hostname:
        raise ValueError("Only public HTTP(S) URLs are supported")
    if parts.username or parts.password:
        raise ValueError("Credentials in URLs are not allowed")
    host = parts.hostname.lower().rstrip(".")
    if not host:
        raise ValueError("Only public HTTP(S) URLs are supported")
    try:
        port = parts.port
    except ValueError as exc:
        raise ValueError("Invalid port in URL") from exc
    authority = host if ":" not in host else f"[{host}]"
    if port and port != (443 if parts.scheme.lower() == "https" else 80):
        authority += f":{port}"
    query = urlencode(
        [(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True)
         if not k.lower().startswith("utm_") and k.lower() not in {"fbclid", "gclid"}]
    )
    return urlunsplit((parts.scheme.lower(), authority, parts.path or "/", query, ""))


def _validate_url_static(url: str) -> tuple[str, str, int]:
    """Normalize URL and reject disallowed schemes, credentials, and local/private hosts."""
    normalized = _normalize_url(url)
    parts = urlsplit(normalized)
    host = parts.hostname
    if not host:
        raise ValueError("Only public HTTP(S) URLs are supported")
    if _is_disallowed_host(host):
        raise ValueError("Local hostnames are blocked")
    port = parts.port or (443 if parts.scheme == "https" else 80)
    return normalized, host, port


def _resolve_and_validate_url(url: str) -> tuple[str, str, int, list[str]]:
    normalized, host, port = _validate_url_static(url)
    try:
        addresses = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise ValueError("Hostname could not be resolved") from exc
    if not addresses or any(not _is_public_ip(item[4][0]) for item in addresses):
        raise ValueError("Non-public IP addresses are blocked")
    # Deduplicate resolved public IPs and try IPv4 before IPv6 to avoid IPv6-only dead ends.
    ipv4s: list[str] = []
    ipv6s: list[str] = []
    seen: set[str] = set()
    for item in addresses:
        ip_str = item[4][0].split("%", 1)[0]
        if ip_str in seen:
            continue
        seen.add(ip_str)
        if ":" in ip_str:
            ipv6s.append(ip_str)
        else:
            ipv4s.append(ip_str)
    return normalized, host, port, ipv4s + ipv6s


def _validate_public_url(url: str) -> str:
    return _resolve_and_validate_url(url)[0]


def _build_pinned_request(
    url: str, host: str, port: int, pinned_ip: str
) -> tuple[str, dict[str, str], dict[str, object]]:
    parts = urlsplit(url)
    default_port = 443 if parts.scheme == "https" else 80
    host_header = f"[{host}]" if ":" in host else host
    pinned_authority = f"[{pinned_ip}]" if ":" in pinned_ip else pinned_ip
    if port != default_port:
        host_header = f"{host_header}:{port}"
        pinned_authority = f"{pinned_authority}:{port}"
    pinned_url = urlunsplit((parts.scheme, pinned_authority, parts.path or "/", parts.query, ""))
    headers = {**_HEADERS, "Host": host_header}
    extensions: dict[str, object] = {"sni_hostname": host} if parts.scheme == "https" else {}
    return pinned_url, headers, extensions


def _detect_charset(raw: bytes, declared_charset: str | None, *, is_html: bool) -> str:
    candidates: list[str] = []
    if declared_charset:
        candidates.append(declared_charset.strip().strip("\"'"))
    if is_html:
        head = raw[:4096]
        meta_match = re.search(
            rb"<meta\s[^>]*charset\s*=\s*['\"]?([a-zA-Z0-9._-]+)",
            head,
            flags=re.IGNORECASE,
        )
        if meta_match:
            candidates.append(meta_match.group(1).decode("ascii", errors="ignore"))
    candidates.append("utf-8")
    for name in candidates:
        try:
            codecs.lookup(name)
            return name
        except LookupError:
            continue
    return "utf-8"


def _read_bounded_response(response: httpx.Response, deadline: float) -> tuple[str, bool]:
    response.raise_for_status()
    content_type = response.headers.get("content-type", "").lower()
    is_html = "text/html" in content_type or "application/xhtml+xml" in content_type
    is_plain = "text/plain" in content_type
    if not is_html and not is_plain:
        raise ValueError("Unsupported content type")
    content_length = response.headers.get("content-length")
    if content_length:
        try:
            declared_length = int(content_length)
        except ValueError:
            declared_length = 0
        if declared_length > _MAX_DOWNLOAD_BYTES:
            raise ValueError("Page exceeds download size limit")
    chunks: list[bytes] = []
    total = 0
    for chunk in response.iter_bytes():
        if time.monotonic() >= deadline:
            raise ValueError("Page download timed out")
        total += len(chunk)
        if total > _MAX_DOWNLOAD_BYTES:
            raise ValueError("Page exceeds download size limit")
        chunks.append(chunk)
    raw = b"".join(chunks)
    charset_match = re.search(r"charset=([a-zA-Z0-9._-]+)", content_type)
    charset = _detect_charset(
        raw,
        charset_match.group(1) if charset_match else None,
        is_html=is_html,
    )
    return raw.decode(charset, errors="replace"), is_html


def _fetch_content(url: str) -> tuple[str, bool]:
    """Fetch HTML or plain text while preventing SSRF, DNS rebinding, and slow downloads.

    When routing through a configured proxy, local DNS resolution and IP pinning are
    skipped so corporate proxy environments without local public DNS continue to work;
    static URL/host checks still block localhost, .local, and non-public IP literals.
    """
    current = url
    proxy, trust_env = get_proxy_config()
    use_proxy = bool(proxy)
    deadline = time.monotonic() + _MAX_DOWNLOAD_SECONDS
    for _ in range(_MAX_REDIRECTS + 1):
        if time.monotonic() >= deadline:
            raise ValueError("Page download timed out")
        if use_proxy:
            current, _, _ = _validate_url_static(current)
            attempts: list[tuple[str, dict[str, str], dict[str, object]]] = [
                (current, _HEADERS, {})
            ]
        else:
            current, host, port, pinned_ips = _resolve_and_validate_url(current)
            attempts = [
                _build_pinned_request(current, host, port, ip) for ip in pinned_ips
            ]

        last_conn_err: Exception | None = None
        redirect_to: str | None = None
        # Use a fresh client per hop so IP-pinned TLS connections are never reused across hosts.
        with httpx.Client(
            proxy=proxy,
            follow_redirects=False,
            timeout=httpx.Timeout(12.0),
            trust_env=trust_env,
            verify=True,
        ) as client:
            for req_url, headers, extensions in attempts:
                try:
                    with client.stream("GET", req_url, headers=headers, extensions=extensions) as response:
                        if response.status_code in (301, 302, 303, 307, 308):
                            location = response.headers.get("location")
                            if not location:
                                raise ValueError("Redirect without Location")
                            redirect_to = urljoin(current, location)
                            break
                        return _read_bounded_response(response, deadline)
                except (httpx.ConnectError, httpx.ConnectTimeout, OSError) as exc:
                    last_conn_err = exc
                    continue

        if redirect_to is not None:
            current = redirect_to
            continue
        if last_conn_err is not None:
            raise last_conn_err
    raise ValueError("Too many redirects")


def _tokens(text: str) -> list[str]:
    """Simple multilingual tokens: ASCII words plus CJK unigrams (len=1) and bigrams."""
    text = text.lower()
    words = re.findall(r"[a-z0-9][a-z0-9_.+-]*", text)
    cjk_tokens: list[str] = []
    for seq in re.findall(r"[\u3040-\u30ff\u3400-\u9fff]+", text):
        if len(seq) == 1:
            cjk_tokens.append(seq)
        else:
            cjk_tokens.extend(seq[i:i + 2] for i in range(len(seq) - 1))
    return words + cjk_tokens


def _bm25_scores(corpus: list[list[str]], query_tokens: list[str]) -> list[float]:
    """Compute BM25 scores with non-negative Lucene IDF so common terms never invert ranking."""
    n_docs = len(corpus)
    if not n_docs or not query_tokens:
        return [0.0] * n_docs
    k1 = 1.5
    b = 0.75
    doc_lens = [len(doc) for doc in corpus]
    avgdl = sum(doc_lens) / n_docs or 1.0
    doc_freqs: dict[str, int] = {}
    for doc in corpus:
        for tok in set(doc):
            doc_freqs[tok] = doc_freqs.get(tok, 0) + 1

    idf = {
        term: math.log((n_docs - doc_freqs.get(term, 0) + 0.5) / (doc_freqs.get(term, 0) + 0.5) + 1.0)
        for term in set(query_tokens)
    }
    scores: list[float] = []
    for doc, dl in zip(corpus, doc_lens, strict=True):
        tf_map: dict[str, int] = {}
        for tok in doc:
            tf_map[tok] = tf_map.get(tok, 0) + 1
        score = 0.0
        for term in query_tokens:
            tf = tf_map.get(term, 0)
            if tf == 0:
                continue
            denom = tf + k1 * (1.0 - b + b * dl / avgdl)
            score += idf[term] * (tf * (k1 + 1.0)) / denom
        scores.append(score)
    return scores


def _rank_passages(text: str, query: str, limit: int) -> str:
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n|(?<=。)\n", text) if p.strip()]
    # Long paragraphs are split into bounded windows for more precise ranking.
    passages = [p[i:i + 650] for p in paragraphs for i in range(0, len(p), 650)]
    terms = _tokens(query)
    if not passages or not terms:
        return text[:limit]
    corpus = [_tokens(p) or ["__empty__"] for p in passages]
    scores = _bm25_scores(corpus, terms)
    ranked = sorted(range(len(passages)), key=lambda i: (-float(scores[i]), i))
    selected = []
    used = 0
    for index in ranked:
        if float(scores[index]) <= 0 and selected:
            break
        part = passages[index]
        if used + len(part) + 2 > limit:
            part = part[: max(0, limit - used - 2)]
        if part:
            selected.append((index, part))
            used += len(part) + 2
        if used >= limit - 2:
            break
    if not selected:
        return text[:limit]
    return "\n\n".join(p for _, p in sorted(selected))


def _classify_search_error(exc: Exception) -> tuple[str, str]:
    """Classify search exceptions into concise, safe (error_kind, message) pairs."""
    exc_name = type(exc).__name__.lower()
    text = str(exc).lower()
    if "ratelimit" in exc_name or "429" in text or "rate limit" in text:
        return "rate_limit", "Search rate limited by upstream engine"
    if "timeout" in exc_name or isinstance(exc, TimeoutError) or "timed out" in text:
        return "timeout", "Search timed out"
    if "dns" in text or "query refused" in text or "name resolution" in text:
        return "dns_error", "DNS resolution refused or failed"
    if "no results" in text:
        return "no_results", "No results returned by upstream engine"
    if isinstance(exc, (httpx.HTTPError, OSError)):
        return "network_error", f"Network error ({type(exc).__name__})"
    return "search_error", f"Search failed ({type(exc).__name__})"


def _format_fetch_error(exc: Exception) -> str:
    """Format fetch errors safely without leaking proxy credentials or internal host details."""
    if isinstance(exc, ValueError):
        return f"Page fetch failed: ValueError: {_short(exc, 180)}"
    if isinstance(exc, httpx.HTTPStatusError):
        status = getattr(getattr(exc, "response", None), "status_code", "unknown")
        return f"Page fetch failed: HTTP status {status}"
    if isinstance(exc, httpx.TimeoutException):
        return "Page fetch failed: request timed out"
    if isinstance(exc, httpx.HTTPError):
        return f"Page fetch failed: network error ({type(exc).__name__})"
    if isinstance(exc, (OSError, LookupError)):
        return f"Page fetch failed ({type(exc).__name__})"
    return f"Page fetch failed ({type(exc).__name__})"


def _ddgs_options() -> tuple[dict[str, object], dict[str, object]]:
    """Build (client_kwargs, text_kwargs) from proxy and optional environment variables."""
    mode = os.getenv(_PROXY_MODE_ENV_VAR, "auto").strip().lower()
    proxy, _ = get_proxy_config()
    if mode == "direct":
        _disable_ddgs_env_proxy()
    client_kwargs: dict[str, object] = {
        "proxy": proxy,
        "timeout": 10,
        "verify": True,
    }
    text_kwargs: dict[str, object] = {}
    backend = os.environ.get(_BACKEND_ENV_VAR, "").strip()
    if backend:
        text_kwargs["backend"] = backend
    region = os.environ.get(_REGION_ENV_VAR, "").strip()
    if region:
        text_kwargs["region"] = region
    return client_kwargs, text_kwargs


def _silence_noisy_loggers() -> None:
    """Suppress verbose upstream logs/warnings that could pollute MCP stdio."""
    warnings.filterwarnings(
        "ignore",
        module=r"^(ddgs|primp|trafilatura|lxml|courlan|htmldate)(\.|$)",
    )
    for logger_name in ("ddgs", "primp", "httpx", "httpcore", "urllib3"):
        logging.getLogger(logger_name).setLevel(logging.ERROR)


@mcp.tool()
def search_web(query: str, max_results: int = 5, detail: str = "compact") -> dict[str, object]:
    """Search public web. Use snippets first; fetch pages only if snippets lack the answer.

    Returns {"status": "ok", "results": [...]} on success, or
    {"status": "error", "results": [], "error_kind": "...", "error": "..."} on failure.
    detail: compact (default), normal, or urls. Avoid repeating identical searches.
    """
    global _LAST_SEARCH
    query = _clean(query)
    if not query:
        return {"status": "error", "results": [], "error_kind": "invalid_input", "error": "query must not be empty"}
    if detail not in {"compact", "normal", "urls"}:
        return {"status": "error", "results": [], "error_kind": "invalid_input", "error": "detail must be compact, normal, or urls"}
    if isinstance(max_results, bool):
        return {"status": "error", "results": [], "error_kind": "invalid_input", "error": "max_results must be an integer"}
    try:
        max_results = max(1, min(int(max_results), 10))
    except (ValueError, TypeError):
        return {"status": "error", "results": [], "error_kind": "invalid_input", "error": "max_results must be an integer"}
    key = (query.casefold(), max_results, detail)
    with _LOCK:
        cached = _SEARCH_CACHE.get(key)
        if cached is not None:
            return {"status": "ok", "results": [dict(item) for item in cached]}
        neg = _NEG_SEARCH_CACHE.get(key)
        if neg is not None:
            return dict(neg)
        now = time.monotonic()
        scheduled = max(now, _LAST_SEARCH + _MIN_INTERVAL)
        wait = scheduled - now
        _LAST_SEARCH = scheduled
    if wait > 0:
        time.sleep(wait)
    try:
        client_kwargs, text_kwargs = _ddgs_options()
        # Request extra results to compensate for duplicates and filtered hosts.
        with DDGS(**client_kwargs) as search:
            raw = search.text(query, max_results=min(20, max_results * 2), **text_kwargs) or []
        results: list[dict[str, str]] = []
        seen: set[str] = set()
        for row in raw:
            try:
                url, _, _ = _validate_url_static(row.get("href", ""))
            except (ValueError, TypeError):
                continue
            if url in seen:
                continue
            seen.add(url)
            if detail == "urls":
                result = {"url": url}
            else:
                result = {"title": _short(row.get("title"), 110), "url": url,
                          "snippet": _short(row.get("body"), 150 if detail == "compact" else 350)}
            results.append(result)
            if len(results) >= max_results:
                break
        with _LOCK:
            if results:
                _SEARCH_CACHE[key] = [dict(item) for item in results]
        return {"status": "ok", "results": results}
    except (DDGSException, httpx.HTTPError, OSError, TimeoutError, ValueError, TypeError) as exc:
        error_kind, message = _classify_search_error(exc)
        logging.warning("Search failed (%s): %s", error_kind, type(exc).__name__)
        payload: dict[str, object] = {
            "status": "error",
            "results": [],
            "error_kind": error_kind,
            "error": message,
        }
        if error_kind in {"rate_limit", "dns_error", "timeout", "no_results"}:
            with _LOCK:
                _NEG_SEARCH_CACHE[key] = dict(payload)
        return payload


@mcp.tool()
def fetch_page_content(url: str, query: str = "", max_chars: int = 2000,
                       mode: str = "relevant") -> str:
    """Read a public HTML or plain-text page. Prefer relevant mode with the user's question as query.

    mode: relevant (BM25 passages), beginning (first characters), full (text up to cap).
    Fetch only when search snippets do not provide sufficient evidence.
    """
    if mode not in {"relevant", "beginning", "full"}:
        return "Error: mode must be relevant, beginning, or full"
    if isinstance(max_chars, bool):
        return "Error: max_chars must be an integer"
    try:
        max_chars = max(200, min(int(max_chars), 12000))
    except (ValueError, TypeError):
        return "Error: max_chars must be an integer"
    try:
        normalized, _, _ = _validate_url_static(url)
        with _LOCK:
            extracted = _PAGE_CACHE.get(normalized)
        if extracted is None:
            body, is_html = _fetch_content(normalized)
            if is_html:
                extracted = trafilatura.extract(body, include_links=False, include_tables=True,
                                                output_format="txt")
            else:
                extracted = body.strip()
            if not extracted:
                return "No readable main content found (possibly a JavaScript-rendered page)."
            if len(extracted) <= _PAGE_CACHE.maxsize:
                with _LOCK:
                    _PAGE_CACHE[normalized] = extracted
        if len(extracted) <= max_chars:
            return extracted
        has_query = mode == "relevant" and bool(_clean(query))
        content_limit = max(1, max_chars - len(_TRUNCATED_SUFFIX))
        if has_query:
            content = _rank_passages(extracted, query, content_limit)
        else:
            content = extracted[:content_limit]
        if len(extracted) > len(content):
            return content + _TRUNCATED_SUFFIX
        return content
    except (ValueError, LookupError, httpx.HTTPError, OSError) as exc:
        return _format_fetch_error(exc)
    except (RuntimeError, TypeError) as exc:
        logging.warning("Page read failed: %s", type(exc).__name__)
        return f"Page fetch failed ({type(exc).__name__})"


if __name__ == "__main__":
    logging.basicConfig(level=logging.WARNING)
    _silence_noisy_loggers()
    # Validate proxy configuration eagerly at startup.
    get_proxy_config()
    if os.getenv(_PROXY_MODE_ENV_VAR, "auto").strip().lower() == "direct":
        _disable_ddgs_env_proxy()
    mcp.run()
