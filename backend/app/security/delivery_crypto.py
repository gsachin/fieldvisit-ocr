"""Authenticated encryption for verification codes awaiting customer delivery.

D-04 constraint: the provider request may carry the six-digit code, but the
code must never persist in plaintext (outbox payload, logs or audit). The
dispatcher therefore stores only AES-256-GCM ciphertext on the outbox row,
bound to the ticket ID as associated data so a ciphertext lifted onto another
ticket's row cannot be replayed there. The plaintext exists only in memory
inside the dispatcher immediately before the provider call, and the
ciphertext is purged on any terminal delivery status.
"""
from __future__ import annotations

import base64
import os

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

_NONCE_BYTES = 12
_INFO = b"anita-verification-delivery-v1"


def _key(secret: str) -> AESGCM:
    if not secret:
        raise RuntimeError("Verification delivery secret is not configured.")
    derived = HKDF(
        algorithm=SHA256(), length=32, salt=None, info=_INFO
    ).derive(secret.encode("utf-8"))
    return AESGCM(derived)


def encrypt_code(secret: str, *, ticket_id: str, code: str) -> str:
    return encrypt_reference_code(secret, reference=ticket_id, code=code)


def decrypt_code(secret: str, *, ticket_id: str, ciphertext_b64: str) -> str:
    return decrypt_reference_code(secret, reference=ticket_id, ciphertext_b64=ciphertext_b64)


def encrypt_reference_code(secret: str, *, reference: str, code: str) -> str:
    """Encrypt a code bound to an arbitrary reference (ticket or contact row)."""
    nonce = os.urandom(_NONCE_BYTES)
    ciphertext = _key(secret).encrypt(
        nonce, code.encode("utf-8"), reference.encode("utf-8")
    )
    return base64.b64encode(nonce + ciphertext).decode("ascii")


def decrypt_reference_code(
    secret: str, *, reference: str, ciphertext_b64: str
) -> str:
    raw = base64.b64decode(ciphertext_b64.encode("ascii"))
    nonce, ciphertext = raw[:_NONCE_BYTES], raw[_NONCE_BYTES:]
    plaintext = _key(secret).decrypt(
        nonce, ciphertext, reference.encode("utf-8")
    )
    return plaintext.decode("utf-8")
