from __future__ import annotations

CENTRE_PROMPT_VERSION = "centre-v1"

CENTRE_SCHEMA: dict = {
    "type": "object",
    "additionalProperties": False,
    "required": [
        "centre_name",
        "owner_name",
        "contact_name",
        "phones",
        "services",
        "working_hours",
        "centre_code",
        "address",
        "visit_date",
    ],
    "properties": {
        "centre_name": {"type": ["string", "null"]},
        "owner_name": {"type": ["string", "null"]},
        "contact_name": {"type": ["string", "null"]},
        "phones": {"type": "array", "items": {"type": "string"}},
        "services": {"type": "array", "items": {"type": "string"}},
        "working_hours": {"type": ["string", "null"]},
        "centre_code": {"type": ["string", "null"]},
        "address": {
            "type": "object",
            "additionalProperties": False,
            "required": [
                "line1",
                "line2",
                "locality",
                "district",
                "state",
                "pin",
                "post_office",
                "post_office_name",
            ],
            "properties": {
                "line1": {"type": ["string", "null"]},
                "line2": {"type": ["string", "null"]},
                "locality": {"type": ["string", "null"]},
                "district": {"type": ["string", "null"]},
                "state": {"type": ["string", "null"]},
                "pin": {"type": ["string", "null"]},
                "post_office": {"type": ["string", "null"]},
                "post_office_name": {"type": ["string", "null"]},
            },
        },
        "visit_date": {"type": ["string", "null"]},
    },
}
