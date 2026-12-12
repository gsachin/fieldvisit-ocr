#!/usr/bin/env python3
"""F-03 load test: availability and barcode p95 at 2x NFR-10.

Seeds a 30-day ledger into the configured PostgreSQL database, then drives a
running API with concurrent virtual users. The report is written as JSON so the
evidence can be attached to docs/sdlc.

Run (PostgreSQL, from the repository root):

    backend/.venv/Scripts/python.exe scripts/load/availability_load.py \
        --database-url postgresql+pg8000://... \
        --base-url http://127.0.0.1:18012 \
        --service-key loadtest-key \
        --concurrency 1000 --seconds 60 \
        --report docs/sdlc/load-f03-result.json

The API must already be running against the same database. psycopg is the
production driver; pg8000 is used locally because this host's Application
Control policy blocks the psycopg libpq DLL.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import statistics
import sys
import time
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from sqlalchemy import delete, select  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.db.models import (  # noqa: E402
    InventoryBalance,
    InventoryTransaction,
    Material,
    StockLocation,
    User,
)
from app.db.models.enums import (  # noqa: E402
    InventoryTxnStatus,
    InventoryTxnType,
    UserStatus,
)

LOAD_PREFIX = "LOAD-F03"
LOAD_PHONE = "+91" + "9999" + "000000"
MATERIALS = 50
TRANSACTIONS_PER_MATERIAL = 200  # 10,000 rows over 30 days


def percentile(values: list[float], fraction: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    index = min(len(ordered) - 1, int(fraction * (len(ordered) - 1)))
    return ordered[index]


def seed(database_url: str) -> dict[str, Any]:
    engine = create_engine(database_url)
    now = datetime.now(timezone.utc)
    seeded = {
        "materials": 0,
        "transactions": 0,
        "location_id": None,
        "material_ids": [],
        "barcodes": [],
    }
    try:
        with Session(engine) as session:
            old_material_ids = list(
                session.scalars(
                    select(Material.id).where(Material.code.like(f"{LOAD_PREFIX}-%"))
                ).all()
            )
            if old_material_ids:
                session.execute(
                    delete(InventoryBalance).where(
                        InventoryBalance.material_id.in_(old_material_ids)
                    )
                )
                session.execute(
                    delete(InventoryTransaction).where(
                        InventoryTransaction.material_id.in_(old_material_ids)
                    )
                )
                session.execute(
                    delete(Material).where(Material.id.in_(old_material_ids))
                )
            session.execute(
                delete(StockLocation).where(
                    StockLocation.code.like(f"{LOAD_PREFIX}-%")
                )
            )
            session.execute(delete(User).where(User.phone == LOAD_PHONE))
            session.flush()

            admin = User(
                phone=LOAD_PHONE,
                name="F-03 Load Seed",
                status=UserStatus.ACTIVE,
            )
            location = StockLocation(
                code=f"{LOAD_PREFIX}-STORE",
                name="F-03 load store",
                kind="stores",
                active=True,
            )
            session.add_all([admin, location])
            session.flush()

            materials: list[Material] = []
            for index in range(MATERIALS):
                barcode = f"LOADF03BC{index:04d}"
                material = Material(
                    code=f"{LOAD_PREFIX}-M-{index:04d}",
                    name=f"Load part {index:04d}",
                    unit="pcs",
                    active=True,
                    default_location_id=location.id,
                    barcode=barcode,
                    serialised=False,
                )
                materials.append(material)
                session.add(material)
            session.flush()

            rows: list[InventoryTransaction] = []
            for index, material in enumerate(materials):
                for offset in range(TRANSACTIONS_PER_MATERIAL):
                    age = timedelta(days=offset % 30, minutes=offset % 720)
                    # Predominantly receipts with some consumption so on-hand
                    # stays positive and the projection does real work.
                    transaction_type = (
                        InventoryTxnType.RETURNED
                        if offset % 3
                        else InventoryTxnType.USED
                    )
                    quantity = Decimal("2") if transaction_type is InventoryTxnType.RETURNED else Decimal("1")
                    timestamp = now - age
                    rows.append(
                        InventoryTransaction(
                            material_id=material.id,
                            transaction_type=transaction_type,
                            quantity=quantity,
                            unit=material.unit,
                            status=InventoryTxnStatus.APPROVED,
                            submitted_by=admin.id,
                            approved_by=admin.id,
                            approved_at=timestamp,
                            location_id=location.id,
                            created_at=timestamp,
                            updated_at=timestamp,
                        )
                    )
            session.add_all(rows)
            session.commit()
            # F-03 follow-up: the seed writes ledger rows directly, so the
            # materialised projection must be rebuilt before driving traffic.
            from app.services.inventory import recompute_balances

            recompute_balances(session)

            seeded.update(
                materials=len(materials),
                transactions=len(rows),
                location_id=str(location.id),
                material_ids=[str(material.id) for material in materials],
                barcodes=[material.barcode for material in materials],
            )
    finally:
        engine.dispose()
    return seeded


async def drive(
    base_url: str,
    service_key: str,
    material_ids: list[str],
    location_id: str,
    barcodes: list[str],
    concurrency: int,
    seconds: int,
    connections: int,
    think_ms: int,
) -> dict[str, Any]:
    import httpx

    headers = {"X-Service-Key": service_key}
    limits = httpx.Limits(
        max_connections=connections,
        max_keepalive_connections=connections,
    )
    availability_latencies: list[float] = []
    barcode_latencies: list[float] = []
    errors = 0
    deadline = time.perf_counter() + seconds

    async with httpx.AsyncClient(
        base_url=base_url,
        headers=headers,
        limits=limits,
        timeout=30.0,
    ) as client:
        async def worker(worker_index: int) -> None:
            nonlocal errors
            cursor = worker_index
            while time.perf_counter() < deadline:
                if cursor % 2 == 0:
                    material_id = material_ids[cursor % len(material_ids)]
                    path = (
                        f"/v1/inventory/availability?material_id={material_id}"
                        f"&location_id={location_id}"
                    )
                    bucket = availability_latencies
                else:
                    barcode = barcodes[cursor % len(barcodes)]
                    path = f"/v1/materials/by-barcode/{barcode}"
                    bucket = barcode_latencies
                started = time.perf_counter()
                try:
                    response = await client.get(path)
                    if response.status_code != 200:
                        errors += 1
                    else:
                        bucket.append((time.perf_counter() - started) * 1000)
                except Exception:
                    errors += 1
                cursor += 1
                if think_ms > 0:
                    await asyncio.sleep(think_ms / 1000)

        await asyncio.gather(*(worker(index) for index in range(concurrency)))

    return {
        "concurrency": concurrency,
        "think_ms": think_ms,
        "seconds": seconds,
        "requests": len(availability_latencies) + len(barcode_latencies),
        "errors": errors,
        "availability": {
            "count": len(availability_latencies),
            "p50_ms": round(statistics.median(availability_latencies), 2) if availability_latencies else 0,
            "p95_ms": round(percentile(availability_latencies, 0.95), 2),
            "p99_ms": round(percentile(availability_latencies, 0.99), 2),
        },
        "barcode": {
            "count": len(barcode_latencies),
            "p50_ms": round(statistics.median(barcode_latencies), 2) if barcode_latencies else 0,
            "p95_ms": round(percentile(barcode_latencies, 0.95), 2),
            "p99_ms": round(percentile(barcode_latencies, 0.99), 2),
        },
        "throughput_rps": round(
            (len(availability_latencies) + len(barcode_latencies)) / seconds, 2
        ),
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--database-url", required=True)
    parser.add_argument("--base-url", default="http://127.0.0.1:18012")
    parser.add_argument("--service-key", default="loadtest-key")
    parser.add_argument("--concurrency", type=int, default=1000)
    parser.add_argument("--connections", type=int, default=200)
    parser.add_argument("--think-ms", type=int, default=0)
    parser.add_argument("--seconds", type=int, default=60)
    parser.add_argument("--report", type=Path, default=None)
    parser.add_argument("--seed-only", action="store_true")
    args = parser.parse_args()

    seeded = seed(args.database_url)
    print(
        f"Seeded {seeded['materials']} materials / {seeded['transactions']} transactions"
    )
    if args.seed_only:
        return 0

    results = asyncio.run(
        drive(
            args.base_url,
            args.service_key,
            seeded["material_ids"],
            seeded["location_id"],
            seeded["barcodes"],
            args.concurrency,
            args.seconds,
            args.connections,
            args.think_ms,
        )
    )
    decision = (
        "no materialisation"
        if results["availability"]["p95_ms"] <= 300
        and results["barcode"]["p95_ms"] <= 1000
        else "materialise balances"
    )
    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "target": "2x NFR-10 (1,000 virtual users)",
        "database": args.database_url.split("@")[-1],
        "seed": {
            "materials": seeded["materials"],
            "transactions": seeded["transactions"],
            "window_days": 30,
        },
        **results,
        "thresholds": {"availability_p95_ms": 300, "barcode_p95_ms": 1000},
        "decision": decision,
    }
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        print(f"Wrote {args.report}")
    print(json.dumps(report, indent=2))
    return 0 if results["errors"] == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
