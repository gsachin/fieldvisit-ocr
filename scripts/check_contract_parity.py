#!/usr/bin/env python3
"""Check backend OpenAPI and Android wire models stay in parity.

The backend OpenAPI document is the source of truth. The Android client mirrors
it in ApiModels.kt. This check compares every property name, its JSON shape
(array/object/scalar) and nullability for the shared payloads.

Run from the repository root:

    backend/.venv/bin/python scripts/check_contract_parity.py
"""

from __future__ import annotations

import re
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
ANDROID_MODELS = (
    ROOT
    / "android/app/src/main/java/com/anitamedical/fieldvisit/data/ApiModels.kt"
)

sys.path.insert(0, str(BACKEND))

from app.main import create_app  # noqa: E402

# Backend OpenAPI component -> Android data class.
PAIRS = [
    ("CustomerData", "CustomerData"),
    ("ContactData", "Contact"),
    ("OfficeData", "Office"),
    ("VisitPayload", "VisitPayload"),
    ("ExtractRequest", "ExtractRequest"),
    ("ExtractMeta", "ExtractMeta"),
    ("ExtractResponse", "ExtractResponse"),
    ("HealthResponse", "HealthResponse"),
    ("VisitStored", "VisitUploadResponse"),
]

SERIAL_RE = re.compile(
    r'@SerialName\("(?P<serial>[^"]+)"\)\s*val\s+(?P<name>\w+)\s*:\s*'
    r"(?P<type>.+?)(?:\s*=\s*.*)?$"
)
PLAIN_RE = re.compile(
    r"\bval\s+(?P<name>\w+)\s*:\s*(?P<type>.+?)(?:\s*=\s*.*)?$"
)


def clean_type(value: str) -> str:
    return value.strip().rstrip(",").strip()


def camel_to_snake(value: str) -> str:
    return re.sub(r"(?<!^)(?=[A-Z])", "_", value).lower()


def class_body(source: str, class_name: str) -> str:
    match = re.search(rf"data class {class_name}\(", source)
    if not match:
        raise ValueError(f"Android data class {class_name} was not found.")
    depth = 1
    index = match.end()
    while index < len(source) and depth:
        char = source[index]
        if char == "(":
            depth += 1
        elif char == ")":
            depth -= 1
        index += 1
    return source[match.end() : index - 1]


def kotlin_fields(source: str, class_name: str) -> dict[str, str]:
    fields: dict[str, str] = {}
    pending_serial: str | None = None
    for raw_line in class_body(source, class_name).splitlines():
        line = raw_line.strip()
        if line.startswith("@SerialName(") and " val " not in f" {line} ":
            serial_match = re.search(r'@SerialName\("([^"]+)"\)', line)
            pending_serial = serial_match.group(1) if serial_match else None
            continue
        serial_match = SERIAL_RE.search(line)
        if serial_match:
            fields[serial_match.group("serial")] = clean_type(serial_match.group("type"))
            pending_serial = None
            continue
        plain_match = PLAIN_RE.search(line)
        if plain_match:
            wire_name = pending_serial or camel_to_snake(plain_match.group("name"))
            fields[wire_name] = clean_type(plain_match.group("type"))
            pending_serial = None
    return fields


def openapi_kind(prop: dict[str, Any]) -> str:
    variants = prop.get("anyOf", [prop])
    variants = [item for item in variants if item.get("type") != "null"]
    if any(item.get("type") == "array" for item in variants):
        return "array"
    types = {item.get("type") for item in variants}
    if types & {"integer", "number"}:
        return "number"
    if "string" in types:
        return "string"
    if "object" in types:
        return "object"
    if "boolean" in types:
        return "boolean"
    return "unknown"


def kotlin_kind(value: str) -> str:
    cleaned = value.replace(" ", "").rstrip("?")
    if cleaned.startswith("List<"):
        return "array"
    if cleaned.startswith("Map<"):
        return "object"
    if cleaned.startswith("String"):
        return "string"
    if cleaned.startswith(("Int", "Long", "Double", "Float")):
        return "number"
    if cleaned.startswith("Boolean"):
        return "boolean"
    return "unknown"


def openapi_nullable(prop: dict[str, Any]) -> bool:
    if prop.get("type") == "null":
        return True
    raw_type = prop.get("type")
    if isinstance(raw_type, list) and "null" in raw_type:
        return True
    return any(item.get("type") == "null" for item in prop.get("anyOf", []))


def main() -> int:
    if not ANDROID_MODELS.is_file():
        print(f"FAIL Android models not found: {ANDROID_MODELS}")
        return 1

    source = ANDROID_MODELS.read_text(encoding="utf-8")
    schemas = create_app().openapi()["components"]["schemas"]
    failures: list[str] = []

    for backend_name, android_name in PAIRS:
        openapi_props = schemas[backend_name]["properties"]
        android_props = kotlin_fields(source, android_name)

        missing = sorted(set(openapi_props) - set(android_props))
        extra = sorted(set(android_props) - set(openapi_props))
        if missing:
            failures.append(
                f"{android_name} is missing backend fields: {', '.join(missing)}"
            )
        if extra:
            failures.append(
                f"{android_name} has fields absent from the backend: {', '.join(extra)}"
            )

        for field in sorted(set(openapi_props) & set(android_props)):
            prop = openapi_props[field]
            expected_kind = openapi_kind(prop)
            actual_kind = kotlin_kind(android_props[field])
            if expected_kind != actual_kind and "unknown" not in (
                expected_kind,
                actual_kind,
            ):
                failures.append(
                    f"{android_name}.{field}: backend is {expected_kind}, "
                    f"Android is {actual_kind} ({android_props[field]})"
                )
            expected_nullable = openapi_nullable(prop)
            actual_nullable = android_props[field].rstrip().endswith("?")
            if expected_nullable != actual_nullable:
                failures.append(
                    f"{android_name}.{field}: backend nullable={expected_nullable}, "
                    f"Android nullable={actual_nullable}"
                )

        print(
            f"OK {android_name}: {len(openapi_props)} fields match "
            f"OpenAPI {backend_name}"
        )

    if failures:
        print("\nContract parity failures:")
        for failure in failures:
            print(f"  - {failure}")
        return 1
    print("\nContract parity OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
