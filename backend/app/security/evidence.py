from __future__ import annotations

import hashlib
import io
import logging
import socket
import struct
from dataclasses import dataclass
from enum import Enum
from typing import Protocol

from PIL import Image, UnidentifiedImageError
from pypdf import PdfReader, PdfWriter

from app.config import is_production_environment
from app.security.docx import DOCX_EXTENSION, DOCX_MIME, validate_docx_container

logger = logging.getLogger("anita.evidence")

EICAR_MARKER = (
    "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"
)
IMAGE_FORMATS = {
    "image/jpeg": ("JPEG", ".jpg"),
    "image/png": ("PNG", ".png"),
    "image/webp": ("WEBP", ".webp"),
}
# CQW/D-CQW-06: .docx is accepted after container validation (macros and
# unsafe paths rejected); legacy .doc is deliberately not accepted.
ALLOWED_MIMES = set(IMAGE_FORMATS) | {"application/pdf", DOCX_MIME}
UNSUPPORTED_MEDIA_MESSAGE = (
    "Only JPEG, PNG, WebP, PDF and Word (.docx) files are accepted."
)


class ScanVerdict(str, Enum):
    CLEAN = "clean"
    INFECTED = "infected"
    ERROR = "error"


@dataclass(frozen=True)
class ScanResult:
    verdict: ScanVerdict
    engine: str
    signature: str | None = None


@dataclass(frozen=True)
class EvidenceResult:
    content: bytes
    mime: str
    extension: str
    original_sha256: str
    stored_sha256: str
    scan: ScanResult
    cdr_applied: bool


class EvidenceError(Exception):
    def __init__(self, status_code: int, code: str, detail: str) -> None:
        super().__init__(detail)
        self.status_code = status_code
        self.code = code
        self.detail = detail


class MalwareScanner(Protocol):
    def scan(self, content: bytes, mime: str) -> ScanResult: ...


class SignatureScanner:
    """Development scanner for the test corpus; not a production AV engine."""

    def scan(self, content: bytes, mime: str) -> ScanResult:
        text = content.decode("latin-1", errors="ignore")
        if EICAR_MARKER in text:
            return ScanResult(ScanVerdict.INFECTED, "signature-dev", "EICAR-Test-File")
        return ScanResult(ScanVerdict.CLEAN, "signature-dev")


class ClamAVScanner:
    """Minimal ClamAV INSTREAM client.

    Production uses a ClamAV daemon (or a managed scanning service) behind
    ``CLAMAV_HOST``/``CLAMAV_PORT``. The scanner never executes the file.
    """

    def __init__(self, host: str, port: int = 3310, timeout: float = 10.0) -> None:
        self.host = host
        self.port = port
        self.timeout = timeout

    def scan(self, content: bytes, mime: str) -> ScanResult:
        try:
            with socket.create_connection((self.host, self.port), timeout=self.timeout) as sock:
                sock.sendall(b"zINSTREAM\0")
                for offset in range(0, len(content), 64 * 1024):
                    chunk = content[offset : offset + 64 * 1024]
                    sock.sendall(struct.pack("!I", len(chunk)) + chunk)
                sock.sendall(struct.pack("!I", 0))
                response = b""
                while not response.endswith(b"\0"):
                    data = sock.recv(4096)
                    if not data:
                        break
                    response += data
        except OSError as exc:
            logger.warning("clamav scan unavailable: %s", exc)
            return ScanResult(ScanVerdict.ERROR, "clamav", "unavailable")
        text = response.decode("utf-8", errors="ignore").strip("\0 \r\n")
        if text.endswith("OK"):
            return ScanResult(ScanVerdict.CLEAN, "clamav")
        if "FOUND" in text:
            signature = text.split(":")[-1].replace("FOUND", "").strip()
            return ScanResult(ScanVerdict.INFECTED, "clamav", signature or "unknown")
        return ScanResult(ScanVerdict.ERROR, "clamav", text or "unexpected response")


class BasicDisarmer:
    """Image re-encode + PDF sanitise.

    Images are decoded and re-encoded to strip EXIF/GPS and trailing data.
    PDFs are rebuilt page-by-page and root-level active content is removed.
    """

    def __init__(self, max_pixels: int = 40_000_000) -> None:
        self.max_pixels = max_pixels

    def disarm(self, content: bytes, mime: str) -> tuple[bytes, str, str]:
        if mime in IMAGE_FORMATS:
            return self._image(content, mime)
        if mime == "application/pdf":
            return self._pdf(content)
        raise EvidenceError(415, "UNSUPPORTED_MEDIA_TYPE", "Unsupported evidence type.")

    def _image(self, content: bytes, mime: str) -> tuple[bytes, str, str]:
        expected_format, extension = IMAGE_FORMATS[mime]
        try:
            image = Image.open(io.BytesIO(content))
            if image.format != expected_format:
                raise EvidenceError(422, "ATTACHMENT_TYPE_MISMATCH", "The image format does not match its media type.")
            if image.width * image.height > self.max_pixels:
                raise EvidenceError(422, "ATTACHMENT_TOO_LARGE", "The image dimensions exceed the limit.")
            image.load()
            if expected_format == "JPEG":
                image = image.convert("RGB")
                output = io.BytesIO()
                image.save(output, format="JPEG", quality=90, optimize=True)
            elif expected_format == "PNG":
                if image.mode not in ("RGB", "RGBA", "L", "LA"):
                    image = image.convert("RGBA")
                output = io.BytesIO()
                image.save(output, format="PNG", optimize=True)
            else:
                if image.mode not in ("RGB", "RGBA"):
                    image = image.convert("RGBA")
                output = io.BytesIO()
                image.save(output, format="WEBP", quality=90, method=4)
            return output.getvalue(), mime, extension
        except EvidenceError:
            raise
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            raise EvidenceError(422, "ATTACHMENT_INVALID_IMAGE", "The image could not be processed.") from exc

    def _pdf_rebuild(self, content: bytes) -> bytes:
        reader = PdfReader(io.BytesIO(content))
        if reader.is_encrypted:
            raise EvidenceError(422, "ATTACHMENT_ENCRYPTED_PDF", "Encrypted PDFs are not accepted.")
        writer = PdfWriter()
        for page in reader.pages:
            writer.add_page(page)
        root = writer.root_object
        for key in (
            "/OpenAction",
            "/AA",
            "/JavaScript",
            "/Launch",
            "/EmbeddedFiles",
            "/AcroForm",
            "/Names",
        ):
            if key in root:
                del root[key]
        for page in writer.pages:
            for key in ("/Annots", "/AA"):
                if key in page:
                    del page[key]
        output = io.BytesIO()
        writer.write(output)
        return output.getvalue()

    def _pdf(self, content: bytes) -> tuple[bytes, str, str]:
        try:
            # Two rebuild passes (cleanup ex-#17): pass 1 clones objects
            # reachable from the source pages (including active-content
            # clones) and then unlinks them; pass 2 rebuilds from the
            # sanitized output, so the unreferenced clones are never
            # cloned again and no active-content object is serialized.
            sanitized = self._pdf_rebuild(self._pdf_rebuild(content))
            return sanitized, "application/pdf", ".pdf"
        except EvidenceError:
            raise
        except Exception as exc:  # pypdf exposes several parse exception types
            raise EvidenceError(422, "ATTACHMENT_INVALID_PDF", "The PDF could not be processed.") from exc


class EvidencePipeline:
    def __init__(
        self,
        scanner: MalwareScanner,
        disarmer: BasicDisarmer,
        *,
        require_clean: bool = True,
    ) -> None:
        self.scanner = scanner
        self.disarmer = disarmer
        self.require_clean = require_clean

    def process(self, content: bytes, mime: str) -> EvidenceResult:
        if mime not in ALLOWED_MIMES:
            raise EvidenceError(415, "UNSUPPORTED_MEDIA_TYPE", UNSUPPORTED_MEDIA_MESSAGE)
        if mime == DOCX_MIME:
            # D-CQW-06: container validation runs BEFORE the malware scan and
            # the image/PDF disarmer is never applied to a Word file — once
            # macros, unsafe paths and zip bombs are rejected there is nothing
            # left to disarm (full CDR is the 29_AV_CDR_Pipeline follow-up).
            validate_docx_container(content)
        scan = self.scanner.scan(content, mime)
        if scan.verdict == ScanVerdict.INFECTED:
            raise EvidenceError(422, "ATTACHMENT_INFECTED", "The upload was rejected by the malware scanner.")
        if scan.verdict != ScanVerdict.CLEAN and self.require_clean:
            raise EvidenceError(503, "ATTACHMENT_SCAN_UNAVAILABLE", "The upload could not be scanned.")
        if mime == DOCX_MIME:
            digest = hashlib.sha256(content).hexdigest()
            return EvidenceResult(
                content=content,
                mime=mime,
                extension=DOCX_EXTENSION,
                original_sha256=digest,
                stored_sha256=digest,
                scan=scan,
                cdr_applied=False,
            )
        try:
            clean, clean_mime, extension = self.disarmer.disarm(content, mime)
        except EvidenceError:
            raise
        except Exception as exc:
            raise EvidenceError(422, "ATTACHMENT_CDR_FAILED", "The upload could not be sanitised.") from exc
        return EvidenceResult(
            content=clean,
            mime=clean_mime,
            extension=extension,
            original_sha256=hashlib.sha256(content).hexdigest(),
            stored_sha256=hashlib.sha256(clean).hexdigest(),
            scan=scan,
            cdr_applied=clean != content,
        )


def build_evidence_pipeline(settings) -> EvidencePipeline:
    if settings.clamav_host:
        scanner: MalwareScanner = ClamAVScanner(
            settings.clamav_host,
            settings.clamav_port,
        )
    else:
        if is_production_environment(settings.environment) and settings.av_required:
            raise RuntimeError("CLAMAV_HOST is required in production.")
        logger.warning("CLAMAV_HOST not set; using the development signature scanner")
        scanner = SignatureScanner()
    return EvidencePipeline(
        scanner,
        BasicDisarmer(max_pixels=settings.cdr_max_pixels),
        require_clean=settings.av_required,
    )
