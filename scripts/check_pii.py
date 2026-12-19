#!/usr/bin/env python3
"""Scan tracked text files for customer PII and credential patterns.

This is a guardrail, not a DLP product. It catches common phone/email/PAN/
GSTIN/token/private-key shapes before they enter git or a log file.

Run from the repository root:

    python3 scripts/check_pii.py --all
    python3 scripts/check_pii.py --staged
    python3 scripts/check_pii.py --path backend/app
    python3 scripts/check_pii.py --logs logs

Exit code 1 means a finding. Output masks the matched value.
"""

from __future__ import annotations

import argparse
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SKIP_SUFFIXES = {
    ".png", ".jpg", ".jpeg", ".webp", ".gif", ".pdf", ".docx", ".xlsx",
    ".zip", ".gz", ".ttf", ".woff", ".woff2", ".ico", ".so", ".dylib",
    ".class", ".jar", ".apk", ".bin", ".sqlite", ".db",
}
SKIP_PARTS = {".git", "node_modules", ".venv", ".next", "build", "dist", "__pycache__"}
NON_DATA_NAMES = {"gradlew", "gradlew.bat", "package-lock.json", "gradle-daemon-jvm.properties"}

PHONE = re.compile(r"(?<!\d)(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?!\d)")
# SHA-256 digests can contain 10-digit runs that match the phone shape; mask
# them before scanning so a contract hash bump never trips the guard.
SHA256 = re.compile(r"\b[0-9a-fA-F]{64}\b")
EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
PAN = re.compile(r"\b[A-Z]{5}[0-9]{4}[A-Z]\b")
GSTIN = re.compile(r"\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b")
JWT = re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b")
PRIVATE_KEY = re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")
AWS_KEY = re.compile(r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b")

ALLOWED_PHONES = {
    "919876543210",
    "919812345678",
    "919700000001",
}
ALLOWED_EMAIL_DOMAINS = {
    "example.com",
    "example.org",
    "anitamedical.com",
    "anita.local",
    "invalid",
}

CHECKS = [
    ("phone", PHONE),
    ("email", EMAIL),
    ("pan", PAN),
    ("gstin", GSTIN),
    ("jwt", JWT),
    ("private-key", PRIVATE_KEY),
    ("aws-key", AWS_KEY),
]


def mask(value: str) -> str:
    cleaned = value.strip()
    if len(cleaned) <= 6:
        return "***"
    return f"{cleaned[:2]}***{cleaned[-2:]}"


def tracked_files() -> list[Path]:
    result = subprocess.run(
        ["git", "ls-files", "-z"],
        cwd=ROOT,
        capture_output=True,
        check=True,
    )
    return [ROOT / item for item in result.stdout.decode("utf-8").split("\0") if item]


def staged_files() -> list[Path]:
    result = subprocess.run(
        ["git", "diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"],
        cwd=ROOT,
        capture_output=True,
        check=True,
    )
    return [ROOT / item for item in result.stdout.decode("utf-8").split("\0") if item]


def iter_text_files(paths: list[Path]):
    for path in paths:
        if not path.is_file():
            continue
        if path.suffix.lower() in SKIP_SUFFIXES:
            continue
        if any(part in SKIP_PARTS for part in path.parts):
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except (UnicodeDecodeError, OSError):
            continue
        yield path, text


def is_synthetic_fixture(path: Path) -> bool:
    return any(part in {"test", "tests"} for part in path.parts) or path.name in NON_DATA_NAMES


def scan_file(path: Path, text: str) -> list[tuple[str, int, str, str]]:
    findings: list[tuple[str, int, str, str]] = []
    synthetic = is_synthetic_fixture(path)
    for line_no, line in enumerate(text.splitlines(), 1):
        if "check_pii" in line or "ALLOWED_" in line:
            continue
        line = SHA256.sub("sha256", line)
        for name, pattern in CHECKS:
            for match in pattern.finditer(line):
                value = match.group(0)
                if name in {"phone", "email"} and synthetic:
                    continue
                if name == "phone":
                    digits = re.sub(r"\D", "", value)
                    if digits in ALLOWED_PHONES:
                        continue
                if name == "email":
                    domain = value.rsplit("@", 1)[-1].lower()
                    if domain in ALLOWED_EMAIL_DOMAINS:
                        continue
                try:
                    display = str(path.relative_to(ROOT))
                except ValueError:
                    display = str(path)
                findings.append((name, line_no, mask(value), display))
    return findings


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--all", action="store_true", help="scan all tracked files")
    parser.add_argument("--staged", action="store_true", help="scan staged files")
    parser.add_argument("--path", type=Path, help="scan a path")
    parser.add_argument("--logs", type=Path, help="scan .log files under a directory")
    args = parser.parse_args()

    if args.logs:
        paths = [p for p in args.logs.rglob("*.log") if p.is_file()]
    elif args.path:
        paths = [args.path] if args.path.is_file() else list(args.path.rglob("*"))
    elif args.staged:
        paths = staged_files()
    else:
        paths = tracked_files()

    findings: list[tuple[str, int, str, str]] = []
    for path, text in iter_text_files(paths):
        findings.extend(scan_file(path, text))

    print(f"PII scan: {len(paths)} candidate files, {len(findings)} findings")
    for name, line, masked, path in findings:
        print(f"  {path}:{line} {name} {masked}")
    if findings:
        print("PII scan FAILED: remove or mask the finding; do not add an allowlist for real data.")
        return 1
    print("PII scan PASSED")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
