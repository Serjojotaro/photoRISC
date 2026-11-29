from __future__ import annotations

from typing import Literal

import numpy as np
from pydantic import Field

from app.effects.base import StrictParams
from app.effects.codec_base import JPEGCodecEffect
from app.jpeg_codec import splice_entropy


class JPEGEntropySpliceParams(StrictParams):
    chunks: int = Field(12, ge=3, le=64, title="Участков")
    probability: float = Field(0.4, ge=0, le=1, title="Вероятность")
    operation: Literal["reorder", "duplicate", "drop"] = Field(
        "reorder",
        title="Операция",
    )


class JPEGEntropySpliceEffect(JPEGCodecEffect):
    effect_id = "jpeg_entropy_splice"
    display_name = "JPEG entropy splice"
    description = "Переставляет или дублирует участки entropy-coded JPEG scan."
    category = "codec"
    uses_seed = True
    params_model = JPEGEntropySpliceParams

    def apply_jpeg(
        self,
        jpeg_bytes: bytes,
        params: dict,
        seed: int | None = None,
        *,
        severity_scale: float = 1.0,
    ) -> bytes:
        validated = JPEGEntropySpliceParams.model_validate(params)
        rng = np.random.default_rng(seed)
        chunk_count = max(3, round(validated.chunks * max(0.25, severity_scale)))
        probability = (
            min(1.0, validated.probability * severity_scale)
            if severity_scale >= 0.3
            else 0
        )
        return splice_entropy(
            jpeg_bytes,
            chunk_count=chunk_count,
            probability=probability,
            mode=validated.operation,
            rng=rng,
        )
