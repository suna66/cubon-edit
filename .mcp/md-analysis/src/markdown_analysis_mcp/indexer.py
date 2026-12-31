"""Root-confined document loader and hash-validated in-memory cache."""

from __future__ import annotations

from collections import OrderedDict
from fnmatch import fnmatch
import os
from pathlib import Path
import stat as stat_mod
import threading

from markdown_analysis_mcp.config import AppConfig
from markdown_analysis_mcp.models import DocumentRecord
from markdown_analysis_mcp.parser import parse_document


def _match_segments(parts: tuple[str, ...], pat_parts: tuple[str, ...]) -> bool:
    """Match POSIX path segments against glob segments with full '**' support."""
    n_p = len(parts)
    n_g = len(pat_parts)
    memo: dict[tuple[int, int], bool] = {}

    def _dp(i: int, j: int) -> bool:
        key = (i, j)
        if key in memo:
            return memo[key]
        if j == n_g:
            res = i == n_p
        elif pat_parts[j] == "**":
            res = _dp(i, j + 1) or (i < n_p and _dp(i + 1, j))
        elif i < n_p and fnmatch(parts[i], pat_parts[j]):
            res = _dp(i + 1, j + 1)
        else:
            res = False
        memo[key] = res
        return res

    return _dp(0, 0)


def _matches_any(rel_posix: str, patterns: tuple[str, ...]) -> bool:
    clean = rel_posix.strip("/")
    parts = tuple(p for p in clean.split("/") if p)
    if not parts:
        return False
    for pattern in patterns:
        norm = pattern.replace("\\", "/").strip("/")
        if not norm:
            continue
        pat_parts = tuple(p for p in norm.split("/") if p)
        if _match_segments(parts, pat_parts):
            return True
        # When matching a directory path (e.g. ".venv" or "a/.venv") against
        # a pattern ending in "/**" (e.g. "**/.venv/**"), also match the directory itself.
        if pat_parts[-1] == "**" and len(pat_parts) > 1:
            if _match_segments(parts, pat_parts[:-1]):
                return True
    return False


def _matches_exclude(rel_posix: str, patterns: tuple[str, ...]) -> bool:
    """Match a path or any of its ancestor directory prefixes against exclude patterns."""
    clean = rel_posix.strip("/")
    parts = [p for p in clean.split("/") if p]
    if not parts:
        return False
    for idx in range(1, len(parts) + 1):
        prefix = "/".join(parts[:idx])
        if _matches_any(prefix, patterns):
            return True
    return False


def _is_reparse_or_symlink(path: Path) -> bool:
    try:
        st = path.lstat()
    except FileNotFoundError:
        return False
    return stat_mod.S_ISLNK(st.st_mode) or bool(
        getattr(st, "st_file_attributes", 0) & getattr(stat_mod, "FILE_ATTRIBUTE_REPARSE_POINT", 0)
    )


class DocumentIndex:
    """Thread-safe, read-only document index confined to project.root."""

    def __init__(self, config: AppConfig) -> None:
        self.config = config
        self.root = config.project.root.resolve()
        self._lock = threading.RLock()
        self._cache: OrderedDict[str, DocumentRecord] = OrderedDict()

    def resolve_safe_path(self, rel_path: str) -> Path:
        """Resolve a user-supplied relative path and reject any escape or symlink."""
        if not rel_path or not isinstance(rel_path, str):
            raise ValueError("Path must be a non-empty string")
        cleaned = rel_path.replace("\\", "/").strip()
        if "\x00" in cleaned:
            raise ValueError("Null byte in path is not allowed")
        candidate = Path(cleaned)
        if candidate.is_absolute() or re_is_windows_drive(cleaned):
            raise ValueError(f"Absolute paths are forbidden: {rel_path}")
        if any(part == ".." for part in candidate.parts):
            raise ValueError(f"Parent traversal is forbidden: {rel_path}")

        # Walk each path component under root and refuse symlinks / reparse points.
        current = self.root
        for part in candidate.parts:
            if part in {"", "."}:
                continue
            current = current / part
            if _is_reparse_or_symlink(current):
                raise ValueError(f"Symlinked path is forbidden: {rel_path}")

        resolved = current.resolve()
        if not resolved.is_relative_to(self.root):
            raise ValueError(f"Path escapes project root: {rel_path}")
        return resolved

    def to_relative_posix(self, path: Path) -> str:
        resolved = path.resolve()
        if not resolved.is_relative_to(self.root):
            raise ValueError(f"Path escapes project root: {path}")
        return resolved.relative_to(self.root).as_posix()

    def is_allowed_file(self, rel_posix: str) -> bool:
        if _matches_exclude(rel_posix, self.config.project.exclude):
            return False
        return _matches_any(rel_posix, self.config.project.include)

    def iter_files(self, paths: list[str] | None = None) -> list[str]:
        """List allowed Markdown files under the given root-relative paths."""
        targets = paths if paths else ["."]
        seen: set[str] = set()
        results: list[str] = []

        for target in targets:
            resolved = self.resolve_safe_path(target)
            if not resolved.exists():
                continue
            if resolved.is_file():
                if _is_reparse_or_symlink(resolved):
                    continue
                rel = self.to_relative_posix(resolved)
                if self.is_allowed_file(rel) and rel not in seen:
                    seen.add(rel)
                    results.append(rel)
                continue
            if resolved != self.root:
                target_rel = self.to_relative_posix(resolved)
                if _matches_exclude(target_rel, self.config.project.exclude):
                    continue
            for dirpath, dirnames, filenames in os.walk(resolved, followlinks=False):
                current_dir = Path(dirpath)
                kept_dirs: list[str] = []
                for dname in sorted(dirnames):
                    sub = current_dir / dname
                    if _is_reparse_or_symlink(sub):
                        continue
                    try:
                        sub_rel = self.to_relative_posix(sub)
                    except ValueError:
                        continue
                    if _matches_exclude(sub_rel, self.config.project.exclude):
                        continue
                    kept_dirs.append(dname)
                dirnames[:] = kept_dirs

                for fname in sorted(filenames):
                    fpath = current_dir / fname
                    if _is_reparse_or_symlink(fpath):
                        continue
                    try:
                        f_resolved = fpath.resolve()
                        if not f_resolved.is_relative_to(self.root):
                            continue
                        rel = f_resolved.relative_to(self.root).as_posix()
                    except (OSError, ValueError):
                        continue
                    if rel in seen or not self.is_allowed_file(rel):
                        continue
                    seen.add(rel)
                    results.append(rel)
        return sorted(results)

    def _read_regular_file_bounded(self, path: Path, rel_posix: str) -> tuple[str | None, int, int]:
        """Open without following symlinks and validate type/size on the open descriptor."""
        flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0)
        if hasattr(os, "O_NONBLOCK"):
            flags |= os.O_NONBLOCK
        try:
            fd = os.open(path, flags)
        except FileNotFoundError:
            raise FileNotFoundError(f"Document not found: {rel_posix}") from None
        except OSError as exc:
            raise ValueError(f"Unable to safely open document: {rel_posix}") from exc

        try:
            st = os.fstat(fd)
            if not stat_mod.S_ISREG(st.st_mode):
                raise ValueError(f"Path is not a regular file: {rel_posix}")
            max_bytes = self.config.security.max_file_bytes
            if st.st_size > max_bytes:
                raise ValueError(
                    f"File exceeds size limit ({max_bytes} bytes): {rel_posix}"
                )
            with self._lock:
                cached = self._cache.get(rel_posix)
                if (
                    self.config.cache.enabled
                    and cached is not None
                    and cached.mtime_ns == st.st_mtime_ns
                    and cached.file_size == st.st_size
                ):
                    self._cache.move_to_end(rel_posix)
                    return None, st.st_mtime_ns, st.st_size

            chunks: list[bytes] = []
            total = 0
            while True:
                chunk = os.read(fd, min(65536, max_bytes - total + 1))
                if not chunk:
                    break
                total += len(chunk)
                if total > max_bytes:
                    raise ValueError(
                        f"File exceeds size limit ({max_bytes} bytes): {rel_posix}"
                    )
                chunks.append(chunk)
            raw_bytes = b"".join(chunks)
            return raw_bytes.decode("utf-8", errors="replace"), st.st_mtime_ns, total
        finally:
            os.close(fd)

    def get_document(self, rel_path: str) -> DocumentRecord:
        """Load and cache a single document, refreshing automatically on change."""
        resolved = self.resolve_safe_path(rel_path)
        rel_posix = self.to_relative_posix(resolved)
        if not self.is_allowed_file(rel_posix):
            raise ValueError(f"File is excluded or unsupported: {rel_posix}")

        raw_text, mtime_ns, file_size = self._read_regular_file_bounded(resolved, rel_posix)

        if raw_text is None:
            with self._lock:
                cached = self._cache.get(rel_posix)
                if cached is not None:
                    self._cache.move_to_end(rel_posix)
                    return cached
            raw_text = ""

        doc = parse_document(
            file_path=rel_posix,
            raw_text=raw_text,
            mtime_ns=mtime_ns,
            file_size=file_size,
            config=self.config,
        )

        if self.config.cache.enabled:
            with self._lock:
                self._cache[rel_posix] = doc
                self._cache.move_to_end(rel_posix)
                while len(self._cache) > self.config.cache.max_entries:
                    self._cache.popitem(last=False)
        return doc

    def get_documents(self, paths: list[str] | None = None) -> tuple[list[DocumentRecord], list[str]]:
        """Load all allowed documents under paths, returning (docs, skipped_errors)."""
        docs: list[DocumentRecord] = []
        errors: list[str] = []
        for rel in self.iter_files(paths):
            try:
                docs.append(self.get_document(rel))
            except (OSError, ValueError) as exc:
                errors.append(f"{rel}: {exc}")
        return docs, errors


def re_is_windows_drive(path_str: str) -> bool:
    return len(path_str) >= 2 and path_str[1] == ":" and path_str[0].isalpha()
