from __future__ import annotations

from abc import abstractmethod

import numpy as np

from app.effects.base import BaseEffect


class JPEGCodecEffect(BaseEffect):
    codec = "jpeg"
    mutates_encoded_data = True

    def apply(
        self,
        image: np.ndarray,
        params: dict,
        seed: int | None = None,
    ) -> np.ndarray:
        raise RuntimeError("JPEG codec effects require encoded JPEG bytes")

    @abstractmethod
    def apply_jpeg(
        self,
        jpeg_bytes: bytes,
        params: dict,
        seed: int | None = None,
        *,
        severity_scale: float = 1.0,
    ) -> bytes:
        raise NotImplementedError
