"""CQW/Step 5 (D-CQW-06): container validation for Word ``.docx`` uploads.

A ``.docx`` file is a ZIP of XML, so instead of parsing it we bound and
inspect the container before it reaches storage:

1. correct ZIP magic;
2. bounded entry count (``<= 100``) and bounded compression ratio
   (``<= 20x`` uncompressed/file size) — the zip-bomb guard;
3. no path traversal (zip-slip): no ``..`` component, no absolute or
   drive-qualified path, no backslash separators;
4. no macro payloads (``vbaProject.bin`` / ``vbaData.xml`` anywhere, and no
   ``*.bin`` under ``word/``);
5. the two parts every Word document must contain — ``[Content_Types].xml``
   and ``word/document.xml``.

Full content disarm (CDR) is deliberately **out of scope** and tracked as
``29_AV_CDR_Pipeline`` (CQW-01 §12): macros are rejected outright rather than
stripped, which is why D-CQW-06 allows ``.docx`` only and refuses legacy
``.doc`` (an OLE2 blob we cannot safely validate).
"""

from __future__ import annotations

import zipfile
from io import BytesIO
from typing import NoReturn

DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
DOCX_EXTENSION = ".docx"

_ZIP_MAGIC = b"PK\x03\x04"
_MAX_ENTRIES = 100
_MAX_COMPRESSION_RATIO = 20
_REQUIRED_PARTS = ("[Content_Types].xml", "word/document.xml")
_MACRO_BASENAMES = frozenset({"vbaproject.bin", "vbadata.xml"})


def _reject(status: int, code: str, detail: str) -> NoReturn:
    # Imported lazily: app.security.evidence imports this module, so a
    # module-level import here would close the cycle.
    from app.security.evidence import EvidenceError

    raise EvidenceError(status, code, detail)


def _is_unsafe_path(name: str) -> bool:
    if not name or name.startswith("/") or name.startswith("\\"):
        return True
    if "\\" in name:
        return True
    if len(name) > 1 and name[1] == ":":
        return True
    return any(part == ".." for part in name.split("/"))


def _is_macro_part(name: str) -> bool:
    lower = name.lower()
    basename = lower.rsplit("/", 1)[-1]
    if basename in _MACRO_BASENAMES:
        return True
    # LLD: any *.bin under word/ (embedded binary parts have no business
    # being in a document we accept as plain context).
    return lower.startswith("word/") and lower.endswith(".bin")


def validate_docx_container(content: bytes) -> None:
    """Raise :class:`EvidenceError` unless ``content`` is a safe, macro-free
    ``.docx``. Returns ``None`` when the container passes."""
    if not content or not content.startswith(_ZIP_MAGIC):
        _reject(
            415,
            "ATTACHMENT_INVALID_DOCX",
            "The file is not a valid Word (.docx) document.",
        )
    try:
        with zipfile.ZipFile(BytesIO(content)) as archive:
            infos = archive.infolist()
            if not infos:
                _reject(
                    415,
                    "ATTACHMENT_INVALID_DOCX",
                    "The file is not a valid Word (.docx) document.",
                )
            if len(infos) > _MAX_ENTRIES:
                _reject(
                    422,
                    "ATTACHMENT_UNSAFE_DOCX",
                    "The document contains too many embedded parts.",
                )
            uncompressed = 0
            names: set[str] = set()
            for info in infos:
                if _is_unsafe_path(info.filename):
                    _reject(
                        422,
                        "ATTACHMENT_UNSAFE_DOCX",
                        "The document contains an unsafe file path.",
                    )
                if _is_macro_part(info.filename):
                    _reject(
                        422,
                        "ATTACHMENT_DOCX_MACRO",
                        "Word documents containing macros are not accepted.",
                    )
                uncompressed += info.file_size
                names.add(info.filename)
            if uncompressed > _MAX_COMPRESSION_RATIO * max(len(content), 1):
                _reject(
                    422,
                    "ATTACHMENT_UNSAFE_DOCX",
                    "The document is compressed beyond the safe limit.",
                )
            for part in _REQUIRED_PARTS:
                if part not in names:
                    _reject(
                        415,
                        "ATTACHMENT_INVALID_DOCX",
                        "The file is not a valid Word (.docx) document.",
                    )
    except zipfile.BadZipFile as exc:
        # Imported lazily for the same reason as _reject().
        from app.security.evidence import EvidenceError

        raise EvidenceError(
            415,
            "ATTACHMENT_INVALID_DOCX",
            "The file is not a valid Word (.docx) document.",
        ) from exc
