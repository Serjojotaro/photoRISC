from __future__ import annotations

import tempfile
from dataclasses import dataclass
from pathlib import Path

import jpegio


SOI = 0xD8
EOI = 0xD9
SOS = 0xDA
DHT = 0xC4
DRI = 0xDD
RST0 = 0xD0
RST7 = 0xD7


@dataclass(frozen=True, slots=True)
class JPEGSegment:
    marker: int
    marker_start: int
    marker_end: int
    entropy_start: int | None = None
    entropy_end: int | None = None


def _next_marker(data: bytes, start: int) -> tuple[int, int]:
    index = start
    size = len(data)
    while index < size - 1:
        if data[index] != 0xFF:
            index += 1
            continue
        marker_start = index
        while index < size and data[index] == 0xFF:
            index += 1
        if index >= size:
            break
        marker = data[index]
        if marker == 0x00:
            index += 1
            continue
        if marker == 0xFF:
            continue
        return marker_start, marker
    raise ValueError("JPEG marker not found")


def _entropy_end(data: bytes, start: int) -> tuple[int, int]:
    index = start
    size = len(data)
    while index < size - 1:
        if data[index] != 0xFF:
            index += 1
            continue
        marker_start = index
        while index < size and data[index] == 0xFF:
            index += 1
        if index >= size:
            break
        marker = data[index]
        if marker == 0x00 or RST0 <= marker <= RST7:
            index += 1
            continue
        return marker_start, marker
    raise ValueError("End of JPEG scan not found")


def parse_jpeg_segments(data: bytes) -> list[JPEGSegment]:
    if len(data) < 4 or data[:2] != b"\xff\xd8":
        raise ValueError("Not a JPEG stream")
    segments: list[JPEGSegment] = [JPEGSegment(SOI, 0, 2)]
    position = 2
    while position < len(data):
        marker_start, marker = _next_marker(data, position)
        if marker in {SOI, EOI, 0x01, *range(RST0, RST7 + 1)}:
            marker_end = marker_start + 2
            segments.append(JPEGSegment(marker, marker_start, marker_end))
            position = marker_end
            if marker == EOI:
                break
            continue
        if marker_start + 4 > len(data):
            raise ValueError("Truncated JPEG marker")
        length = int.from_bytes(data[marker_start + 2 : marker_start + 4], "big")
        if length < 2:
            raise ValueError("Invalid JPEG segment length")
        marker_end = marker_start + 2 + length
        if marker_end > len(data):
            raise ValueError("JPEG segment exceeds file")
        if marker == SOS:
            entropy_start = marker_end
            entropy_end, _ = _entropy_end(data, entropy_start)
            segments.append(
                JPEGSegment(
                    marker,
                    marker_start,
                    marker_end,
                    entropy_start,
                    entropy_end,
                )
            )
            position = entropy_end
        else:
            segments.append(JPEGSegment(marker, marker_start, marker_end))
            position = marker_end
    return segments


def _safe_chunk_boundaries(entropy: bytes) -> list[int]:
    boundaries = [0]
    for index in range(1, len(entropy)):
        if entropy[index - 1] != 0xFF:
            boundaries.append(index)
    boundaries.append(len(entropy))
    return boundaries


def splice_entropy(
    data: bytes,
    *,
    chunk_count: int,
    probability: float,
    mode: str,
    rng,
) -> bytes:
    if probability <= 0:
        return data
    segments = parse_jpeg_segments(data)
    scans = [segment for segment in segments if segment.marker == SOS]
    if not scans:
        raise ValueError("JPEG scan is missing")
    scan = scans[0]
    assert scan.entropy_start is not None and scan.entropy_end is not None
    entropy = data[scan.entropy_start : scan.entropy_end]
    boundaries = _safe_chunk_boundaries(entropy)
    if len(boundaries) < 4:
        raise ValueError("JPEG entropy stream is too small")
    count = min(chunk_count, len(boundaries) - 1)
    cuts = sorted(
        rng.choice(boundaries[1:-1], size=count - 1, replace=False).tolist()
    )
    points = [0, *cuts, len(entropy)]
    chunks = [
        entropy[points[index] : points[index + 1]]
        for index in range(len(points) - 1)
    ]
    selected = rng.random(len(chunks)) < probability
    if not selected.any():
        selected[rng.integers(0, len(chunks))] = True

    if mode == "reorder":
        selected_indexes = [index for index, value in enumerate(selected) if value]
        shuffled = chunks.copy()
        values = [chunks[index] for index in selected_indexes]
        rng.shuffle(values)
        for index, value in zip(selected_indexes, values, strict=True):
            shuffled[index] = value
    elif mode == "duplicate":
        shuffled = [
            chunk for index, chunk in enumerate(chunks) if selected[index]
        ] + chunks
    elif mode == "drop":
        shuffled = [
            chunk for index, chunk in enumerate(chunks) if not selected[index]
        ]
        if not shuffled:
            shuffled = [chunks[0]]
    else:
        raise ValueError(f"Unsupported entropy splice mode: {mode}")

    replacement = b"".join(shuffled)
    return (
        data[: scan.entropy_start]
        + replacement
        + data[scan.entropy_end :]
    )


def truncate_scan(
    data: bytes,
    *,
    percent: float,
    target: str,
) -> bytes:
    segments = parse_jpeg_segments(data)
    scans = [segment for segment in segments if segment.marker == SOS]
    if not scans:
        raise ValueError("JPEG scan is missing")
    scan = scans[-1] if target == "last" else scans[0]
    assert scan.entropy_start is not None and scan.entropy_end is not None
    entropy_length = scan.entropy_end - scan.entropy_start
    keep = max(1, int(entropy_length * (1 - percent)))
    cut = scan.entropy_start + keep
    return data[:cut] + b"\xff\xd9"


def mutate_huffman_symbols(
    data: bytes,
    *,
    mutations: int,
    rng,
) -> bytes:
    segments = parse_jpeg_segments(data)
    offsets: list[int] = []
    for segment in segments:
        if segment.marker != DHT:
            continue
        position = segment.marker_end
        payload_end = segment.marker_end
        payload_start = segment.marker_start + 4
        position = payload_start
        while position < payload_end:
            if position + 17 > payload_end:
                break
            counts = data[position + 1 : position + 17]
            symbol_count = sum(counts)
            symbol_start = position + 17
            symbol_end = symbol_start + symbol_count
            if symbol_end > payload_end:
                break
            offsets.extend(range(symbol_start, symbol_end))
            position = symbol_end
    if not offsets:
        raise ValueError("JPEG Huffman tables are missing")
    output = bytearray(data)
    count = max(1, min(mutations, len(offsets)))
    for index in rng.choice(offsets, size=count, replace=False):
        output[int(index)] ^= int(rng.integers(1, 16))
    return bytes(output)


def mutate_restart_interval(
    data: bytes,
    *,
    interval: int,
) -> bytes:
    segments = parse_jpeg_segments(data)
    for segment in segments:
        if segment.marker == DRI:
            output = bytearray(data)
            output[segment.marker_start + 4 : segment.marker_start + 6] = (
                interval & 0xFFFF
            ).to_bytes(2, "big")
            return bytes(output)
    first_sos = next((segment for segment in segments if segment.marker == SOS), None)
    if first_sos is None:
        raise ValueError("JPEG scan is missing")
    marker = b"\xff\xdd\x00\x04" + (interval & 0xFFFF).to_bytes(2, "big")
    return data[: first_sos.marker_start] + marker + data[first_sos.marker_start :]


def mutate_jpeg_coefficients(
    jpeg_bytes: bytes,
    mutator,
) -> bytes:
    with tempfile.TemporaryDirectory(prefix="photorisc-jpeg-") as directory:
        source = Path(directory) / "source.jpg"
        destination = Path(directory) / "output.jpg"
        source.write_bytes(jpeg_bytes)
        jpeg = jpegio.read(str(source))
        mutator(jpeg)
        jpeg.write(str(destination))
        return destination.read_bytes()
