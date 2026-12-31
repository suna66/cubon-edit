# markdown-analysis-mcp

Read-only MCP stdio server for searching, parsing, and analyzing Markdown specifications (`.md` / basic `.mdx`) and embedded Mermaid / PlantUML diagrams without loading full documents into the LLM context.

## Features

- **`search_docs`**: Cross-document search across headings, body text, file names, requirement IDs, and diagram elements (`exact` / `keyword` / `hybrid` BM25). Supports pagination and token budgets.
- **`get_section`**: Extracts exact Markdown section content by `section_id` bound to the document's SHA-256 hash. Detects stale IDs after file edits, enforces token budgets across both diagrams and content, and splits long sections at paragraph/block boundaries.
- **`analyze_docs`**: Combines candidate search, section ranking, Markdown link / requirement ID reference traversal, rule-based constraint extraction (outside code fences), and Mermaid / PlantUML diagram analysis with cursor pagination.
- **Diagrams (v0.2 subset)**:
  - Mermaid: `flowchart` / `graph` (including chained edges), `sequenceDiagram`, `classDiagram`
  - PlantUML (`plantuml` / `puml`): sequence diagrams, class diagrams
  - Unsupported diagram types return `parse_status: "unsupported"` (never guessed), with `source` retrieval available.
  - PlantUML `!include` and preprocessor directives are never expanded.
- **Security**:
  - Read-only file access confined to the configured `project.root` (blocks absolute paths, `..` traversal, and symlinks; uses `O_NOFOLLOW` + `fstat` bounded reads).
  - Default excludes: all hidden files/directories (`**/.*`, `**/.*/**`, covering `.git`, `.venv`, `.mcp`, `.github`, `.agents`, `.serena`, `.env*`, etc.) and `**/node_modules/**` (overridable via `config.yaml`).
  - No network access, no arbitrary command execution, no file mutation.

## Installation & Run

From the repository root:

```bash
uv run --project mcp-server/md-analysis markdown-analysis-mcp --root . --config mcp-server/md-analysis/config.yaml
```

Environment variables (used when CLI flags are omitted):

- `MD_ANALYSIS_ROOT`: Project root directory (explicitly fixed at startup)
- `MD_ANALYSIS_CONFIG`: Path to `config.yaml`
- `MD_ANALYSIS_ALLOW_TIKTOKEN_DOWNLOAD`: Set to `1` to allow `tiktoken` to fetch its BPE file if not already cached locally (disabled by default to guarantee zero network access)

## MCP Client Configuration Example

When installed into a project under `.mcp/` via `tools/mcp-gen/generate-mcp.py`:

```json
{
  "mcpServers": {
    "md-analysis": {
      "command": "uv",
      "args": [
        "run",
        "--project",
        ".mcp/md-analysis",
        "markdown-analysis-mcp",
        "--root",
        ".",
        "--config",
        ".mcp/md-analysis/config.yaml"
      ]
    }
  }
}
```

## Unit Tests

Core modules fall back cleanly to Python standard library implementations when optional packages are absent:

```bash
PYTHONPATH=mcp-server/md-analysis/src python3 -m unittest discover -s mcp-server/md-analysis/tests -p "test_*.py" -v
```

## Notes

- Section IDs include the document hash prefix so edits invalidate stale IDs; re-run `search_docs` when `status: "stale_section_id"` is returned.
- Token counts use `tiktoken` (`cl100k_base`) when locally cached and a deterministic CJK-aware character estimate otherwise (no network calls).
