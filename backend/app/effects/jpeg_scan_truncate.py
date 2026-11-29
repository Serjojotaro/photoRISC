from __future__ import annotations

from typing import Literal

from pydantic import Field

from app.effects.base import StrictParams
from app.effects.codec_base import JPEGCodecEffect
from app.jpeg_codec import truncate_scan


class JPEGScanTruncateParams(StrictParams):
    percent: float = Field(0.25, ge=0.01, le=0.95, title="Обрезать")
    target: Literal["last", "first"] = Field("last", title="Scan")


class JPEGScanTruncateEffect(JPEGCodecEffect):
    effect_id = "jpeg_scan_truncate"
    display_name = "JPEG scan truncation"
    description = "Обрезает реальный хвост entropy-coded scan и добавляет EOI."
    category = "codec"
    params_model = JPEGScanTruncateParams

    def apply_jpeg(
        self,
        jpeg_bytes: bytes,
        params: dict,
        seed: int | None = None,
        *,
        severity_scale: float = 1.0,
    ) -> bytes:
        validated = JPEGScanTruncateParams.model_validate(params)
        return truncate_scan(
            jpeg_bytes,
            percent=min(
                0.95,
                validated.percent * max(0.25, severity_scale),
            ),
            target=validated.target,
        )
