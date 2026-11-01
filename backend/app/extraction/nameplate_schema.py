from __future__ import annotations

NAMEPLATE_PROMPT_VERSION = "nameplate-v1"

NAMEPLATE_SCHEMA: dict = {
    "type": "object",
    "additionalProperties": False,
    "required": ["make", "model", "serial_number", "equipment_type", "warnings"],
    "properties": {
        "make": {"type": ["string", "null"]},
        "model": {"type": ["string", "null"]},
        "serial_number": {"type": ["string", "null"]},
        "equipment_type": {"type": ["string", "null"]},
        "warnings": {"type": "array", "items": {"type": "string"}},
    },
}
