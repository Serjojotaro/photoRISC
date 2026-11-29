from __future__ import annotations

from typing import Literal

import numpy as np
from pydantic import Field

from app.effects.base import StrictParams
from app.effects.codec_base import JPEGCodecEffect
from app.effects.jpeg_dct_utils import read_blocks, write_blocks
from app.jpeg_codec import mutate_jpeg_coefficients


class JPEGChromaCollapseParams(StrictParams):
    band_low: int = Field(2, ge=1, le=63, title="Нижняя DCT-частота")
    band_high: int = Field(63, ge=1, le=63, title="Верхняя DCT-частота")
    block_probability: float = Field(0.55, ge=0, le=1, title="Вероятность блока")
    operation: Literal["zero", "randomize", "smear"] = Field(
        "zero",
        title="Операция",
    )
    strength: int = Field(10, ge=1, le=64, title="Сила")


class JPEGChromaCollapseEffect(JPEGCodecEffect):
    effect_id = "jpeg_chroma_collapse"
    display_name = "JPEG chroma collapse"
    description = "Разрушает дисковые коэффициенты Cb/Cr, сохраняя структуру яркости."
    category = "codec"
    uses_seed = True
    params_model = JPEGChromaCollapseParams

    def apply_jpeg(
        self,
        jpeg_bytes: bytes,
        params: dict,
        seed: int | None = None,
        *,
        severity_scale: float = 1.0,
    ) -> bytes:
        validated = JPEGChromaCollapseParams.model_validate(params)
        if validated.band_low > validated.band_high:
            raise ValueError("band_low must not exceed band_high")
        rng = np.random.default_rng(seed)
        probability = validated.block_probability * severity_scale
        strength = max(1, round(validated.strength * severity_scale))

        def mutate(jpeg) -> None:
            for component in range(1, len(jpeg.coef_arrays)):
                coefficients = jpeg.coef_arrays[component]
                blocks, block_shape = read_blocks(coefficients)
                selected = rng.random(block_shape) < probability
                if not selected.any():
                    continue
                low = validated.band_low
                high = validated.band_high + 1
                if validated.operation == "zero":
                    blocks[selected, low:high] = 0
                elif validated.operation == "randomize":
                    blocks[selected, low:high] = rng.integers(
                        -strength,
                        strength + 1,
                        size=(int(selected.sum()), high - low),
                    )
                else:
                    for y, x in np.argwhere(selected):
                        source_x = max(0, x - 1)
                        blocks[y, x, low:high] = blocks[y, source_x, low:high]
                blocks = np.clip(blocks, -32767, 32767)
                write_blocks(coefficients, blocks, block_shape)

        return mutate_jpeg_coefficients(jpeg_bytes, mutate)
