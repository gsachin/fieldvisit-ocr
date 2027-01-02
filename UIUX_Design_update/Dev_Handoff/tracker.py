#!/usr/bin/env python3
"""The only allowed way to read and write the flow tracker. Run from the repo root."""
import argparse, csv, datetime, io, os, re, shlex, subprocess, sys

PATH = os.environ.get("TRACKER", "UIUX_Design_update/Dev_Handoff/02_Flow_Screen_Subscreen_Analysis_Tracker.csv")
IMPL, AN, CHG, VAL = "Implementation Status", "Analysis Status", "Implementation Changes", "Validation"
DONE = ("completed", "verified (design/QA reference only)")
ACTIVE = ("in progress", "awaiting verification")
KNOWN = DONE + ACTIVE + ("not started", "blocked")

def die(msg):
    sys.exit("ERROR: " + msg)

def load():
    with open(PATH, encoding="utf-8-sig", newline="") as f:
        rows = list(csv.reader(f))
    head, data = rows[0], [dict(zip(rows[0], r)) for r in rows[1:]]
    for n, r in enumerate(data, 2):
        if r[IMPL] not in KNOWN:
            die(f"row {n} has unknown status {r[IMPL]!r}. Ask the user.")
    return head, data

def save(head, data):
    tmp = PATH + ".tmp"
    with open(tmp, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f, lineterminator="\r\n", quoting=csv.QUOTE_ALL)
        w.writerow(head)
        w.writerows([[r[h] for h in head] for r in data])
    os.replace(tmp, PATH)

def get(data, n):
    if not 2 <= n <= len(data) + 1:
        die(f"no row {n}")
    return data[n - 2]

def flow_id(name):
    return "flow-" + re.search(r"Flow (\d+)", name).group(1)

def log_path(r, n):
    return f"docs/flows/{flow_id(r['Flow Name'])}/evidence/row-{n}.log"

def show(n, r):
    print(f"row {n} | {r[IMPL]} | analysis: {r[AN]} | {r['Screen Name']} > {r['Subscreen Name']}")

def nxt(head, data, a):
    flows = {}
    for n, r in enumerate(data, 2):
        flows.setdefault(r["Flow Name"], []).append((n, r))
    pick = next((f for f, v in flows.items() if any(r[IMPL] in ACTIVE for _, r in v)), None)
    pick = pick or next((f for f, v in flows.items() if any(r[IMPL] == "not started" for _, r in v)), None)
    for f, v in flows.items():
        b = [n for n, r in v if r[IMPL] == "blocked"]
        if b:
            print(f"BLOCKED in {f}: rows {b}")
    if not pick:
        return print("NO OPEN ROWS. Report this and stop.")
    v = flows[pick]
    done = sum(r[IMPL] in DONE for _, r in v)
    print(f"ACTIVE FLOW: {pick} ({flow_id(pick)}) | total {len(v)} | done {done} | open {len(v) - done}")
    for n, r in v:
        show(n, r)

def row(head, data, a):
    r = get(data, a.row)
    for h in head:
        print(f"## {h}\n{r[h] or '(empty)'}")

def analyze(head, data, a):
    r = get(data, a.row)
    for col, val in (("Current DB Structure", a.db_current), ("Expected DB Structure", a.db_expected),
                     (head[6], a.api), ("Delta Changes Needed to Implement", a.delta)):
        if len(val.strip()) < 10:
            die(f"{col}: too short. Write what you found and which files you read.")
        r[col] = val.strip()
    r[AN] = "completed"
    save(head, data); show(a.row, r)

def start(head, data, a):
    r = get(data, a.row)
    busy = [n for n, x in enumerate(data, 2) if x[IMPL] == "in progress" and n != a.row]
    if busy:
        die(f"finish or block row {busy[0]} first")
    if r[IMPL] in DONE:
        die("row is already done. Ask the user before reopening it.")
    if r[AN] != "completed":
        die("run 'analyze' for this row first")
    r[IMPL] = "in progress"
    save(head, data); show(a.row, r)

def run(head, data, a):
    r = get(data, a.row)
    cmd = a.cmd[1:] if a.cmd[:1] == ["--"] else a.cmd
    if not cmd:
        die("no command given")
    p = subprocess.run(cmd, capture_output=True, text=True, errors="replace")
    out = p.stdout + p.stderr
    os.makedirs(os.path.dirname(log_path(r, a.row)), exist_ok=True)
    with open(log_path(r, a.row), "a", encoding="utf-8") as f:
        f.write(f"\n=== {datetime.datetime.now().isoformat(timespec='seconds')} ===\n"
                f"$ {shlex.join(cmd)}\n{out}\n@@EXIT {p.returncode} {shlex.join(cmd)}\n")
    print(out[-4000:]); print(f"EXIT CODE: {p.returncode}")
    sys.exit(p.returncode)

def done(head, data, a):
    r = get(data, a.row)
    if r[IMPL] not in ACTIVE:
        die("row must be in progress or awaiting verification")
    log = log_path(r, a.row)
    if not os.path.exists(log):
        die("no evidence. Use 'run' to execute the checks.")
    with open(log, encoding="utf-8") as f:
        last = {c: int(x) for x, c in re.findall(r"^@@EXIT (-?\d+) (.*)$", f.read(), re.M)}
    last = {c: x for c, x in last.items() if x not in (126, 127)}  # mistyped commands are not checks
    bad = [c for c, x in last.items() if x != 0]
    if not last or bad:
        die(f"latest run failed or missing: {bad}")
    if len(a.changes.strip()) < 10 or len(a.validation.strip()) < 10:
        die("--changes and --validation must describe real work")
    r[IMPL], r[CHG], r[VAL] = "completed", a.changes.strip(), f"{a.validation.strip()} [log: {log}]"
    save(head, data); show(a.row, r)

def mark(status):
    def f(head, data, a):
        r = get(data, a.row)
        if r[IMPL] in DONE and not a.reopen:
            die("row is done. Add --reopen only with evidence that it is broken.")
        if len(a.reason.strip()) < 10:
            die("give a specific reason")
        r[IMPL], r[VAL] = status, f"{status.upper()}: {a.reason.strip()}"
        save(head, data); show(a.row, r)
    return f

p = argparse.ArgumentParser()
s = p.add_subparsers(dest="c", required=True)
s.add_parser("next").set_defaults(f=nxt)
def add(name, fn, *flags):
    q = s.add_parser(name); q.add_argument("row", type=int); q.set_defaults(f=fn)
    for x in flags:
        q.add_argument(x, required=True)
    return q
add("row", row)
add("analyze", analyze, "--db-current", "--db-expected", "--api", "--delta")
add("start", start)
add("run", run).add_argument("cmd", nargs=argparse.REMAINDER)
add("done", done, "--changes", "--validation")
for name, status in (("block", "blocked"), ("pending", "awaiting verification")):
    add(name, mark(status), "--reason").add_argument("--reopen", action="store_true")
a = p.parse_args()
a.f(*load(), a)
