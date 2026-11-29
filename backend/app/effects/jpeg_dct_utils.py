from __future__ import annotations

import numpy as np


def component_indexes(component: str, component_count: int) -> list[int]:
    if component == "luma":
        return [0]
    if component == "chroma":
        return list(range(1, component_count))
    return list(range(component_count))


def read_blocks(coefficients: np.ndarray) -> tuple[np.ndarray, tuple[int, int]]:
    height, width = coefficients.shape
    if height % 8 or width % 8:
        raise ValueError("JPEG coefficient array is not block aligned")
    block_shape = (height // 8, width // 8)
    blocks = (
        coefficients.reshape(block_shape[0], 8, block_shape[1], 8)
        .transpose(0, 2, 1, 3)
        .copy()
        .reshape(block_shape[0], block_shape[1], 64)
    )
    return blocks, block_shape


def write_blocks(
    coefficients: np.ndarray,
    blocks: np.ndarray,
    block_shape: tuple[int, int],
) -> None:
    coefficients[:] = (
        blocks.reshape(block_shape[0], block_shape[1], 8, 8)
        .transpose(0, 2, 1, 3)
        .reshape(coefficients.shape)
    )
