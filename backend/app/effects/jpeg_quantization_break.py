from __future__ import annotations

from typing import Literal

import numpy as np
from pydantic import Field

from app.effects.base import StrictParams
from app.effects.codec_base import JPEGCodecEffect
from app.jpeg_codec import mutate_jpeg_coefficients


class JPEGQuantizationBreakParams(StrictParams):
    table: Literal["all", "luma", "chroma"] = Field("all", title="Q-таблица")
    operation: Literal["amplify", "spikes", "zero", "scramble"] = Field(
        "spikes",
        title="Операция",
    )
    probability: float = Field(0.12, ge=0, le=1, title="Вероятность")
    strength: float = Field(2.5, ge=0.1, le=16, title="Сила")


class JPEGQuantizationBreakEffect(JPEGCodecEffect):
    effect_id = "jpeg_quantization_break"
    display_name = "JPEG quantization break"
    description = "Повреждает реальные таблицы квантования DQT."
    category = "codec"
    uses_seed = True
    params_model = JPEGQuantizationBreakParams

    def apply_jpeg(
        self,
        jpeg_bytes: bytes,
        params: dict,
        seed: int | None = None,
        *,
        severity_scale: float = 1.0,
    ) -> bytes:
        validated = JPEGQuantizationBreakParams.model_validate(params)
        rng = np.random.default_rng(seed)
        probability = min(1.0, validated.probability * severity_scale)
        strength = max(0.1, validated.strength * severity_scale)

        def mutate(jpeg) -> None:
            table_count = len(jpeg.quant_tables)
            targets = (
                range(table_count)
                if validated.table == "all"
                else [0]
                if validated.table == "luma"
                else list(range(1, table_count))
            )
            for index in targets:
                table = np.asarray(jpeg.quant_tables[index], dtype=np.int32).copy()
                selected = rng.random(table.shape) < probability
                if validated.operation == "amplify":
                    table = np.rint(table * strength)
                elif validated.operation == "spikes":
                    table[selected] = rng.integers(
                        1,
                        min(65535, round(64 * strength)) + 1,
                        size=int(selected.sum()),
                    )
                elif validated.operation == "zero":
                    table[selected] = 1
                elif validated.operation == "scramble":
                    values = table.flatten()
                    selected_values = values[selected.flatten()]
                    rng.shuffle(selected_values)
                    values[selected.flatten()] = selected_values
                    table = values.reshape(table.shape)
                jpeg.quant_tables[index][:] = np.clip(
                    table,
                    1,
                    65535,
                ).astype(np.uint16)

        return mutate_jpeg_coefficients(jpeg_bytes, mutate)
