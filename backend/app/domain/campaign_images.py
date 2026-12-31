"""Imagens da campanha: tipo conferido pelos bytes, dimensões, limite de tamanho e limpeza de metadados.

O tipo declarado pelo navegador não vale como prova. A leitura percorre a estrutura do arquivo,
recusa o que estiver truncado e devolve uma cópia sem EXIF, XMP, comentários nem bytes sobrando
depois do fim. Do EXIF só a orientação de uma foto JPEG é preservada.
"""

from __future__ import annotations

import struct
from dataclasses import dataclass

from app.domain.errors import InvalidInput, LimitExceeded

MAX_BYTES = 5 * 1024 * 1024
MAX_SIDE = 4096
EXTENSIONS = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp"}
NOT_AN_IMAGE = "O arquivo não é uma imagem PNG, JPEG ou WebP válida."
TOO_LARGE = "A imagem passa de 5 MB."
TOO_WIDE = f"A imagem passa de {MAX_SIDE} pixels em um dos lados."

_PNG = b"\x89PNG\r\n\x1a\n"
_PNG_METADATA = frozenset({b"eXIf", b"tEXt", b"zTXt", b"iTXt", b"tIME"})
_JPEG_FRAMES = frozenset({0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF})


@dataclass(frozen=True)
class CheckedImage:
    data: bytes
    mime: str
    width: int
    height: int


def check_image(data: bytes, declared: str | None = None) -> CheckedImage:
    """Valida e limpa; ``declared``, quando informado, precisa bater com o que os bytes mostram."""
    if len(data) > MAX_BYTES:
        raise LimitExceeded(TOO_LARGE)
    try:
        if data.startswith(_PNG):
            clean, mime, width, height = _png(data)
        elif data.startswith(b"\xff\xd8\xff"):
            clean, mime, width, height = _jpeg(data)
        elif data[:4] == b"RIFF" and data[8:12] == b"WEBP":
            clean, mime, width, height = _webp(data)
        else:
            raise InvalidInput(NOT_AN_IMAGE)
    except (struct.error, IndexError, ValueError) as error:
        raise InvalidInput(NOT_AN_IMAGE) from error
    if declared and declared != mime:
        raise InvalidInput("O tipo informado não confere com o conteúdo do arquivo.")
    if not width or not height:
        raise InvalidInput(NOT_AN_IMAGE)
    if width > MAX_SIDE or height > MAX_SIDE:
        raise LimitExceeded(TOO_WIDE)
    return CheckedImage(clean, mime, width, height)


def _png(data: bytes) -> tuple[bytes, str, int, int]:
    position, kept, size, has_data = len(_PNG), [_PNG], None, False
    while position < len(data):
        length = struct.unpack(">I", data[position:position + 4])[0]
        kind = data[position + 4:position + 8]
        end = position + 12 + length
        if end > len(data):
            raise ValueError("truncated")
        if size is None:
            if kind != b"IHDR" or length != 13:
                raise ValueError("header")
            size = struct.unpack(">II", data[position + 8:position + 16])
        has_data = has_data or kind == b"IDAT"
        if kind not in _PNG_METADATA:
            kept.append(data[position:end])
        position = end
        if kind == b"IEND":
            if not has_data:
                raise ValueError("empty")
            return b"".join(kept), "image/png", size[0], size[1]
    raise ValueError("no end")


def _orientation(segment: bytes) -> int:
    """Orientação (1 a 8) do EXIF de um segmento APP1; 1 quando não há."""
    if not segment.startswith(b"Exif\x00\x00"):
        return 1
    tiff = segment[6:]
    order = {b"II": "<", b"MM": ">"}.get(tiff[:2])
    if order is None:
        return 1
    try:
        offset = struct.unpack(order + "I", tiff[4:8])[0]
        for index in range(struct.unpack(order + "H", tiff[offset:offset + 2])[0]):
            entry = tiff[offset + 2 + index * 12:offset + 14 + index * 12]
            if struct.unpack(order + "H", entry[:2])[0] == 0x0112:
                value = struct.unpack(order + "H", entry[8:10])[0]
                return value if 1 <= value <= 8 else 1
    except struct.error:
        return 1
    return 1


def _orientation_segment(value: int) -> bytes:
    tiff = b"MM\x00*" + struct.pack(">IHHHIHHI", 8, 1, 0x0112, 3, 1, value, 0, 0)
    payload = b"Exif\x00\x00" + tiff
    return b"\xff\xe1" + struct.pack(">H", len(payload) + 2) + payload


def _jpeg(data: bytes) -> tuple[bytes, str, int, int]:
    position, kept, size, orientation = 2, [], None, 1
    while position < len(data):
        if data[position] != 0xFF:
            raise ValueError("marker")
        while data[position + 1] == 0xFF:
            position += 1
        marker = data[position + 1]
        length = struct.unpack(">H", data[position + 2:position + 4])[0]
        end = position + 2 + length
        if length < 2 or end > len(data):
            raise ValueError("truncated")
        if marker in _JPEG_FRAMES:
            height, width = struct.unpack(">HH", data[position + 5:position + 9])
            size = (width, height)
        if marker == 0xDA:
            finish = data.rfind(b"\xff\xd9")
            if size is None or finish < end:
                raise ValueError("no scan")
            head = [b"\xff\xd8"] + ([_orientation_segment(orientation)] if orientation != 1 else [])
            return b"".join([*head, *kept, data[position:finish + 2]]), "image/jpeg", size[0], size[1]
        if marker == 0xE1:
            orientation = _orientation(data[position + 4:end]) if orientation == 1 else orientation
        elif marker not in (0xED, 0xFE):
            kept.append(data[position:end])
        position = end
    raise ValueError("no scan")


def _webp(data: bytes) -> tuple[bytes, str, int, int]:
    total = struct.unpack("<I", data[4:8])[0] + 8
    if total > len(data):
        raise ValueError("truncated")
    position, chunks, size, has_picture = 12, [], None, False
    while position + 8 <= total:
        kind = data[position:position + 4]
        length = struct.unpack("<I", data[position + 4:position + 8])[0]
        end = position + 8 + length + (length & 1)
        if position + 8 + length > total:
            raise ValueError("truncated")
        body = data[position + 8:position + 8 + length]
        if kind == b"VP8X":
            size = (int.from_bytes(body[4:7], "little") + 1, int.from_bytes(body[7:10], "little") + 1)
            body = bytes([body[0] & ~0x0C]) + body[1:]
        elif kind == b"VP8 ":
            has_picture = True
            if body[3:6] != b"\x9d\x01\x2a":
                raise ValueError("frame")
            width, height = struct.unpack("<HH", body[6:10])
            size = size or (width & 0x3FFF, height & 0x3FFF)
        elif kind == b"VP8L":
            has_picture = True
            bits = struct.unpack("<I", body[1:5])[0]
            if body[0] != 0x2F:
                raise ValueError("frame")
            size = size or ((bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1)
        elif kind == b"ANMF":
            has_picture = True
        if kind not in (b"EXIF", b"XMP "):
            chunks.append(kind + struct.pack("<I", len(body)) + body + (b"\x00" if len(body) & 1 else b""))
        position = end
    if size is None or not has_picture:
        raise ValueError("empty")
    payload = b"WEBP" + b"".join(chunks)
    return b"RIFF" + struct.pack("<I", len(payload)) + payload, "image/webp", size[0], size[1]
