"""Notification provider adapters (MOD-04/D-04). Adapters take plain data
and return provider message IDs; they must not depend on services, DB
models or HTTP routing (boundary rules). Vendor selection is PD-11; the
HTTP adapter here speaks a generic JSON gateway contract so any SMS
provider behind such a gateway (or a thin shim in front of a vendor API)
can be configured without code changes.
"""
