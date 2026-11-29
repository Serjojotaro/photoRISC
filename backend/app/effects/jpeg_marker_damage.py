from __future__ import annotations

from typing import Literal

import numpy as np
from pydantic import Field

from app.effects.base import StrictParams
from app.effects.codec_base import JPEGCodecEffect
from app.jpeg_codec import (
    mutate_huffman_symbols,
    mutate_restart_interval,
)


class JPEGMarkerDamageParams(StrictParams):
    target: Literal["huffman", "restart", "both"] = Field(
        "huffman",
        title="Маркеры",
    )
    mutations: int = Field(1, ge=1, le=16, title="Изменений")
    restart_interval: int = Field(3, ge=1, le=65535, title="Restart interval")


class JPEGMarkerDamageEffect(JPEGCodecEffect):
    effect_id = "jpeg_marker_damage"
    display_name = "JPEG marker damage"
    description = "Повреждает Huffman-символы или restart interval JPEG."
    category = "codec"
    uses_seed = True
    params_model = JPEGMarkerDamageParams

    def apply_jpeg(
        self,
        jpeg_bytes: bytes,
        params: dict,
        seed: int | None = None,
        *,
        severity_scale: float = 1.0,
    ) -> bytes:
        validated = JPEGMarkerDamageParams.model_validate(params)
        rng = np.random.default_rng(seed)
        output = jpeg_bytes
        if validated.target in {"huffman", "both"}:
            mutation_count = round(validated.mutations * severity_scale)
            if mutation_count > 0:
                output = mutate_huffman_symbols(
                    output,
                    mutations=mutation_count,
                    rng=rng,
                )
        if validated.target in {"restart", "both"}:
            if severity_scale >= 0.3:
                output = mutate_restart_interval(
                    output,
                    interval=max(
                        1,
                        round(validated.restart_interval * severity_scale),
                    ),
                )
        return output
