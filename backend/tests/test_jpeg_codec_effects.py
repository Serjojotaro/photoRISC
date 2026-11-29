from __future__ import annotations

import io

import numpy as np
import pytest
from PIL import Image

from app.effects import EFFECT_REGISTRY
from app.effects.codec_base import JPEGCodecEffect
from app.jpeg_codec import parse_jpeg_segments
from app.rendering import apply_codec_effect
from app.worker import process_next_job
from tests.conftest import make_jpeg


CODEC_IDS = [
    effect_id
    for effect_id, effect in EFFECT_REGISTRY.items()
    if isinstance(effect, JPEGCodecEffect)
]


def codec_jpeg() -> bytes:
    y, x = np.mgrid[0:192, 0:256]
    array = np.dstack(
        (
            (x * 2 + y) % 256,
            (x + y * 3) % 256,
            ((x // 16) * 37 + (y // 16) * 11) % 256,
        )
    ).astype(np.uint8)
    output = io.BytesIO()
    Image.fromarray(array).save(
        output,
        format="JPEG",
        quality=90,
        subsampling=2,
    )
    return output.getvalue()


def test_codec_registry_metadata() -> None:
    assert set(CODEC_IDS) == {
        "jpeg_dct_corruption",
        "jpeg_quantization_break",
        "jpeg_chroma_collapse",
        "jpeg_entropy_splice",
        "jpeg_scan_truncate",
        "jpeg_marker_damage",
    }
    for effect_id in CODEC_IDS:
        effect = EFFECT_REGISTRY[effect_id]
        assert effect.codec == "jpeg"
        assert effect.mutates_encoded_data is True


@pytest.mark.parametrize("effect_id", CODEC_IDS)
def test_codec_effect_mutates_and_decodes(effect_id: str) -> None:
    effect = EFFECT_REGISTRY[effect_id]
    assert isinstance(effect, JPEGCodecEffect)
    source = codec_jpeg()
    original = source

    array, _, mutated = apply_codec_effect(
        effect,
        source,
        effect.default_params(),
        12345,
    )

    assert source == original
    assert mutated != source
    assert array.shape == (192, 256, 3)
    assert array.dtype == np.uint8


@pytest.mark.parametrize("effect_id", CODEC_IDS)
def test_codec_effect_is_deterministic(effect_id: str) -> None:
    effect = EFFECT_REGISTRY[effect_id]
    assert isinstance(effect, JPEGCodecEffect)
    source = codec_jpeg()
    params = effect.default_params()

    first = effect.apply_jpeg(source, params, seed=9876)
    second = effect.apply_jpeg(source, params, seed=9876)
    third = effect.apply_jpeg(source, params, seed=9877)

    assert first == second
    if effect.uses_seed:
        assert first != third
    else:
        assert first == third


def test_marker_parser_handles_scan_and_eoi() -> None:
    segments = parse_jpeg_segments(codec_jpeg())
    markers = [segment.marker for segment in segments]
    assert 0xD8 in markers
    assert 0xDA in markers
    assert 0xD9 in markers
    scan = next(segment for segment in segments if segment.marker == 0xDA)
    assert scan.entropy_start is not None
    assert scan.entropy_end is not None
    assert scan.entropy_end > scan.entropy_start


def test_codec_effect_pipeline_through_api(client, settings) -> None:
    response = client.post(
        "/api/v1/assets",
        files={"file": ("codec.jpg", make_jpeg(), "image/jpeg")},
    )
    asset = response.json()
    operations = [
        {
            "id": "dct",
            "type": "jpeg_dct_corruption",
            "enabled": True,
            "params": {
                "channel": "luma",
                "band_low": 4,
                "band_high": 36,
                "block_probability": 0.12,
                "strength": 12,
                "operation": "add",
            },
            "seed": 771,
        },
        {
            "id": "truncate",
            "type": "jpeg_scan_truncate",
            "enabled": True,
            "params": {"percent": 0.1, "target": "last"},
            "seed": None,
        },
    ]
    recipe = client.post(
        f"/api/v1/assets/{asset['id']}/recipes",
        json={
            "schema_version": 1,
            "name": "Codec",
            "operations": operations,
        },
    )
    assert recipe.status_code == 201, recipe.text
    render = client.post(
        "/api/v1/renders",
        json={
            "recipe_id": recipe.json()["recipe_id"],
            "mode": "preview",
        },
    )
    assert render.status_code == 202, render.text
    assert process_next_job(settings) is True
    assert process_next_job(settings) is True
    status = client.get(f"/api/v1/renders/{render.json()['render_id']}")
    assert status.status_code == 200
    assert status.json()["status"] == "completed", status.text
    content = client.get(status.json()["content_url"])
    assert content.status_code == 200
    with Image.open(io.BytesIO(content.content)) as image:
        assert image.size == (1200, 800)
