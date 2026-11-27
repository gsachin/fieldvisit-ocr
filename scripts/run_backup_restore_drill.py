#!/usr/bin/env python3
"""Run a local PostgreSQL PITR and object-version restore drill.

The drill starts a Dockerised PostgreSQL 16 instance with WAL archiving, takes a
base backup, commits data on both sides of a recovery target, forces WAL archiving,
restores to the target and verifies row counts and checksums. It also simulates
object-storage versioning and restores a previous object version.

It is a procedure rehearsal, not a managed-cloud RPO/RTO proof. No client data is
used and no cloud resource is touched.

Run from the repository root:

    python3 scripts/run_backup_restore_drill.py \
      --report-json docs/build-brds/delta/dr/backup_restore_drill_v1.0.json

Validate a committed report in CI:

    python3 scripts/run_backup_restore_drill.py \
      --check-report docs/build-brds/delta/dr/backup_restore_drill_v1.0.json
"""

from __future__ import annotations

import argparse
import hashlib
import json
import secrets
import shutil
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
POSTGRES_IMAGE = "postgres:16-alpine"
PASSWORD = "drill-only-password"
BASELINE_ROWS = 10
BATCH_A_ROWS = 10
BATCH_B_ROWS = 5
DEFAULT_REPORT = ROOT / "docs" / "build-brds" / "delta" / "dr" / "backup_restore_drill_v1.0.json"


class DrillError(RuntimeError):
    pass


def docker(args: list[str], *, timeout: int = 120, check: bool = True) -> subprocess.CompletedProcess[str]:
    result = subprocess.run(
        ["docker", *args],
        capture_output=True,
        text=True,
        timeout=timeout,
        check=False,
    )
    if check and result.returncode != 0:
        raise DrillError(
            f"docker {' '.join(args)} failed: {result.stderr.strip() or result.stdout.strip()}"
        )
    return result


def exec_in(
    container: str,
    args: list[str],
    *,
    user: str | None = None,
    timeout: int = 120,
) -> subprocess.CompletedProcess[str]:
    command = ["exec"]
    if user:
        command += ["-u", user]
    command += ["-e", f"PGPASSWORD={PASSWORD}", container, *args]
    return docker(command, timeout=timeout)


def psql(container: str, sql: str, *, timeout: int = 120) -> str:
    result = exec_in(
        container,
        [
            "psql",
            "-h",
            "127.0.0.1",
            "-U",
            "postgres",
            "-d",
            "anita",
            "-tA",
            "-v",
            "ON_ERROR_STOP=1",
            "-c",
            sql,
        ],
        timeout=timeout,
    )
    return result.stdout.strip()


def wait_for(
    description: str,
    probe,
    *,
    timeout: float = 60.0,
    interval: float = 0.5,
) -> Any:
    deadline = time.monotonic() + timeout
    last_error: Exception | None = None
    while time.monotonic() < deadline:
        try:
            value = probe()
            if value:
                return value
        except Exception as exc:  # noqa: BLE001 - probe errors are retried
            last_error = exc
        time.sleep(interval)
    raise DrillError(f"Timed out waiting for {description}: {last_error}")


def object_version_restore(object_root: Path) -> dict[str, Any]:
    """Simulate versioned object storage and restore a previous version."""
    primary = object_root / "primary" / "evidence.bin"
    versions = object_root / "versions"
    primary.parent.mkdir(parents=True, exist_ok=True)
    versions.mkdir(parents=True, exist_ok=True)

    version_one = b"evidence-version-one\n"
    version_two = b"evidence-version-two\n"
    primary.write_bytes(version_one)
    shutil.copy2(primary, versions / "evidence.bin.v1")
    primary.write_bytes(version_two)
    shutil.copy2(primary, versions / "evidence.bin.v2")
    (versions / "evidence.bin.v1").chmod(0o444)

    deleted_sha = hashlib.sha256(primary.read_bytes()).hexdigest()
    primary.unlink()
    deleted = not primary.exists()

    started = time.perf_counter()
    shutil.copy2(versions / "evidence.bin.v1", primary)
    restore_seconds = round(time.perf_counter() - started, 3)
    restored = primary.read_bytes()

    return {
        "versions": 2,
        "deleted": deleted,
        "deleted_sha256": deleted_sha,
        "restored_sha256": hashlib.sha256(restored).hexdigest(),
        "expected_sha256": hashlib.sha256(version_one).hexdigest(),
        "match": restored == version_one,
        "restore_seconds": restore_seconds,
    }


def expected_checksum(rows: list[tuple[str, int]]) -> str:
    payload = ",".join(f"{row_id}:{amount}" for row_id, amount in sorted(rows))
    return hashlib.md5(payload.encode("utf-8")).hexdigest()


def validate_report(report: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    postgres = report.get("postgres", {})
    object_storage = report.get("object_storage", {})
    rollback = report.get("rollback", {})
    for key in ("recovered", "promoted", "checksum_match"):
        if postgres.get(key) is not True:
            errors.append(f"postgres.{key} must be true")
    if postgres.get("batch_b_rows") != 0:
        errors.append("postgres.batch_b_rows must be 0 (post-target data must not be restored)")
    if not isinstance(postgres.get("batch_a_rows"), int) or postgres["batch_a_rows"] <= 0:
        errors.append("postgres.batch_a_rows must be positive")
    if not postgres.get("target_time"):
        errors.append("postgres.target_time is required")
    if not isinstance(postgres.get("rto_seconds"), (int, float)) or postgres["rto_seconds"] <= 0:
        errors.append("postgres.rto_seconds must be positive")
    if not isinstance(postgres.get("rpo_seconds"), (int, float)):
        errors.append("postgres.rpo_seconds is required")
    if object_storage.get("match") is not True:
        errors.append("object_storage.match must be true")
    if object_storage.get("versions") != 2:
        errors.append("object_storage.versions must be 2")
    if rollback.get("cleanup_ok") is not True:
        errors.append("rollback.cleanup_ok must be true")
    return errors


def run_drill() -> dict[str, Any]:
    suffix = secrets.token_hex(4)
    source_name = f"anita-drill-src-{suffix}"
    restore_name = f"anita-drill-restore-{suffix}"
    source_volume = f"anita-drill-src-data-{suffix}"
    restore_volume = f"anita-drill-restore-data-{suffix}"
    work = Path(tempfile.mkdtemp(prefix="anita-drill-"))
    archive = work / "archive"
    backup = work / "backup"
    objects = work / "objects"
    for path in (archive, backup, objects):
        path.mkdir(parents=True, exist_ok=True)
        path.chmod(0o777)

    containers: list[str] = []
    volumes: list[str] = []
    cleanup_ok = True
    report: dict[str, Any] = {}
    try:
        docker(["volume", "create", source_volume], check=True)
        volumes.append(source_volume)
        started = time.perf_counter()
        docker(
            [
                "run",
                "-d",
                "--name",
                source_name,
                "-e",
                f"POSTGRES_PASSWORD={PASSWORD}",
                "-e",
                "POSTGRES_DB=anita",
                "-v",
                f"{source_volume}:/var/lib/postgresql/data",
                "-v",
                f"{archive}:/archive",
                "-v",
                f"{backup}:/backup",
                POSTGRES_IMAGE,
                "postgres",
                "-c",
                "wal_level=replica",
                "-c",
                "archive_mode=on",
                "-c",
                "archive_command=cp %p /archive/%f",
                "-c",
                "max_wal_senders=3",
            ]
        )
        containers.append(source_name)
        wait_for(
            "PostgreSQL source readiness",
            lambda: exec_in(source_name, ["pg_isready", "-h", "127.0.0.1", "-U", "postgres"]).returncode == 0,
            timeout=60,
        )
        wait_for(
            "PostgreSQL source query",
            lambda: psql(source_name, "SELECT 1") == "1",
            timeout=30,
        )

        psql(
            source_name,
            "CREATE TABLE drill ("
            "id text PRIMARY KEY, batch text NOT NULL, amount integer NOT NULL, "
            "created_at timestamptz NOT NULL DEFAULT now());",
        )
        baseline = [(f"B-{index:02d}", index) for index in range(BASELINE_ROWS)]
        values = ",".join(f"('{row_id}','baseline',{amount})" for row_id, amount in baseline)
        psql(source_name, f"INSERT INTO drill (id, batch, amount) VALUES {values};")

        backup_started = time.perf_counter()
        exec_in(source_name, ["rm", "-rf", "/backup/base"], user="postgres")
        exec_in(
            source_name,
            [
                "pg_basebackup",
                "-h",
                "127.0.0.1",
                "-U",
                "postgres",
                "-D",
                "/backup/base",
                "-Fp",
                "-X",
                "stream",
                "-c",
                "fast",
            ],
            user="postgres",
            timeout=180,
        )
        base_backup_seconds = round(time.perf_counter() - backup_started, 3)

        batch_a = [(f"A-{index:02d}", 100 + index) for index in range(BATCH_A_ROWS)]
        values_a = ",".join(f"('{row_id}','A',{amount})" for row_id, amount in batch_a)
        psql(source_name, f"INSERT INTO drill (id, batch, amount) VALUES {values_a};")
        target_time = psql(source_name, "SELECT clock_timestamp()")
        time.sleep(0.5)
        batch_b = [(f"Z-{index:02d}", 200 + index) for index in range(BATCH_B_ROWS)]
        values_b = ",".join(f"('{row_id}','B',{amount})" for row_id, amount in batch_b)
        psql(source_name, f"INSERT INTO drill (id, batch, amount) VALUES {values_b};")

        archive_started = time.perf_counter()
        switch_segment = psql(source_name, "SELECT pg_walfile_name(pg_switch_wal())")
        wait_for(
            "WAL archive of the recovery target segment",
            lambda: psql(
                source_name,
                "SELECT last_archived_wal FROM pg_stat_archiver WHERE failed_count = 0",
            )
            == switch_segment,
            timeout=60,
        )
        archive_wait_seconds = round(time.perf_counter() - archive_started, 3)
        archive_lag = psql(
            source_name,
            "SELECT COALESCE(EXTRACT(EPOCH FROM (now() - last_archived_time)), 0)::text "
            "FROM pg_stat_archiver",
        )
        source_counts = psql(
            source_name,
            "SELECT batch || '=' || count(*) FROM drill GROUP BY batch ORDER BY batch",
        )
        source_a_checksum = psql(
            source_name,
            "SELECT md5(string_agg(id || ':' || amount, ',' ORDER BY id)) "
            "FROM drill WHERE batch = 'A'",
        )
        docker(["stop", source_name], timeout=60)

        object_storage = object_version_restore(objects)

        docker(["volume", "create", restore_volume], check=True)
        volumes.append(restore_volume)
        docker(
            [
                "run",
                "--rm",
                "--entrypoint",
                "sh",
                "-v",
                f"{restore_volume}:/data",
                "-v",
                f"{backup}:/backup:ro",
                POSTGRES_IMAGE,
                "-c",
                "cp -a /backup/base/. /data/ && chown -R postgres:postgres /data",
            ],
            timeout=180,
        )
        recovery_config = work / "recovery.conf"
        recovery_config.write_text(
            "restore_command = 'cp /archive/%f %p'\n"
            f"recovery_target_time = '{target_time}'\n"
            "recovery_target_action = 'promote'\n",
            encoding="utf-8",
        )
        docker(
            [
                "run",
                "--rm",
                "--entrypoint",
                "sh",
                "-v",
                f"{restore_volume}:/data",
                "-v",
                f"{recovery_config}:/recovery.conf:ro",
                POSTGRES_IMAGE,
                "-c",
                "touch /data/recovery.signal && cat /recovery.conf >> /data/postgresql.auto.conf "
                "&& chown postgres:postgres /data/recovery.signal /data/postgresql.auto.conf",
            ],
            timeout=120,
        )

        restore_started = time.perf_counter()
        docker(
            [
                "run",
                "-d",
                "--name",
                restore_name,
                "-e",
                f"POSTGRES_PASSWORD={PASSWORD}",
                "-v",
                f"{restore_volume}:/var/lib/postgresql/data",
                "-v",
                f"{archive}:/archive:ro",
                POSTGRES_IMAGE,
                "postgres",
                "-c",
                "archive_mode=off",
                "-c",
                "hot_standby=on",
            ]
        )
        containers.append(restore_name)
        wait_for(
            "PostgreSQL restore promotion",
            lambda: psql(restore_name, "SELECT pg_is_in_recovery()") == "f",
            timeout=120,
        )
        rto_seconds = round(time.perf_counter() - restore_started, 3)
        restored_counts = psql(
            restore_name,
            "SELECT batch || '=' || count(*) FROM drill GROUP BY batch ORDER BY batch",
        )
        restored_a_rows = int(psql(restore_name, "SELECT count(*) FROM drill WHERE batch = 'A'"))
        restored_b_rows = int(psql(restore_name, "SELECT count(*) FROM drill WHERE batch = 'B'"))
        restored_a_checksum = psql(
            restore_name,
            "SELECT md5(string_agg(id || ':' || amount, ',' ORDER BY id)) "
            "FROM drill WHERE batch = 'A'",
        )
        promoted = psql(restore_name, "SELECT pg_is_in_recovery()") == "f"
        last_replay = psql(
            restore_name,
            "SELECT COALESCE(pg_last_xact_replay_timestamp()::text, '')",
        )

        report = {
            "drill_version": "1.0",
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "postgres_image": POSTGRES_IMAGE,
            "postgres": {
                "target_time": target_time,
                "switch_segment": switch_segment,
                "archive_lag_seconds": round(float(archive_lag or 0), 3),
                "base_backup_seconds": base_backup_seconds,
                "archive_wait_seconds": archive_wait_seconds,
                "rto_seconds": rto_seconds,
                "rpo_seconds": round(float(archive_lag or 0), 3),
                "source_counts": source_counts.splitlines(),
                "restored_counts": restored_counts.splitlines(),
                "batch_a_rows": restored_a_rows,
                "batch_b_rows": restored_b_rows,
                "batch_a_checksum_source": source_a_checksum,
                "batch_a_checksum_restored": restored_a_checksum,
                "checksum_match": source_a_checksum == restored_a_checksum,
                "promoted": promoted,
                "recovered": restored_a_rows == BATCH_A_ROWS and restored_b_rows == 0,
                "last_replay_timestamp": last_replay,
            },
            "object_storage": object_storage,
            "rollback": {"cleanup_ok": True},
            "limitations": [
                "Local Docker PostgreSQL, not managed RDS PITR.",
                "Filesystem object versions, not S3 versioning/object lock/cross-region replication.",
                "No client data or cloud account involved.",
            ],
        }
    finally:
        for container in containers:
            docker(["rm", "-f", container], check=False)
        for volume in volumes:
            docker(["volume", "rm", "-f", volume], check=False)
        if report:
            cleanup_ok = not any(
                docker(["ps", "-a", "--filter", f"name={name}", "-q"]).stdout.strip()
                for name in (source_name, restore_name)
            ) and not any(
                docker(["volume", "inspect", volume], check=False).returncode == 0
                for volume in volumes
            )
            report["rollback"]["cleanup_ok"] = cleanup_ok
        shutil.rmtree(work, ignore_errors=True)

    return report


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--report-json", type=Path)
    parser.add_argument("--check-report", type=Path)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    if args.check_report:
        report = json.loads(args.check_report.read_text(encoding="utf-8"))
        errors = validate_report(report)
        if errors:
            for error in errors:
                print(f"  ERROR {error}")
            print("Backup/restore evidence check FAILED")
            return 1
        print("Backup/restore evidence check PASSED")
        return 0

    report = run_drill()
    errors = validate_report(report)
    if args.report_json:
        args.report_json.parent.mkdir(parents=True, exist_ok=True)
        args.report_json.write_text(
            json.dumps(report, indent=2, sort_keys=True) + "\n",
            encoding="utf-8",
        )
    if args.json:
        print(json.dumps(report, indent=2, sort_keys=True))
    else:
        postgres = report["postgres"]
        print(
            f"PostgreSQL PITR: target {postgres['target_time']}, "
            f"A={postgres['batch_a_rows']}, B={postgres['batch_b_rows']}, "
            f"RTO={postgres['rto_seconds']}s, checksum={postgres['checksum_match']}"
        )
        print(
            f"Object storage: {report['object_storage']['versions']} versions, "
            f"restored={report['object_storage']['match']}"
        )
        print(f"Cleanup: {report['rollback']['cleanup_ok']}")
    if errors:
        for error in errors:
            print(f"  ERROR {error}", file=sys.stderr if args.json else sys.stdout)
        if not args.json:
            print("Backup/restore drill FAILED")
        return 1
    if not args.json:
        print("Backup/restore drill PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
