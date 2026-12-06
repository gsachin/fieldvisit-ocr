#!/usr/bin/env bash
# Dry-run gate sweep. Run inside Linux/WSL from the repository root:
#   wsl -d Ubuntu -- bash docs/sdlc/dry-run/run-gates.sh
set -u
cd "$(dirname "$0")/../../.."
mkdir -p docs/sdlc/dry-run/logs
summary=docs/sdlc/dry-run/gate-summary.txt
: > "$summary"
for f in scripts/check_*.py; do
  name=$(basename "$f")
  log="docs/sdlc/dry-run/logs/${name%.py}.log"
  python3 "$f" > "$log" 2>&1
  rc=$?
  last=$(tail -1 "$log" | tr '\n' ' ')
  echo "${name} rc=${rc} ${last}" >> "$summary"
done
cat "$summary"
