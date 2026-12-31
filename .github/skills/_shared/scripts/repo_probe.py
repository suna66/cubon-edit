#!/usr/bin/env python3
"""Read-only repository probe for mk-devteam-lite skills.

Collects workspace structure, detected stacks/IaC/CI, documented commands,
read-only Git state, and mk-devteam-lite doc/hygiene status in one compact pass
to minimize LLM exploration tokens.

Safety guarantees:
- Strictly read-only: never modifies files, Git state, or installs anything.
- Zero network access and zero project code execution.
- Never reads secret/state files (.env*, *.tfstate*, *.pem, *.key, etc.).
- Refuses symlinks escaping root and caps per-file read sizes.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import tomllib
from collections import Counter
from pathlib import Path

MAX_READ_BYTES = 262_144  # 256 KiB per inspected manifest/doc file
MAX_SCAN_FILES = 10_000
MAX_DIRTY_ENTRIES = 10

EXCLUDED_DIRS = frozenset({
    ".git",
    ".hg",
    ".svn",
    ".venv",
    "venv",
    "env",
    "node_modules",
    "vendor",
    "dist",
    "build",
    "out",
    "target",
    ".next",
    ".nuxt",
    ".svelte-kit",
    ".turbo",
    ".cache",
    "coverage",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    ".eggs",
    ".gradle",
    ".idea",
    ".vscode",
    ".serena",
    ".runner",
    ".chg",
    ".mcp",
    ".agents",
    ".claude",
    "Pods",
    ".dart_tool",
})

EXCLUDED_REL_DIRS = frozenset({
    ".github/skills",
    ".github/instructions",
})

EXT_TO_LANG = {
    ".py": "Python",
    ".ts": "TypeScript",
    ".tsx": "TypeScript",
    ".js": "JavaScript",
    ".jsx": "JavaScript",
    ".mjs": "JavaScript",
    ".cjs": "JavaScript",
    ".go": "Go",
    ".rs": "Rust",
    ".java": "Java",
    ".kt": "Kotlin",
    ".kts": "Kotlin",
    ".swift": "Swift",
    ".c": "C",
    ".h": "C/C++",
    ".cpp": "C++",
    ".cc": "C++",
    ".hpp": "C++",
    ".cs": "C#",
    ".rb": "Ruby",
    ".php": "PHP",
    ".dart": "Dart",
    ".sh": "Shell",
    ".bash": "Shell",
    ".zsh": "Shell",
    ".ps1": "PowerShell",
    ".sql": "SQL",
    ".tf": "Terraform",
    ".tfvars": "Terraform",
    ".bicep": "Bicep",
    ".md": "Markdown",
    ".yaml": "YAML",
    ".yml": "YAML",
    ".json": "JSON",
}

MANIFEST_NAMES = frozenset({
    "package.json",
    "pyproject.toml",
    "requirements.txt",
    "setup.py",
    "setup.cfg",
    "Pipfile",
    "go.mod",
    "Cargo.toml",
    "pom.xml",
    "build.gradle",
    "build.gradle.kts",
    "Gemfile",
    "composer.json",
    "pubspec.yaml",
    "Makefile",
    "CMakeLists.txt",
    "cdk.json",
    "Dockerfile",
    "docker-compose.yml",
    "docker-compose.yaml",
    "compose.yml",
    "compose.yaml",
})

LOCKFILE_NAMES = frozenset({
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock",
    "bun.lockb",
    "bun.lock",
    "uv.lock",
    "poetry.lock",
    "Pipfile.lock",
    "go.sum",
    "Cargo.lock",
    "Gemfile.lock",
    "composer.lock",
    "pubspec.lock",
    ".terraform.lock.hcl",
})

SENSITIVE_BASENAMES = frozenset({".env", "id_rsa", "id_ed25519"})
SENSITIVE_SUFFIXES = frozenset({".pem", ".key", ".p12", ".pfx", ".jks", ".tfstate", ".backup"})

CHECKBOX_OPEN_RE = re.compile(r"^\s*[-*]\s+\[\s\]\s+", re.MULTILINE)
CHECKBOX_DONE_RE = re.compile(r"^\s*[-*]\s+\[[xX]\]\s+", re.MULTILINE)
MAKEFILE_TARGET_RE = re.compile(r"^([a-zA-Z0-9][a-zA-Z0-9_.-]*)\s*:(?!=)")
LANG_HEADING_RE = re.compile(r"^##\s+Language\b.*$", re.MULTILINE | re.IGNORECASE)

DISALLOWED_DIRS = (
    "docs/adr",
    "docs/changes",
    "docs/review",
    "docs/issues",
    "docs/qa/executions",
)


def _is_sensitive_path(path: Path) -> bool:
    name = path.name.lower()
    if name in SENSITIVE_BASENAMES or name.startswith(".env."):
        return True
    if any(name.endswith(suf) for suf in SENSITIVE_SUFFIXES):
        return True
    return ".tfstate" in name


def _safe_read_text(path: Path, max_bytes: int = MAX_READ_BYTES) -> str | None:
    if path.is_symlink() or not path.is_file() or _is_sensitive_path(path):
        return None
    try:
        with path.open("rb") as fh:
            data = fh.read(max_bytes)
        if b"\x00" in data[:1024]:
            return None
        return data.decode("utf-8", errors="replace")
    except OSError:
        return None


def _run_git_readonly(root: Path, args: list[str]) -> tuple[int, str]:
    try:
        proc = subprocess.run(
            ["git", *args],
            cwd=str(root),
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
        return proc.returncode, proc.stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return -1, ""


def probe_git(root: Path) -> dict[str, object]:
    git_dir = root / ".git"
    if not git_dir.exists():
        return {"is_git_repo": False}

    rc_top, top = _run_git_readonly(root, ["rev-parse", "--show-toplevel"])
    if rc_top != 0:
        return {"is_git_repo": False}

    rc_head, _ = _run_git_readonly(root, ["rev-parse", "--verify", "HEAD"])
    has_commits = rc_head == 0

    rc_branch, branch = _run_git_readonly(root, ["branch", "--show-current"])
    if rc_branch != 0 or not branch:
        rc_sym, sym = _run_git_readonly(root, ["symbolic-ref", "--short", "HEAD"])
        branch = sym if rc_sym == 0 and sym else ("(detached)" if has_commits else "(unborn)")

    rc_status, status_out = _run_git_readonly(root, ["status", "--porcelain"])
    dirty_lines = [ln.strip() for ln in status_out.splitlines() if ln.strip()] if rc_status == 0 else []

    return {
        "is_git_repo": True,
        "repo_root": top,
        "has_commits": has_commits,
        "branch": branch,
        "dirty_count": len(dirty_lines),
        "dirty_sample": dirty_lines[:MAX_DIRTY_ENTRIES],
    }


def probe_gitignore(root: Path) -> dict[str, object]:
    gi = root / ".gitignore"
    text = _safe_read_text(gi)
    if text is None:
        return {"exists": False, "ignores_runner": False, "ignores_chg": False}
    entries = {
        ln.strip().lstrip("/")
        for ln in text.splitlines()
        if ln.strip() and not ln.strip().startswith("#")
    }
    return {
        "exists": True,
        "ignores_runner": bool(entries & {".runner", ".runner/"}),
        "ignores_chg": bool(entries & {".chg", ".chg/"}),
    }


def probe_top_level(scan_root: Path) -> list[str]:
    items: list[str] = []
    try:
        entries = sorted(scan_root.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower()))
    except OSError:
        return items
    for entry in entries:
        if entry.name in EXCLUDED_DIRS:
            continue
        suffix = "/" if entry.is_dir() and not entry.is_symlink() else ""
        items.append(f"{entry.name}{suffix}")
    return items[:40]


def scan_workspace(root: Path, scan_root: Path) -> dict[str, object]:
    lang_counts: Counter[str] = Counter()
    manifests: list[str] = []
    lockfiles: list[str] = []
    ci_files: list[str] = []
    iac_signals: set[str] = set()
    mobile_signals: set[str] = set()
    test_dirs: set[str] = set()
    file_count = 0
    truncated = False

    for dirpath, dirnames, filenames in os.walk(scan_root, followlinks=False):
        cur = Path(dirpath)
        rel_dir = cur.relative_to(root).as_posix()
        filtered_dirs: list[str] = []
        for d in sorted(dirnames):
            if d in EXCLUDED_DIRS or (cur / d).is_symlink():
                continue
            child_rel = d if rel_dir == "." else f"{rel_dir}/{d}"
            if child_rel in EXCLUDED_REL_DIRS:
                continue
            filtered_dirs.append(d)
        dirnames[:] = filtered_dirs
        lower_dir = cur.name.lower()
        if lower_dir in {"test", "tests", "__tests__", "spec"} and rel_dir != ".":
            test_dirs.add(rel_dir)

        for fname in sorted(filenames):
            fpath = cur / fname
            if fpath.is_symlink():
                continue
            file_count += 1
            if file_count > MAX_SCAN_FILES:
                truncated = True
                break
            rel = fpath.relative_to(root).as_posix()
            low = fname.lower()
            ext = fpath.suffix.lower()

            if ext in EXT_TO_LANG:
                lang_counts[EXT_TO_LANG[ext]] += 1

            if fname in MANIFEST_NAMES or low.endswith(".csproj") or low.startswith("dockerfile"):
                manifests.append(rel)
            if fname in LOCKFILE_NAMES:
                lockfiles.append(rel)

            if ".github/workflows/" in rel and ext in {".yml", ".yaml"}:
                ci_files.append(rel)
            elif fname in {".gitlab-ci.yml", "azure-pipelines.yml", "Jenkinsfile"}:
                ci_files.append(rel)

            # IaC / Cloud detection
            if ext in {".tf", ".tfvars"} or low.endswith(".tf.json"):
                iac_signals.add("Terraform/OpenTofu")
            if fname == "cdk.json":
                iac_signals.add("AWS CDK")
            if ext == ".bicep":
                iac_signals.add("Azure Bicep")
            if low in {"dockerfile", "docker-compose.yml", "docker-compose.yaml", "compose.yml", "compose.yaml"} or low.startswith("dockerfile."):
                iac_signals.add("Docker")
            if ext in {".yml", ".yaml", ".json"} and ("k8s" in rel.lower() or "helm" in rel.lower() or fname == "Chart.yaml"):
                iac_signals.add("Kubernetes/Helm")
            if ext in {".yml", ".yaml", ".json"} and any(k in rel.lower() for k in ("cloudformation", "cfn", "sam", "template.y")):
                text = _safe_read_text(fpath, max_bytes=8192)
                if text and "AWSTemplateFormatVersion" in text:
                    iac_signals.add("AWS CloudFormation")
            if ext == ".json" and any(k in rel.lower() for k in ("arm", "azure", "deploy")):
                text = _safe_read_text(fpath, max_bytes=8192)
                if text and "schema.management.azure.com" in text:
                    iac_signals.add("Azure ARM")
            if ext == ".tf":
                text = _safe_read_text(fpath, max_bytes=16384)
                if text:
                    if 'provider "aws"' in text or "aws_" in text:
                        iac_signals.add("AWS (Terraform)")
                    if 'provider "azurerm"' in text or "azurerm_" in text:
                        iac_signals.add("Azure (Terraform)")
                    if 'provider "google"' in text or "google_" in text:
                        iac_signals.add("GCP (Terraform)")

            # Mobile detection
            if fname == "pubspec.yaml":
                mobile_signals.add("Flutter")
            elif fname == "Podfile" or low.endswith(".xcodeproj"):
                mobile_signals.add("iOS")
            elif fname == "AndroidManifest.xml":
                mobile_signals.add("Android")
        if truncated:
            break

    # Check package.json for React Native / CDK / frameworks
    for m_rel in manifests[:10]:
        if Path(m_rel).name == "package.json":
            text = _safe_read_text(root / m_rel)
            if text:
                try:
                    pkg = json.loads(text)
                    deps = {**(pkg.get("dependencies") or {}), **(pkg.get("devDependencies") or {})}
                    if "aws-cdk-lib" in deps or "aws-cdk" in deps:
                        iac_signals.add("AWS CDK")
                    if "react-native" in deps or "expo" in deps:
                        mobile_signals.add("React Native")
                except (ValueError, TypeError):
                    pass

    return {
        "files_scanned": min(file_count, MAX_SCAN_FILES),
        "truncated": truncated,
        "languages": dict(lang_counts.most_common(10)),
        "manifests": manifests[:30],
        "lockfiles": lockfiles[:20],
        "ci_files": ci_files[:15],
        "iac_platforms": sorted(iac_signals),
        "mobile_platforms": sorted(mobile_signals),
        "test_dirs": sorted(test_dirs)[:15],
    }


def extract_commands(root: Path, manifests: list[str]) -> dict[str, object]:
    commands: dict[str, object] = {}

    # package.json scripts
    pkg_scripts: dict[str, dict[str, str]] = {}
    for m_rel in manifests:
        if Path(m_rel).name == "package.json" and len(pkg_scripts) < 4:
            text = _safe_read_text(root / m_rel)
            if not text:
                continue
            try:
                data = json.loads(text)
                scripts = data.get("scripts")
                if isinstance(scripts, dict) and scripts:
                    pkg_scripts[m_rel] = {
                        str(k): str(v)[:100] for k, v in list(scripts.items())[:15]
                    }
            except (ValueError, TypeError):
                pass
    if pkg_scripts:
        commands["npm_scripts"] = pkg_scripts

    # pyproject.toml tools & scripts
    py_info: dict[str, dict[str, object]] = {}
    for m_rel in manifests:
        if Path(m_rel).name == "pyproject.toml" and len(py_info) < 4:
            text = _safe_read_text(root / m_rel)
            if not text:
                continue
            try:
                data = tomllib.loads(text)
                info: dict[str, object] = {}
                proj_scripts = (data.get("project") or {}).get("scripts")
                if isinstance(proj_scripts, dict) and proj_scripts:
                    info["scripts"] = list(proj_scripts.keys())[:10]
                tools = data.get("tool")
                if isinstance(tools, dict) and tools:
                    info["tools"] = sorted(str(k) for k in tools.keys())[:15]
                if info:
                    py_info[m_rel] = info
            except (ValueError, tomllib.TOMLDecodeError):
                pass
    if py_info:
        commands["pyproject"] = py_info

    # Makefile targets
    make_targets: dict[str, list[str]] = {}
    for m_rel in manifests:
        if Path(m_rel).name == "Makefile" and len(make_targets) < 3:
            text = _safe_read_text(root / m_rel)
            if not text:
                continue
            targets = [
                m.group(1)
                for ln in text.splitlines()
                if (m := MAKEFILE_TARGET_RE.match(ln)) and not m.group(1).startswith(".")
            ]
            if targets:
                make_targets[m_rel] = targets[:20]
    if make_targets:
        commands["make_targets"] = make_targets

    return commands


def probe_mk_docs(root: Path, gitignore: dict[str, object]) -> dict[str, object]:
    agents_md = root / "AGENTS.md"
    agents_info: dict[str, object] = {"exists": agents_md.is_file() and not agents_md.is_symlink()}
    if agents_info["exists"]:
        text = _safe_read_text(agents_md) or ""
        m = LANG_HEADING_RE.search(text)
        if m:
            snippet_lines = text[m.start():].splitlines()[:6]
            agents_info["language_section"] = " | ".join(
                ln.strip() for ln in snippet_lines[1:] if ln.strip() and not ln.startswith("#")
            )[:200]

    def list_md(rel_dir: str) -> list[str]:
        d = root / rel_dir
        if not d.is_dir() or d.is_symlink():
            return []
        return sorted(
            p.relative_to(root).as_posix()
            for p in d.glob("*.md")
            if p.is_file() and not p.is_symlink()
        )

    chg_items: list[dict[str, object]] = []
    chg_dir = root / ".chg"
    if chg_dir.is_dir() and not chg_dir.is_symlink():
        for p in sorted(chg_dir.glob("*.md")):
            if not p.is_file() or p.is_symlink():
                continue
            text = _safe_read_text(p) or ""
            open_c = len(CHECKBOX_OPEN_RE.findall(text))
            done_c = len(CHECKBOX_DONE_RE.findall(text))
            chg_items.append({
                "path": p.relative_to(root).as_posix(),
                "done": done_c,
                "total": open_c + done_c,
            })

    hygiene_warnings: list[str] = []
    if not gitignore["exists"]:
        hygiene_warnings.append(".gitignore missing")
    else:
        if not gitignore["ignores_runner"]:
            hygiene_warnings.append(".gitignore does not ignore .runner/")
        if not gitignore["ignores_chg"]:
            hygiene_warnings.append(".gitignore does not ignore .chg/")
    for rel_dir in DISALLOWED_DIRS:
        d = root / rel_dir
        if d.is_dir() and not d.is_symlink() and any(d.iterdir()):
            hygiene_warnings.append(f"disallowed dir non-empty: {rel_dir}/")

    reverse_dir = root / "docs" / "reverse"
    reverse_files = (
        sorted(p.relative_to(root).as_posix() for p in reverse_dir.rglob("*.md") if p.is_file() and not p.is_symlink())
        if reverse_dir.is_dir() and not reverse_dir.is_symlink()
        else []
    )

    return {
        "agents_md": agents_info,
        "design_docs": list_md("docs/design"),
        "open_specs": list_md("docs/spec"),
        "qa_docs": list_md("docs/qa"),
        "reverse_docs": reverse_files[:20],
        "open_chg": chg_items,
        "hygiene_warnings": hygiene_warnings,
    }


def format_compact(report: dict[str, object]) -> str:
    lines: list[str] = ["# Repo Probe (read-only)"]
    lines.append(f"- root: {report['root']}")
    if report.get("target") and report["target"] != ".":
        lines.append(f"- target: {report['target']}")

    git = report["git"]
    assert isinstance(git, dict)
    if git.get("is_git_repo"):
        state = "existing" if git.get("has_commits") else "new(0 commits)"
        lines.append(
            f"- git: {state} | branch={git.get('branch')} | dirty={git.get('dirty_count')}"
        )
        sample = git.get("dirty_sample")
        if isinstance(sample, list) and sample:
            lines.append(f"  - dirty_sample: {', '.join(sample)}")
    else:
        lines.append("- git: not a git repository")

    gi = report["gitignore"]
    assert isinstance(gi, dict)
    lines.append(
        f"- gitignore: exists={gi['exists']}, .runner={gi['ignores_runner']}, .chg={gi['ignores_chg']}"
    )

    top = report["top_level"]
    assert isinstance(top, list)
    if top:
        lines.append(f"- top_level: {', '.join(top)}")

    scan = report["scan"]
    assert isinstance(scan, dict)
    trunc = " (truncated)" if scan["truncated"] else ""
    lines.append(f"- files_scanned: {scan['files_scanned']}{trunc}")
    langs = scan["languages"]
    if isinstance(langs, dict) and langs:
        lines.append("- languages: " + ", ".join(f"{k}({v})" for k, v in langs.items()))
    if scan["manifests"]:
        lines.append("- manifests: " + ", ".join(scan["manifests"]))
    if scan["lockfiles"]:
        lines.append("- lockfiles: " + ", ".join(scan["lockfiles"]))
    if scan["ci_files"]:
        lines.append("- ci: " + ", ".join(scan["ci_files"]))
    if scan["iac_platforms"]:
        lines.append("- iac_platforms: " + ", ".join(scan["iac_platforms"]))
    if scan["mobile_platforms"]:
        lines.append("- mobile_platforms: " + ", ".join(scan["mobile_platforms"]))
    if scan["test_dirs"]:
        lines.append("- test_dirs: " + ", ".join(scan["test_dirs"]))

    cmds = report["commands"]
    assert isinstance(cmds, dict)
    if cmds:
        lines.append("## Documented Commands")
        for m_rel, scripts in (cmds.get("npm_scripts") or {}).items():
            pairs = ", ".join(f"{k}=`{v}`" for k, v in scripts.items())
            lines.append(f"- {m_rel}: {pairs}")
        for m_rel, info in (cmds.get("pyproject") or {}).items():
            parts = []
            if "scripts" in info:
                parts.append("scripts=" + ",".join(info["scripts"]))
            if "tools" in info:
                parts.append("tools=" + ",".join(info["tools"]))
            lines.append(f"- {m_rel}: " + "; ".join(parts))
        for m_rel, targets in (cmds.get("make_targets") or {}).items():
            lines.append(f"- {m_rel} targets: " + ", ".join(targets))

    mk = report["mk_docs"]
    assert isinstance(mk, dict)
    lines.append("## mk-devteam-lite State")
    ag = mk["agents_md"]
    assert isinstance(ag, dict)
    lang_note = f" ({ag['language_section']})" if ag.get("language_section") else ""
    lines.append(f"- AGENTS.md: {'present' if ag['exists'] else 'absent'}{lang_note}")
    lines.append("- docs/design: " + (", ".join(mk["design_docs"]) if mk["design_docs"] else "none"))
    lines.append("- docs/spec (open): " + (", ".join(mk["open_specs"]) if mk["open_specs"] else "none"))
    lines.append("- docs/qa: " + (", ".join(mk["qa_docs"]) if mk["qa_docs"] else "none"))
    if mk["reverse_docs"]:
        lines.append("- docs/reverse: " + ", ".join(mk["reverse_docs"]))
    if mk["open_chg"]:
        chg_str = ", ".join(f"{c['path']} ({c['done']}/{c['total']})" for c in mk["open_chg"])
        lines.append(f"- .chg (open): {chg_str}")
    else:
        lines.append("- .chg (open): none")
    if mk["hygiene_warnings"]:
        lines.append("- hygiene_warnings: " + "; ".join(mk["hygiene_warnings"]))

    return "\n".join(lines)


def build_report(root: Path, target: str | None = None) -> dict[str, object]:
    resolved_root = root.resolve()
    if not resolved_root.is_dir():
        raise ValueError(f"Root directory does not exist: {resolved_root}")

    if target:
        scan_root = (resolved_root / target).resolve()
        try:
            scan_root.relative_to(resolved_root)
        except ValueError as exc:
            raise ValueError(f"Target escapes root directory: {target}") from exc
        if not scan_root.is_dir():
            raise ValueError(f"Target directory does not exist: {scan_root}")
        rel_target = scan_root.relative_to(resolved_root).as_posix()
    else:
        scan_root = resolved_root
        rel_target = "."

    gitignore = probe_gitignore(resolved_root)
    scan = scan_workspace(resolved_root, scan_root)
    manifests = scan["manifests"]
    assert isinstance(manifests, list)

    return {
        "root": resolved_root.as_posix(),
        "target": rel_target,
        "git": probe_git(resolved_root),
        "gitignore": gitignore,
        "top_level": probe_top_level(scan_root),
        "scan": scan,
        "commands": extract_commands(resolved_root, manifests),
        "mk_docs": probe_mk_docs(resolved_root, gitignore),
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Read-only repository probe for mk-devteam-lite skills.")
    parser.add_argument("--root", default=".", help="Project root directory (default: current directory).")
    parser.add_argument("--target", default=None, help="Optional subdirectory relative to --root to scan.")
    parser.add_argument(
        "--format",
        choices=("compact", "json"),
        default="compact",
        help="Output format (default: compact).",
    )
    args = parser.parse_args(argv)

    try:
        report = build_report(Path(args.root), args.target)
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

    if args.format == "json":
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print(format_compact(report))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
