"""Configuration loading and validation for Markdown Analysis MCP."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

DEFAULT_INCLUDE: tuple[str, ...] = ("**/*.md", "**/*.mdx")
DEFAULT_EXCLUDE: tuple[str, ...] = (
    "**/.*",
    "**/.*/**",
    "**/node_modules/**",
)
DEFAULT_REQUIREMENT_PATTERNS: tuple[str, ...] = (
    r"AC-[0-9]+",
    r"QA-[0-9]+",
    r"REV-[0-9]+",
    r"Q-[0-9]+",
    r"CON-[0-9]+",
    r"ASM-[0-9]+",
    r"WBS-[0-9]+(?:\.[0-9]+)*",
    r"SEC-[0-9]+",
    r"AUD-[0-9]+",
    r"OPT-[0-9]+",
    r"REQ-[A-Z]+-[0-9]+",
    r"FR-[0-9]+",
    r"NFR-[0-9]+",
)
DEFAULT_DIAGRAM_LANGUAGES: tuple[str, ...] = ("mermaid", "plantuml", "puml")


@dataclass(frozen=True)
class ProjectConfig:
    root: Path = field(default_factory=lambda: Path(".").resolve())
    include: tuple[str, ...] = DEFAULT_INCLUDE
    exclude: tuple[str, ...] = DEFAULT_EXCLUDE


@dataclass(frozen=True)
class SearchConfig:
    default_mode: str = "hybrid"
    max_results: int = 50


@dataclass(frozen=True)
class TokensConfig:
    default_mode: str = "compact"
    search_docs: int = 1500
    get_section: int = 2000
    analyze_docs: int = 3000
    search_hard_limit: int = 4000
    hard_limit: int = 8000


@dataclass(frozen=True)
class AnalysisConfig:
    max_reference_depth: int = 3
    requirement_patterns: tuple[str, ...] = DEFAULT_REQUIREMENT_PATTERNS


@dataclass(frozen=True)
class DiagramsConfig:
    enabled: bool = True
    languages: tuple[str, ...] = DEFAULT_DIAGRAM_LANGUAGES
    default_detail: str = "compact"
    include_expansion: bool = False


@dataclass(frozen=True)
class CacheConfig:
    enabled: bool = True
    max_entries: int = 1000


@dataclass(frozen=True)
class SecurityConfig:
    max_file_bytes: int = 2_097_152


@dataclass(frozen=True)
class AppConfig:
    project: ProjectConfig = field(default_factory=ProjectConfig)
    search: SearchConfig = field(default_factory=SearchConfig)
    tokens: TokensConfig = field(default_factory=TokensConfig)
    analysis: AnalysisConfig = field(default_factory=AnalysisConfig)
    diagrams: DiagramsConfig = field(default_factory=DiagramsConfig)
    cache: CacheConfig = field(default_factory=CacheConfig)
    security: SecurityConfig = field(default_factory=SecurityConfig)


def _as_str_tuple(value: object, default: tuple[str, ...]) -> tuple[str, ...]:
    if not isinstance(value, list):
        return default
    return tuple(str(item) for item in value if str(item).strip())


def _as_int(value: object, default: int, *, minimum: int = 1) -> int:
    if isinstance(value, bool):
        return default
    try:
        parsed = int(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return default
    return max(minimum, parsed)


def _parse_yaml(path: Path) -> dict[str, object]:
    try:
        import yaml
    except ImportError as exc:
        raise RuntimeError(
            "PyYAML is required to read config files. Install pyyaml or omit --config."
        ) from exc
    with path.open("r", encoding="utf-8") as handle:
        loaded = yaml.safe_load(handle)
    if loaded is None:
        return {}
    if not isinstance(loaded, dict):
        raise ValueError(f"Config root must be a mapping: {path}")
    return loaded


def load_config(config_path: Path | None = None, root_override: Path | None = None) -> AppConfig:
    """Load AppConfig from an optional YAML file with explicit root override."""
    raw: dict[str, object] = {}
    if config_path is not None:
        raw = _parse_yaml(config_path)

    proj_raw = raw.get("project") if isinstance(raw.get("project"), dict) else {}
    search_raw = raw.get("search") if isinstance(raw.get("search"), dict) else {}
    tokens_raw = raw.get("tokens") if isinstance(raw.get("tokens"), dict) else {}
    analysis_raw = raw.get("analysis") if isinstance(raw.get("analysis"), dict) else {}
    diagrams_raw = raw.get("diagrams") if isinstance(raw.get("diagrams"), dict) else {}
    cache_raw = raw.get("cache") if isinstance(raw.get("cache"), dict) else {}
    security_raw = raw.get("security") if isinstance(raw.get("security"), dict) else {}

    if root_override is not None:
        resolved_root = root_override.resolve()
    else:
        raw_root = Path(str(proj_raw.get("root", ".")))
        if not raw_root.is_absolute() and config_path is not None:
            resolved_root = (config_path.resolve().parent / raw_root).resolve()
        else:
            resolved_root = raw_root.resolve()

    default_mode = str(search_raw.get("default_mode", "hybrid"))
    if default_mode not in {"exact", "keyword", "hybrid"}:
        default_mode = "hybrid"

    default_token_mode = str(tokens_raw.get("default_mode", "compact"))
    if default_token_mode not in {"compact", "standard", "full"}:
        default_token_mode = "compact"

    default_detail = str(diagrams_raw.get("default_detail", "compact"))
    if default_detail not in {"compact", "structure", "source"}:
        default_detail = "compact"

    hard_limit = _as_int(tokens_raw.get("hard_limit"), 8000, minimum=200)
    search_hard_limit = min(4000, hard_limit)

    return AppConfig(
        project=ProjectConfig(
            root=resolved_root,
            include=_as_str_tuple(proj_raw.get("include"), DEFAULT_INCLUDE),
            exclude=_as_str_tuple(proj_raw.get("exclude"), DEFAULT_EXCLUDE),
        ),
        search=SearchConfig(
            default_mode=default_mode,
            max_results=_as_int(search_raw.get("max_results"), 50, minimum=1),
        ),
        tokens=TokensConfig(
            default_mode=default_token_mode,
            search_docs=min(_as_int(tokens_raw.get("search_docs"), 1500, minimum=100), search_hard_limit),
            get_section=min(_as_int(tokens_raw.get("get_section"), 2000, minimum=100), hard_limit),
            analyze_docs=min(_as_int(tokens_raw.get("analyze_docs"), 3000, minimum=100), hard_limit),
            search_hard_limit=search_hard_limit,
            hard_limit=hard_limit,
        ),
        analysis=AnalysisConfig(
            max_reference_depth=_as_int(analysis_raw.get("max_reference_depth"), 3, minimum=0),
            requirement_patterns=_as_str_tuple(
                analysis_raw.get("requirement_patterns"), DEFAULT_REQUIREMENT_PATTERNS
            ),
        ),
        diagrams=DiagramsConfig(
            enabled=bool(diagrams_raw.get("enabled", True)),
            languages=tuple(
                lang.lower()
                for lang in _as_str_tuple(diagrams_raw.get("languages"), DEFAULT_DIAGRAM_LANGUAGES)
            ),
            default_detail=default_detail,
            # PlantUML !include expansion is permanently disabled by security policy.
            include_expansion=False,
        ),
        cache=CacheConfig(
            enabled=bool(cache_raw.get("enabled", True)),
            max_entries=_as_int(cache_raw.get("max_entries"), 1000, minimum=1),
        ),
        security=SecurityConfig(
            max_file_bytes=_as_int(security_raw.get("max_file_bytes"), 2_097_152, minimum=1024),
        ),
    )
