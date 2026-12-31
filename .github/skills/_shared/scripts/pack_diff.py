#!/usr/bin/env python3
"""Read-only diff, .chg/ checklist, and spec/design context packer for mk-review & mk-auto.

Collects in one compact pass:
- Filtered Git diff (excluding lockfiles, generated/minified artifacts, and .runner/.chg)
- Untracked file previews (excluding sensitive/binary/generated files)
- Active .chg/YYYYMMDD-<slug>.md progress + automatic cross-check against changed files
- Linked docs/spec/ and targeted docs/design/<feature>.md#section excerpts
- Redacted secret-like pattern alerts on changed hunks

Strictly read-only: never mutates files or Git state.
"""

from __future__ import annotations

import argparse
import re
import subprocess
import sys
from fnmatch import fnmatch
from pathlib import Path

MAX_READ_BYTES = 262_144
MAX_DESIGN_EXCERPT_LINES = 60

LOCKFILE_NAMES = frozenset({
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock",
    "bun.lock",
    "bun.lockb",
    "uv.lock",
    "poetry.lock",
    "Pipfile.lock",
    "Cargo.lock",
    "go.sum",
    "Gemfile.lock",
    "composer.lock",
    "pubspec.lock",
    ".terraform.lock.hcl",
})

EXCLUDED_GLOBS = (
    "*.min.js",
    "*.min.css",
    "*.map",
    "*.snap",
    "*.pb.go",
    "*_pb2.py",
    "dist/*",
    "build/*",
    "coverage/*",
    ".runner/*",
    ".chg/*",
    "node_modules/*",
    ".venv/*",
    "__pycache__/*",
)

SENSITIVE_BASENAMES = frozenset({".env", "id_rsa", "id_ed25519"})
SENSITIVE_SUFFIXES = frozenset({".pem", ".key", ".p12", ".pfx", ".jks", ".tfstate", ".backup"})

CHECKBOX_RE = re.compile(r"^\s*[-*]\s+\[([ xX])\]\s+(.*)$")
SOURCE_SPEC_RE = re.compile(r"^\s*[-*]?\s*source_spec:\s*([^\r\n]*)", re.MULTILINE)
TARGET_DESIGN_RE = re.compile(r"^\s*[-*]?\s*target_design:\s*([^\r\n]*)", re.MULTILINE)
FILES_NOTE_RE = re.compile(r"(?:files?|changed)\s*:\s*([^\n]+)", re.IGNORECASE)
HEADING_RE = re.compile(r"^(#{1,6})\s+(.+?)\s*$")

SECRET_DETECTORS: tuple[tuple[str, re.Pattern[str], str], ...] = (
    ("gh_token", re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b"), "<REDACTED_GH_TOKEN>"),
    ("api_key", re.compile(r"\bsk-[A-Za-z0-9_-]{20,}\b"), "<REDACTED_API_KEY>"),
    ("aws_key", re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "<REDACTED_AWS_KEY>"),
    ("private_key", re.compile(r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----"), "<REDACTED_PRIVATE_KEY>"),
    (
        "inline_secret",
        re.compile(r"(?i)((?:api[_-]?key|access[_-]?token|secret[_-]?key|client[_-]?secret|password)\s*[:=]\s*['\"])[A-Za-z0-9_/+=.-]{12,}(['\"])"),
        r"\1<REDACTED>\2",
    ),
)


def is_sensitive_path(rel_path: str) -> bool:
    name = Path(rel_path).name.lower()
    if name in SENSITIVE_BASENAMES or name.startswith(".env."):
        return True
    if any(name.endswith(s) for s in SENSITIVE_SUFFIXES):
        return True
    return ".tfstate" in name


def is_excluded_diff_path(rel_path: str) -> str | None:
    norm = rel_path.replace("\\", "/")
    while norm.startswith("./"):
        norm = norm[2:]
    norm = norm.lstrip("/")
    name = Path(norm).name
    if is_sensitive_path(norm):
        return "sensitive"
    if name in LOCKFILE_NAMES:
        return "lockfile"
    for pat in EXCLUDED_GLOBS:
        if fnmatch(norm, pat) or fnmatch(name, pat):
            return "generated/ephemeral"
    return None


def safe_read_text(path: Path, max_bytes: int = MAX_READ_BYTES) -> str | None:
    if path.is_symlink() or not path.is_file() or is_sensitive_path(path.as_posix()):
        return None
    try:
        with path.open("rb") as fh:
            data = fh.read(max_bytes)
        if b"\x00" in data[:1024]:
            return None
        return data.decode("utf-8", errors="replace")
    except OSError:
        return None


def run_git(root: Path, args: list[str]) -> tuple[int, str]:
    try:
        proc = subprocess.run(
            ["git", *args],
            cwd=str(root),
            capture_output=True,
            text=True,
            errors="replace",
            timeout=15,
            check=False,
        )
        return proc.returncode, proc.stdout
    except (OSError, subprocess.SubprocessError):
        return -1, ""


def slugify_heading(text: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9\s_-]", "", text.strip().lower())
    return re.sub(r"[\s_]+", "-", cleaned).strip("-")


def extract_markdown_section(text: str, anchor: str | None, max_lines: int = MAX_DESIGN_EXCERPT_LINES) -> str:
    lines = text.splitlines()
    if anchor:
        want = slugify_heading(anchor)
        start = -1
        start_level = 0
        for idx, ln in enumerate(lines):
            m = HEADING_RE.match(ln)
            if not m:
                continue
            level = len(m.group(1))
            slug = slugify_heading(m.group(2))
            if start == -1:
                if slug == want or want in slug:
                    start = idx
                    start_level = level
            elif level <= start_level:
                section = lines[start:idx]
                if len(section) > max_lines:
                    return "\n".join(section[:max_lines] + [f"... ({len(section) - max_lines} line(s) truncated)"])
                return "\n".join(section)
        if start != -1:
            section = lines[start:]
            if len(section) > max_lines:
                return "\n".join(section[:max_lines] + [f"... ({len(section) - max_lines} line(s) truncated)"])
            return "\n".join(section)

    if len(lines) <= max_lines:
        return "\n".join(lines)
    return "\n".join(lines[:max_lines] + [f"... ({len(lines) - max_lines} line(s) truncated)"])


def parse_doc_refs(raw: str) -> list[tuple[str, str | None]]:
    text = raw.strip()
    if not text or text.startswith("#"):
        return []
    refs: list[tuple[str, str | None]] = []
    for item in text.split(","):
        cleaned = item.strip().strip("`'\"")
        if not cleaned or cleaned.startswith("#") or cleaned.lower() in {"none", "tbd", "-"}:
            continue
        if "#" in cleaned:
            p, anchor = cleaned.split("#", 1)
            refs.append((p.strip(), anchor.strip() or None))
        else:
            refs.append((cleaned, None))
    return refs


def parse_chg_file(root: Path, chg_path: Path) -> dict[str, object]:
    text = safe_read_text(chg_path) or ""
    done_items: list[str] = []
    open_items: list[str] = []
    referenced_files: set[str] = set()

    for ln in text.splitlines():
        m = CHECKBOX_RE.match(ln)
        if not m:
            continue
        mark, body = m.group(1), m.group(2).strip()
        if mark.lower() == "x":
            done_items.append(body)
        else:
            open_items.append(body)
        fm = FILES_NOTE_RE.search(body)
        if fm:
            for token in re.split(r"[,\s]+", fm.group(1).strip()):
                candidate = token.strip("`'\"()[].,;")
                if candidate and ("/" in candidate or "." in candidate) and not candidate.startswith("http"):
                    while candidate.startswith("./"):
                        candidate = candidate[2:]
                    referenced_files.add(candidate.lstrip("/"))

    spec_refs: list[tuple[str, str | None]] = []
    for sm in SOURCE_SPEC_RE.finditer(text):
        spec_refs.extend(parse_doc_refs(sm.group(1)))

    design_refs: list[tuple[str, str | None]] = []
    for dm in TARGET_DESIGN_RE.finditer(text):
        design_refs.extend(parse_doc_refs(dm.group(1)))

    return {
        "path": chg_path.relative_to(root).as_posix(),
        "done": len(done_items),
        "open": len(open_items),
        "total": len(done_items) + len(open_items),
        "open_items": open_items,
        "referenced_files": sorted(referenced_files),
        "spec_refs": spec_refs,
        "design_refs": design_refs,
    }


def redact_and_scan_lines(rel_path: str, lines: list[str]) -> tuple[list[str], list[str]]:
    alerts: list[str] = []
    redacted_lines: list[str] = []
    for idx, ln in enumerate(lines, 1):
        out = ln
        # Only flag added lines in unified diffs or raw untracked content.
        check_secret = not (ln.startswith("-") and not ln.startswith("---"))
        for label, pat, repl in SECRET_DETECTORS:
            if pat.search(out):
                if check_secret:
                    alerts.append(f"{rel_path}:{idx} ({label})")
                out = pat.sub(repl, out)
        redacted_lines.append(out)
    return redacted_lines, alerts


def split_unified_diff(diff_text: str) -> list[tuple[str, list[str]]]:
    sections: list[tuple[str, list[str]]] = []
    cur_path: str | None = None
    cur_lines: list[str] = []
    for ln in diff_text.splitlines():
        if ln.startswith("diff --git "):
            if cur_path is not None:
                sections.append((cur_path, cur_lines))
            parts = ln.split(" b/", 1)
            cur_path = parts[1].strip() if len(parts) == 2 else ln
            cur_lines = [ln]
        elif cur_path is not None:
            cur_lines.append(ln)
    if cur_path is not None:
        sections.append((cur_path, cur_lines))
    return sections


def resolve_doc_path(root: Path, rel: str) -> Path | None:
    candidate = (root / rel).resolve()
    try:
        candidate.relative_to(root)
    except ValueError:
        return None
    if candidate.is_symlink() or not candidate.is_file():
        return None
    return candidate


def pack_context(
    root: Path,
    *,
    git_range: str | None,
    chg_arg: str | None,
    max_diff_lines: int,
    max_file_lines: int,
    no_git: bool,
) -> str:
    resolved_root = root.resolve()
    if not resolved_root.is_dir():
        raise ValueError(f"Root directory does not exist: {resolved_root}")

    # 1. Discover .chg/ files
    chg_entries: list[dict[str, object]] = []
    if chg_arg:
        chg_p = resolve_doc_path(resolved_root, chg_arg)
        if chg_p is None:
            raise ValueError(f"Checklist file not found or outside root: {chg_arg}")
        chg_entries.append(parse_chg_file(resolved_root, chg_p))
    else:
        chg_dir = resolved_root / ".chg"
        if chg_dir.is_dir() and not chg_dir.is_symlink():
            for p in sorted(chg_dir.glob("*.md")):
                if p.is_file() and not p.is_symlink():
                    chg_entries.append(parse_chg_file(resolved_root, p))

    # 2. Collect Git diffs & untracked files
    is_git = False
    changed_files: list[str] = []
    excluded_files: list[str] = []
    diff_blocks: list[tuple[str, list[str]]] = []
    untracked_files: list[str] = []
    secret_alerts: list[str] = []

    if not no_git and (resolved_root / ".git").exists():
        rc_top, _ = run_git(resolved_root, ["rev-parse", "--show-toplevel"])
        if rc_top == 0:
            is_git = True
            if git_range:
                rc_d, raw_diff = run_git(resolved_root, ["diff", "--no-color", git_range])
                if rc_d != 0:
                    raise ValueError(f"git diff failed for range: {git_range}")
                raw_sections = split_unified_diff(raw_diff)
            else:
                _, staged = run_git(resolved_root, ["diff", "--no-color", "--cached"])
                _, unstaged = run_git(resolved_root, ["diff", "--no-color"])
                raw_sections = split_unified_diff(staged) + split_unified_diff(unstaged)
                rc_u, u_out = run_git(resolved_root, ["ls-files", "--others", "--exclude-standard"])
                if rc_u == 0:
                    untracked_files = sorted(ln.strip() for ln in u_out.splitlines() if ln.strip())

            seen_changed: set[str] = set()
            for rel_path, lines in raw_sections:
                reason = is_excluded_diff_path(rel_path)
                if reason:
                    excluded_files.append(f"{rel_path} ({reason})")
                    continue
                if rel_path not in seen_changed:
                    changed_files.append(rel_path)
                    seen_changed.add(rel_path)
                redacted, alerts = redact_and_scan_lines(rel_path, lines)
                secret_alerts.extend(alerts)
                diff_blocks.append((rel_path, redacted))

            for rel_path in untracked_files:
                reason = is_excluded_diff_path(rel_path)
                if reason:
                    excluded_files.append(f"{rel_path} (untracked, {reason})")
                    continue
                if rel_path not in seen_changed:
                    changed_files.append(rel_path)
                    seen_changed.add(rel_path)
                fpath = resolve_doc_path(resolved_root, rel_path)
                text = safe_read_text(fpath) if fpath else None
                if text is None:
                    diff_blocks.append((rel_path, [f"--- /dev/null", f"+++ b/{rel_path}", "(binary or unreadable)"]))
                else:
                    raw_lines = [f"+{ln}" for ln in text.splitlines()]
                    redacted, alerts = redact_and_scan_lines(rel_path, raw_lines)
                    secret_alerts.extend(alerts)
                    diff_blocks.append((rel_path, ["--- /dev/null", f"+++ b/{rel_path}", *redacted]))

    # 3. Build output
    out: list[str] = ["# Review Context Pack (read-only)"]
    mode_label = f"git range `{git_range}`" if (is_git and git_range) else ("git working tree" if is_git else "non-git")
    out.append(f"- mode: {mode_label} | changed_files={len(changed_files)} | excluded_noise={len(excluded_files)}")
    if excluded_files:
        out.append("- excluded: " + ", ".join(excluded_files[:20]))
    if secret_alerts:
        out.append("- secret_alerts (values redacted): " + ", ".join(secret_alerts[:15]))

    # 4. .chg/ summary & cross-check
    if chg_entries:
        out.append("\n## Active .chg/ Checklists & Diff Alignment")
        changed_set = set(changed_files)
        for entry in chg_entries:
            out.append(f"- {entry['path']}: {entry['done']}/{entry['total']} checked")
            open_items = entry["open_items"]
            assert isinstance(open_items, list)
            for item in open_items[:10]:
                out.append(f"  - [ ] {item}")
            refs = entry["referenced_files"]
            assert isinstance(refs, list)
            if is_git and refs:
                ref_set = set(refs)
                missing_in_diff = sorted(ref_set - changed_set)
                unlisted_in_chg = sorted(
                    f for f in (changed_set - ref_set)
                    if not f.startswith("docs/")
                )
                if missing_in_diff:
                    out.append("  - alignment_warn (in .chg/ but not in diff): " + ", ".join(missing_in_diff[:10]))
                if unlisted_in_chg:
                    out.append("  - alignment_note (in diff but not listed in .chg/): " + ", ".join(unlisted_in_chg[:10]))

    # 5. Linked spec & design excerpts
    spec_refs: list[tuple[str, str | None]] = []
    design_refs: list[tuple[str, str | None]] = []
    for entry in chg_entries:
        spec_refs.extend(entry["spec_refs"])  # type: ignore[arg-type]
        design_refs.extend(entry["design_refs"])  # type: ignore[arg-type]

    # Also discover open docs/spec/*.md if none referenced via .chg/
    if not spec_refs:
        spec_dir = resolved_root / "docs" / "spec"
        if spec_dir.is_dir() and not spec_dir.is_symlink():
            for p in sorted(spec_dir.glob("*.md"))[:3]:
                if p.is_file() and not p.is_symlink():
                    spec_refs.append((p.relative_to(resolved_root).as_posix(), None))

    seen_refs: set[tuple[str, str | None]] = set()
    doc_excerpts: list[tuple[str, str]] = []
    for rel, anchor in spec_refs + design_refs:
        key = (rel, anchor)
        if key in seen_refs:
            continue
        seen_refs.add(key)
        fpath = resolve_doc_path(resolved_root, rel)
        if fpath is None:
            doc_excerpts.append((f"{rel}#{anchor}" if anchor else rel, "(missing file)"))
            continue
        text = safe_read_text(fpath)
        if text is None:
            continue
        label = f"{rel}#{anchor}" if anchor else rel
        doc_excerpts.append((label, extract_markdown_section(text, anchor)))

    if doc_excerpts:
        out.append("\n## Linked Spec / Design Excerpts")
        for label, snippet in doc_excerpts[:6]:
            out.append(f"### {label}")
            out.append(snippet)

    # 6. Diff summary & bounded hunks
    out.append("\n## Changed Files & Filtered Diff")
    if not diff_blocks:
        out.append("(no diff changes in scope)")
        return "\n".join(out)

    out.append("- files: " + ", ".join(changed_files[:40]))
    remaining = max_diff_lines
    for rel_path, lines in diff_blocks:
        if remaining <= 0:
            out.append(f"... (diff budget --max-diff-lines={max_diff_lines} reached; inspect remaining files directly)")
            break
        cap = min(max_file_lines, remaining)
        out.append(f"\n### {rel_path}")
        if len(lines) <= cap:
            out.extend(lines)
            remaining -= len(lines)
        else:
            out.extend(lines[:cap])
            out.append(f"... ({len(lines) - cap} line(s) truncated for {rel_path})")
            remaining -= cap

    return "\n".join(out)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Pack filtered diff, .chg/ checklists, and spec/design context for review.")
    parser.add_argument("--root", default=".", help="Project root directory (default: current directory).")
    parser.add_argument("--range", dest="git_range", default=None, help="Optional Git diff range (e.g. main..HEAD).")
    parser.add_argument("--chg", default=None, help="Optional explicit .chg/YYYYMMDD-<slug>.md path.")
    parser.add_argument("--max-diff-lines", type=int, default=300, help="Max total diff lines (default: 300).")
    parser.add_argument("--max-file-lines", type=int, default=80, help="Max diff lines per file (default: 80).")
    parser.add_argument("--no-git", action="store_true", help="Skip Git inspection and pack .chg/ + docs only.")
    args = parser.parse_args(argv)

    try:
        output = pack_context(
            Path(args.root),
            git_range=args.git_range,
            chg_arg=args.chg,
            max_diff_lines=max(20, args.max_diff_lines),
            max_file_lines=max(10, args.max_file_lines),
            no_git=args.no_git,
        )
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

    print(output)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
