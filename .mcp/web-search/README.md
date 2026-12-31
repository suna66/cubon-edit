# web-search MCP server

Compact web search and query-focused page reader exposed over MCP stdio.

## Requirements

- [uv](https://docs.astral.sh/uv/) (Python 3.11+)
- Dependencies are declared inline via PEP 723 metadata in `web_search_mcp.py`.

## Run

From the repository root:

```bash
uv run --script mcp-server/web-search/web_search_mcp.py
```

## MCP Client Configuration Example

When installed into a project under `.mcp/` via `tools/mcp-gen/generate-mcp.py`:

```json
{
  "mcpServers": {
    "web-search": {
      "command": "uv",
      "args": ["run", "--script", ".mcp/web-search/web_search_mcp.py"]
    }
  }
}
```

## Tools

- `search_web(query, max_results=5, detail="compact")`
  - Returns `{"status": "ok", "results": [...]}` on success, or `{"status": "error", "results": [], "error_kind": "...", "error": "..."}` on failure.
  - `detail`: `compact`, `normal`, or `urls`
  - Error kinds: `invalid_input`, `rate_limit`, `dns_error`, `timeout`, `no_results`, `network_error`, `search_error`.
- `fetch_page_content(url, query="", max_chars=2000, mode="relevant")`
  - `mode`: `relevant` (BM25 passages), `beginning`, or `full`
  - Supports HTML and `text/plain` pages.

## Environment Variables

- `WEB_SEARCH_PROXY_MODE`: Proxy selection mode (`auto` default, `proxy`, or `direct`).
  - `auto`: Checks `WEB_SEARCH_PROXY`, `HTTPS_PROXY`, `HTTP_PROXY`, then `ALL_PROXY`. When none is set, connects directly with IP pinning enabled.
  - `proxy`: Requires `WEB_SEARCH_PROXY`; exits with an error at startup if missing.
  - `direct`: Disables explicit proxy, `trust_env`, and removes `DDGS_PROXY`.
- `WEB_SEARCH_PROXY`: Explicit proxy URL (e.g., `http://proxy.example:10080`).
- `WEB_SEARCH_BACKEND`: Optional `ddgs` backend override (e.g., `duckduckgo`, `brave`, `yahoo`).
- `WEB_SEARCH_REGION`: Optional `ddgs` region override (e.g., `jp-jp`).

TLS verification (`verify=True`) and static SSRF host checks remain enabled in all modes. When connecting directly (no proxy configured), DNS resolution and IP pinning prevent DNS rebinding; when routing through a proxy, local DNS lookup and IP pinning are skipped so environments without local external DNS continue to work.

## Evaluation

```bash
python3 mcp-server/web-search/evaluation/evaluate.py \
  --cases mcp-server/web-search/evaluation/cases.json \
  --fetch-cases mcp-server/web-search/evaluation/fetch_cases.json \
  --candidate-cmd "uv run --quiet --script mcp-server/web-search/evaluation/adapter.py" \
  --format markdown
```

## Unit Tests

The unit tests stub third-party dependencies so they can run with the Python standard library alone:

```bash
python3 -m unittest discover -s mcp-server/web-search -p "test_*.py" -v
```
