from __future__ import annotations

from io import BytesIO

from PIL import Image


def image_bytes(fmt: str = "JPEG", size: tuple[int, int] = (8, 8)) -> bytes:
    color = (220, 30, 30) if fmt.upper() == "JPEG" else (30, 160, 120, 255)
    mode = "RGB" if fmt.upper() == "JPEG" else "RGBA"
    output = BytesIO()
    Image.new(mode, size, color).save(output, format=fmt.upper())
    return output.getvalue()
