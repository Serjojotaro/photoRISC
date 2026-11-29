from __future__ import annotations

from typing import Literal

import numpy as np
from pydantic import Field

from app.effects.base import StrictParams
from app.effects.codec_base import JPEGCodecEffect
from app.effects.jpeg_dct_utils import (
    component_indexes,
    read_blocks,
    write_blocks,
)
from app.jpeg_codec import mutate_jpeg_coefficients


class JPEGDCTCorruptionParams(StrictParams):
    channel: Literal["all", "luma", "chroma"] = Field("luma", title="Каналы")
    band_low: int = Field(4, ge=1, le=63, title="Нижняя DCT-частота")
    band_high: int = Field(40, ge=1, le=63, title="Верхняя DCT-частота")
    block_probability: float = Field(0.18, ge=0, le=1, title="Вероятность блока")
    strength: int = Field(16, ge=1, le=128, title="Сила")
    operation: Literal["add", "zero", "invert", "swap"] = Field(
        "add",
        title="Операция",
    )


class JPEGDCTCorruptionEffect(JPEGCodecEffect):
    effect_id = "jpeg_dct_corruption"
    display_name = "JPEG DCT corruption"
    description = "Изменяет реальные квантованные DCT-коэффициенты JPEG."
    category = "codec"
    uses_seed = True
    params_model = JPEGDCTCorruptionParams

    def apply_jpeg(
        self,
        jpeg_bytes: bytes,
        params: dict,
        seed: int | None = None,
        *,
        severity_scale: float = 1.0,
    ) -> bytes:
        validated = JPEGDCTCorruptionParams.model_validate(params)
        if validated.band_low > validated.band_high:
            raise ValueError("band_low must not exceed band_high")
        rng = np.random.default_rng(seed)
        probability = validated.block_probability * severity_scale
        strength = max(1, round(validated.strength * severity_scale))

        def mutate(jpeg) -> None:
            for component in component_indexes(
                validated.channel,
                len(jpeg.coef_arrays),
            ):
                coefficients = jpeg.coef_arrays[component]
                blocks, block_shape = read_blocks(coefficients)
                selected = rng.random(block_shape) < probability
                if not selected.any():
                    selected[int(rng.integers(0, block_shape[0])), int(rng.integers(0, block_shape[1]))] = True
                targets = blocks[selected]
                bands = targets[:, validated.band_low : validated.band_high + 1]
                if validated.operation == "add":
                    noise = rng.integers(
                        -strength,
                        strength + 1,
                        size=bands.shape,
                    )
                    bands[:] = bands + noise
                elif validated.operation == "zero":
                    bands[:] = 0
                elif validated.operation == "invert":
                    bands[:] = -bands
                else:
                    selected_indexes = np.argwhere(selected)
                    for y, x in selected_indexes:
                        target_y = int(rng.integers(0, block_shape[0]))
                        target_x = int(rng.integers(0, block_shape[1]))
                        low = validated.band_low
                        high = validated.band_high + 1
                        current = blocks[y, x, low:high].copy()
                        blocks[y, x, low:high] = blocks[target_y, target_x, low:high]
                        blocks[target_y, target_x, low:high] = current
                    targets = None
                if targets is not None:
                    blocks[selected] = targets
                blocks = np.clip(blocks, -32767, 32767)
                write_blocks(coefficients, blocks, block_shape)

        return mutate_jpeg_coefficients(jpeg_bytes, mutate)
