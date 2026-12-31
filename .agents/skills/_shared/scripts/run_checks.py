#!/usr/bin/env python3
"""Compact test/lint/build command runner for mk-devteam-lite skills.

Runs a verification command without shell interpolation, strips ANSI noise,
redacts secret-like values, and prints a token-efficient summary:
- On success (exit 0): prints compact summary lines only.
- On failure (exit != 0): collapses vendor/runtime stack frames and trims
  output to high-signal error/failure excerpts.

Full redacted logs are saved under `.runner/checks/<utc-ts>.log` ONLY when
`.runner/` is already ignored by `.gitignore` (unless `--no-log` is passed),
preventing untracked clutter in repositories.
"""

from __future__ import annotations

import argparse
import datetime as dt
import re
import subprocess
import sys
import time
from pathlib import Path

ANSI_ESCAPE_RE = re.compile(r"\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07]*\x07|\r")

SECRET_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"(?i)(authorization\s*[:=]\s*(?:bearer|basic|token)\s+)[^\s\"']+"), r"\1<REDACTED>"),
    (re.compile(r"(?i)((?:api[_-]?key|access[_-]?token|secret[_-]?key|password|passwd|client[_-]?secret)\s*[:=]\s*['\"]?)[^\s'\",;]+"), r"\1<REDACTED>"),
    (re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b"), "<REDACTED_GH_TOKEN>"),
    (re.compile(r"\bsk-[A-Za-z0-9_-]{20,}\b"), "<REDACTED_API_KEY>"),
    (re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "<REDACTED_AWS_KEY>"),
    (re.compile(r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----"), "<REDACTED_PRIVATE_KEY>"),
)

PASS_SUMMARY_RE = re.compile(
    r"(?i)(\b\d+\s+(?:passed|tests?\b|ok\b|specs?\b|assertions?\b)|"
    r"\bRan\s+\d+\s+test|^OK\b|^PASS\b|Test Files|Tests:\s+\d+|"
    r"0\s+errors?|0\s+warnings?|All checks passed|Success|Built in|Done in)"
)

FAIL_SIGNAL_RE = re.compile(
    r"(?i)(\bFAIL(?:ED|URE)?\b|\bERROR\b|Traceback|AssertionError|"
    r"Exception:|error\s+TS\d+|error\[E\d+\]|---\s+FAIL:|panic:|"
    r"^\s*E\s+|^\s*[×✗✘]\s+|Expected:|Received:|assert\s+)"
)

VENDOR_FRAME_RE = re.compile(
    r"(node_modules[/\\]|site-packages[/\\]|\.venv[/\\]|/usr/lib/python|"
    r"internal/modules/|node:internal/|<frozen importlib)"
)

NOISE_PASS_LINE_RE = re.compile(
    r"^\s*(PASS\s+|ok\s+\S+|✓\s+|✔\s+|\[PASS\]|test\s+\S+\s+\.\.\.\s+ok\b)"
)


def strip_ansi(text: str) -> str:
    return ANSI_ESCAPE_RE.sub("", text)


def redact_secrets(text: str) -> str:
    out = text
    for pattern, repl in SECRET_PATTERNS:
        out = pattern.sub(repl, out)
    return out


def is_runner_ignored(root: Path) -> bool:
    gi = root / ".gitignore"
    if not gi.is_file() or gi.is_symlink():
        return False
    try:
        lines = gi.read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError:
        return False
    entries = {
        ln.strip().lstrip("/")
        for ln in lines
        if ln.strip() and not ln.strip().startswith("#")
    }
    return bool(entries & {".runner", ".runner/"})


def save_full_log(root: Path, cmd: list[str], rc: int, duration_s: float, body: str) -> Path | None:
    if not is_runner_ignored(root):
        return None
    ts = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    log_dir = root / ".runner" / "checks"
    try:
        log_dir.mkdir(parents=True, exist_ok=True)
        log_path = log_dir / f"{ts}.log"
        # Avoid collisions if invoked multiple times within the same second.
        idx = 1
        while log_path.exists():
            log_path = log_dir / f"{ts}-{idx}.log"
            idx += 1
        header = (
            f"# command: {redact_secrets(' '.join(cmd))}\n"
            f"# exit_code: {rc}\n"
            f"# duration_s: {duration_s:.2f}\n\n"
        )
        log_path.write_text(header + body, encoding="utf-8")
        return log_path
    except OSError:
        return None


def summarize_pass(lines: list[str], pass_lines: int) -> list[str]:
    non_empty = [ln for ln in lines if ln.strip()]
    if not non_empty:
        return ["(no output)"]
    if len(non_empty) <= pass_lines:
        return non_empty

    matched = [ln for ln in non_empty if PASS_SUMMARY_RE.search(ln)]
    tail = non_empty[-pass_lines:]
    result: list[str] = []
    seen: set[str] = set()
    for ln in matched[-pass_lines:] + tail:
        if ln not in seen:
            result.append(ln)
            seen.add(ln)
    return result[-max(pass_lines, 10):]


def summarize_fail(lines: list[str], max_lines: int, max_chars: int) -> tuple[list[str], int]:
    # Collapse consecutive vendor/runtime stack frames and drop noisy per-test PASS lines.
    collapsed: list[str] = []
    vendor_skipped = 0
    for ln in lines:
        if NOISE_PASS_LINE_RE.match(ln):
            continue
        if VENDOR_FRAME_RE.search(ln):
            vendor_skipped += 1
            continue
        if vendor_skipped:
            collapsed.append(f"  ... ({vendor_skipped} vendor/runtime frame(s) omitted)")
            vendor_skipped = 0
        collapsed.append(ln)
    if vendor_skipped:
        collapsed.append(f"  ... ({vendor_skipped} vendor/runtime frame(s) omitted)")

    total_collapsed = len(collapsed)
    if total_collapsed <= max_lines:
        selected = collapsed
    else:
        # Keep windows around failure signal lines plus the final summary lines.
        keep_indices: set[int] = set()
        for idx, ln in enumerate(collapsed):
            if FAIL_SIGNAL_RE.search(ln):
                for j in range(max(0, idx - 2), min(total_collapsed, idx + 5)):
                    keep_indices.add(j)
        # Always keep the tail (summary / final error).
        for j in range(max(0, total_collapsed - min(20, max_lines // 2)), total_collapsed):
            keep_indices.add(j)

        if not keep_indices:
            selected = collapsed[-max_lines:]
        else:
            ordered = sorted(keep_indices)
            selected = []
            prev = -1
            for idx in ordered:
                if prev != -1 and idx > prev + 1:
                    selected.append(f"... ({idx - prev - 1} line(s) omitted)")
                selected.append(collapsed[idx])
                prev = idx
            if len(selected) > max_lines:
                head_n = max_lines // 2
                tail_n = max_lines - head_n - 1
                omitted = len(selected) - head_n - tail_n
                selected = selected[:head_n] + [f"... ({omitted} line(s) truncated)"] + selected[-tail_n:]

    # Enforce character cap.
    out: list[str] = []
    used = 0
    truncated_lines = 0
    for ln in selected:
        if used + len(ln) + 1 > max_chars:
            truncated_lines += 1
            continue
        out.append(ln)
        used += len(ln) + 1
    if truncated_lines:
        out.append(f"... ({truncated_lines} line(s) omitted by --max-chars={max_chars})")
    return out, max(0, len(lines) - len(out))


def run_command(
    root: Path,
    cmd: list[str],
    *,
    timeout: int,
    pass_lines: int,
    max_lines: int,
    max_chars: int,
    no_log: bool,
) -> tuple[int, str]:
    resolved_root = root.resolve()
    if not resolved_root.is_dir():
        return 2, f"ERROR: Root directory does not exist: {resolved_root}"

    start = time.monotonic()
    timed_out = False
    try:
        proc = subprocess.run(
            cmd,
            cwd=str(resolved_root),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            errors="replace",
            timeout=timeout,
            check=False,
        )
        rc = proc.returncode
        raw_output = proc.stdout or ""
    except subprocess.TimeoutExpired as exc:
        timed_out = True
        rc = 124
        raw = exc.stdout or b""
        raw_output = raw.decode("utf-8", errors="replace") if isinstance(raw, bytes) else str(raw)
    except FileNotFoundError:
        return 127, f"ERROR: Command not found: {cmd[0]}"
    except OSError as exc:
        return 2, f"ERROR: Failed to execute command: {exc}"

    duration_s = time.monotonic() - start
    cleaned = redact_secrets(strip_ansi(raw_output))
    lines = cleaned.splitlines()

    log_path: Path | None = None
    if not no_log and (rc != 0 or len(lines) > pass_lines):
        log_path = save_full_log(resolved_root, cmd, rc, duration_s, cleaned)

    status = "TIMEOUT" if timed_out else ("PASS" if rc == 0 else "FAIL")
    header = [
        f"# Check Result: {status} (exit={rc}, {duration_s:.2f}s, raw_lines={len(lines)})",
        f"- cmd: {redact_secrets(' '.join(cmd))}",
    ]
    if log_path is not None:
        header.append(f"- full_log: {log_path.relative_to(resolved_root).as_posix()}")

    if rc == 0:
        body = summarize_pass(lines, pass_lines)
    else:
        body, _ = summarize_fail(lines, max_lines, max_chars)

    return rc, "\n".join(header + ["## Output"] + body)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Run test/lint/build commands with compact token-efficient output.",
        usage="run_checks.py [--root DIR] [--timeout SEC] [--max-lines N] [--no-log] -- <command> [args...]",
    )
    parser.add_argument("--root", default=".", help="Working directory (default: current directory).")
    parser.add_argument("--timeout", type=int, default=180, help="Command timeout in seconds (default: 180).")
    parser.add_argument("--pass-lines", type=int, default=8, help="Max summary lines on PASS (default: 8).")
    parser.add_argument("--max-lines", type=int, default=80, help="Max output lines on FAIL (default: 80).")
    parser.add_argument("--max-chars", type=int, default=8000, help="Max output chars on FAIL (default: 8000).")
    parser.add_argument("--no-log", action="store_true", help="Do not save full log under .runner/checks/.")
    parser.add_argument("command", nargs=argparse.REMAINDER, help="Command to run (prefix with `--`).")
    args = parser.parse_args(argv)

    cmd = list(args.command)
    if cmd and cmd[0] == "--":
        cmd = cmd[1:]
    if not cmd:
        parser.error("missing command after `--` (example: run_checks.py -- pytest -q)")

    rc, report = run_command(
        Path(args.root),
        cmd,
        timeout=max(1, args.timeout),
        pass_lines=max(1, args.pass_lines),
        max_lines=max(10, args.max_lines),
        max_chars=max(500, args.max_chars),
        no_log=args.no_log,
    )
    print(report)
    return rc


if __name__ == "__main__":
    raise SystemExit(main())
