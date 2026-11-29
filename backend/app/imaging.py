from __future__ import annotations

import io
import os
import threading
import uuid
from pathlib import Path

import numpy as np
from PIL import Image, ImageCms, ImageFile, ImageOps

from app.config import Settings

_TRUNCATED_DECODE_LOCK = threading.Lock()


def _to_srgb(image: Image.Image) -> tuple[Image.Image, bytes]:
    oriented = ImageOps.exif_transpose(image)
    icc_profile = image.info.get("icc_profile")
    srgb_profile = ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB"))
    if icc_profile:
        try:
            normalized = ImageCms.profileToProfile(
                oriented,
                ImageCms.ImageCmsProfile(io.BytesIO(icc_profile)),
                srgb_profile,
                outputMode="RGB",
            )
            return normalized, srgb_profile.tobytes()
        except (OSError, ImageCms.PyCMSError, ValueError):
            pass
    if oriented.mode == "RGBA":
        return oriented, srgb_profile.tobytes()
    return oriented.convert("RGB"), srgb_profile.tobytes()


def load_image(
    source: Path,
    *,
    max_size: int | None = None,
) -> tuple[np.ndarray, bytes]:
    with Image.open(source) as opened:
        image, profile = _to_srgb(opened)
        if max_size and max(image.size) > max_size:
            image.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
        array = np.array(image, dtype=np.uint8)
    return array, profile


def _decode_image(
    source: io.BytesIO,
    *,
    max_size: int | None,
) -> tuple[np.ndarray, bytes]:
    source.seek(0)
    with Image.open(source) as opened:
        image, profile = _to_srgb(opened)
        if max_size and max(image.size) > max_size:
            image.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
        array = np.array(image, dtype=np.uint8)
    return array, profile


def decode_jpeg_bytes(
    jpeg_bytes: bytes,
    *,
    max_size: int | None = None,
    allow_truncated: bool = True,
) -> tuple[np.ndarray, bytes]:
    source = io.BytesIO(jpeg_bytes)
    try:
        return _decode_image(source, max_size=max_size)
    except (OSError, ValueError) as error:
        if not allow_truncated:
            raise
        with _TRUNCATED_DECODE_LOCK:
            previous = ImageFile.LOAD_TRUNCATED_IMAGES
            ImageFile.LOAD_TRUNCATED_IMAGES = True
            try:
                return _decode_image(source, max_size=max_size)
            except (OSError, ValueError):
                raise error from None
            finally:
                ImageFile.LOAD_TRUNCATED_IMAGES = previous


def encode_jpeg_bytes(
    array: np.ndarray,
    *,
    quality: int = 95,
    subsampling: int = 2,
) -> bytes:
    image = Image.fromarray(array)
    if image.mode == "RGBA":
        image = image.convert("RGB")
    output = io.BytesIO()
    image.save(
        output,
        format="JPEG",
        quality=quality,
        subsampling=subsampling,
    )
    return output.getvalue()


def write_image(
    settings: Settings,
    array: np.ndarray,
    destination: Path,
    *,
    output_format: str,
    quality: int | None,
    icc_profile: bytes | None,
) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True)
    temp_path = settings.temp_dir / f"output-{uuid.uuid4()}.tmp"
    save_options: dict = {}
    if icc_profile:
        save_options["icc_profile"] = icc_profile

    try:
        image = Image.fromarray(array)
        if output_format == "jpeg":
            if image.mode == "RGBA":
                image = image.convert("RGB")
            image.save(
                temp_path,
                format="JPEG",
                quality=quality or 90,
                optimize=True,
                **save_options,
            )
        elif output_format == "png":
            image.save(temp_path, format="PNG", optimize=True, **save_options)
        else:
            raise ValueError(f"Unsupported output format: {output_format}")
        os.replace(temp_path, destination)
    finally:
        temp_path.unlink(missing_ok=True)
