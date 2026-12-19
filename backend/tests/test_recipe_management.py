from __future__ import annotations

from fastapi.testclient import TestClient


def create_recipe(
    client: TestClient,
    name: str,
    operations: list[dict] | None = None,
) -> dict:
    response = client.post(
        "/api/v1/recipes",
        json={
            "schema_version": 1,
            "name": name,
            "operations": operations or [],
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def noise_operation() -> dict:
    return {
        "id": "op-noise",
        "type": "noise",
        "enabled": True,
        "params": {"sigma": 12, "monochrome": False},
        "seed": 1234,
    }


def test_recipe_export_import_round_trip(client: TestClient) -> None:
    first = create_recipe(client, "Первый", [noise_operation()])
    second = create_recipe(client, "Второй", [])
    original_ids = {first["recipe_id"], second["recipe_id"]}

    exported = client.post(
        "/api/v1/recipes/export",
        json={"recipe_ids": [first["recipe_id"], second["recipe_id"]]},
    )
    assert exported.status_code == 200, exported.text
    bundle = exported.json()
    assert bundle["format"] == "photorisc.recipes"
    assert bundle["format_version"] == 1
    assert bundle["exported_at"]
    assert [item["name"] for item in bundle["recipes"]] == ["Первый", "Второй"]
    assert all(
        set(item) == {"schema_version", "name", "operations"}
        for item in bundle["recipes"]
    )
    assert bundle["recipes"][0]["operations"][0]["seed"] == 1234

    deleted = client.post(
        "/api/v1/recipes/bulk-delete",
        json={"recipe_ids": [first["recipe_id"], second["recipe_id"]]},
    )
    assert deleted.status_code == 200, deleted.text
    assert deleted.json() == {"deleted": 2, "missing_ids": []}
    assert client.get("/api/v1/recipes").json()["items"] == []

    bundle["recipes"][0]["name"] = "  Импортированный  "
    imported = client.post("/api/v1/recipes/import", json=bundle)
    assert imported.status_code == 201, imported.text
    payload = imported.json()
    assert payload["imported"] == 2
    assert len(payload["items"]) == 2
    assert payload["items"][0]["name"] == "Импортированный"
    assert payload["items"][0]["origin_asset_id"] is None
    assert payload["items"][0]["source_asset_id"] is None
    assert payload["items"][0]["revision"] == 1
    assert payload["items"][0]["operations"][0]["seed"] == 1234
    assert {
        item["recipe_id"] for item in payload["items"]
    }.isdisjoint(original_ids)
    assert len(client.get("/api/v1/recipes").json()["items"]) == 2


def test_recipe_bulk_delete_reports_missing_ids(client: TestClient) -> None:
    recipe = create_recipe(client, "Удаляемый")
    deleted = client.post(
        "/api/v1/recipes/bulk-delete",
        json={"recipe_ids": [recipe["recipe_id"], "missing-id"]},
    )
    assert deleted.status_code == 200, deleted.text
    assert deleted.json() == {
        "deleted": 1,
        "missing_ids": ["missing-id"],
    }
    assert (
        client.get(f"/api/v1/recipes/{recipe['recipe_id']}").status_code
        == 404
    )


def test_recipe_export_rejects_missing_recipe(client: TestClient) -> None:
    recipe = create_recipe(client, "Существующий")
    response = client.post(
        "/api/v1/recipes/export",
        json={"recipe_ids": [recipe["recipe_id"], "missing-id"]},
    )
    assert response.status_code == 404
    assert response.json()["code"] == "recipe_not_found"


def test_recipe_import_is_atomic_and_strict(client: TestClient) -> None:
    valid_recipe = {
        "schema_version": 1,
        "name": "Валидный",
        "operations": [noise_operation()],
    }
    unknown_effect = {
        "schema_version": 1,
        "name": "Ошибочный",
        "operations": [
            {
                "id": "op-broken",
                "type": "not_a_real_effect",
                "enabled": True,
                "params": {},
                "seed": None,
            }
        ],
    }
    invalid_effect = client.post(
        "/api/v1/recipes/import",
        json={
            "format": "photorisc.recipes",
            "format_version": 1,
            "recipes": [valid_recipe, unknown_effect],
        },
    )
    assert invalid_effect.status_code == 422
    assert invalid_effect.json()["code"] == "invalid_recipe"
    assert client.get("/api/v1/recipes").json()["items"] == []

    wrong_version = client.post(
        "/api/v1/recipes/import",
        json={
            "format": "photorisc.recipes",
            "format_version": 2,
            "recipes": [valid_recipe],
        },
    )
    assert wrong_version.status_code == 422
    assert wrong_version.json()["code"] == "invalid_recipe_import"
    assert "format_version" in wrong_version.json()["detail"]

    extra_field = client.post(
        "/api/v1/recipes/import",
        json={
            "format": "photorisc.recipes",
            "format_version": 1,
            "recipes": [
                {
                    **valid_recipe,
                    "unexpected": True,
                }
            ],
        },
    )
    assert extra_field.status_code == 422
    assert extra_field.json()["code"] == "invalid_recipe_import"
    assert client.get("/api/v1/recipes").json()["items"] == []
