from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from app import db
from app.config import Settings
from app.effects import get_effect
from app.effects.codec_base import JPEGCodecEffect
from app.imaging import (
    decode_jpeg_bytes,
    encode_jpeg_bytes,
    load_image,
    write_image,
)


class CodecDecodeError(RuntimeError):
    pass

def _output_location(
    settings: Settings,
    job: dict,
) -> tuple[Path, str, int | None, int | None]:
    job_id = job["id"]
    if job["kind"] == "preview":
        return (
            settings.previews_dir / f"{job_id}.jpg",
            "jpeg",
            settings.preview_quality,
            settings.preview_max_size,
        )
    if job["kind"] == "render":
        return settings.renders_dir / f"{job_id}.png", "png", None, None
    if job["kind"] == "export":
        output_format = job["output_format"] or "jpeg"
        extension = "jpg" if output_format == "jpeg" else "png"
        return (
            settings.exports_dir / f"{job_id}.{extension}",
            output_format,
            job["output_quality"],
            None,
        )
    raise ValueError(f"Unsupported job kind: {job['kind']}")


def process_render_job(settings: Settings, job: dict) -> None:
    asset = db.get_asset(settings, job["asset_id"])
    if asset is None:
        return
    recipe = json.loads(job["recipe_snapshot"]) if job["recipe_snapshot"] else None
    if not recipe:
        raise ValueError("Render job has no recipe snapshot")

    destination, output_format, quality, max_size = _output_location(settings, job)
    source = db.project_path(settings, asset["relative_path"])
    try:
        array, icc_profile = load_image(source, max_size=max_size)
        jpeg_bytes = source.read_bytes() if max_size is None else None
        for operation in recipe["operations"]:
            if not operation.get("enabled", True):
                continue
            effect = get_effect(operation["type"])
            if effect is None:
                raise ValueError(f"Unknown effect: {operation['type']}")
            if isinstance(effect, JPEGCodecEffect):
                encoded = jpeg_bytes or encode_jpeg_bytes(array)
                array, icc_profile, jpeg_bytes = apply_codec_effect(
                    effect,
                    encoded,
                    operation["params"],
                    operation.get("seed"),
                )
            else:
                array = effect.apply(
                    array,
                    operation["params"],
                    operation.get("seed"),
                )
                jpeg_bytes = None

        write_image(
            settings,
            array,
            destination,
            output_format=output_format,
            quality=quality,
            icc_profile=icc_profile,
        )
        relative_path = destination.relative_to(settings.project_root).as_posix()
        completed = db.complete_job(
            settings,
            job_id=job["id"],
            output_relative_path=relative_path,
        )
    except Exception:
        destination.unlink(missing_ok=True)
        raise
    if not completed:
        destination.unlink(missing_ok=True)


def apply_codec_effect(
    effect: JPEGCodecEffect,
    jpeg_bytes: bytes,
    params: dict,
    seed: int | None,
) -> tuple[np.ndarray, bytes, bytes]:
    last_error: Exception | None = None
    for scale in (1.0, 0.5, 0.25):
        try:
            mutated = effect.apply_jpeg(
                jpeg_bytes,
                params,
                seed,
                severity_scale=scale,
            )
            array, icc_profile = decode_jpeg_bytes(
                mutated,
                allow_truncated=True,
            )
            return array, icc_profile, mutated
        except Exception as error:
            last_error = error
    raise CodecDecodeError(
        f"JPEG codec mutation could not be decoded: {effect.effect_id}"
    ) from last_error
