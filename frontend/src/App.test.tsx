import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "./App";

const version = {
  version: "0.4.0",
  build_sha: "abc12",
  build_timestamp: "2026-11-22T18:30:00Z",
  display: "0.4.0 abc12 2026-11-22T18:30:00Z",
};

const pendingAsset = {
  id: "asset-1",
  display_name: "forest.jpg",
  mime_type: "image/jpeg",
  size_bytes: 2048,
  width: 1200,
  height: 800,
  sha256: "hash",
  created_at: "2026-11-22T18:30:00Z",
  thumbnail_status: "pending",
  thumbnail_url: null,
  original_url: "/api/v1/assets/asset-1/original",
};

function jsonResponse(payload: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(payload), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("App", () => {
  it("shows the library and build version", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/version")) {
          return jsonResponse(version);
        }
        if (url.endsWith("/recipes")) {
          return jsonResponse({ items: [] });
        }
        return jsonResponse({
          items: [pendingAsset],
          total: 1,
          limit: 50,
          offset: 0,
        });
      }),
    );

    render(<App />);

    expect(await screen.findByText("forest.jpg")).toBeInTheDocument();
    expect(screen.getByText("Файлов: 1")).toBeInTheDocument();
    expect(screen.getByText("Рецептов: 0")).toBeInTheDocument();
    expect(screen.getByText("Готовим превью")).toBeInTheDocument();
    expect(
      screen.getByText("0.4.0 abc12 2026-11-22T18:30:00Z"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "GitHub: PhotoRISC" }),
    ).toHaveAttribute("href", "https://github.com/Serjojotaro/photoRISC");
    expect(
      screen.queryByText("github.com/Serjojotaro/photoRISC"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Только этот компьютер")).not.toBeInTheDocument();
  });

  it("uploads a selected JPEG", async () => {
    let uploaded = false;
    const fetchMock = vi.fn(
      (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith("/version")) {
          return jsonResponse(version);
        }
        if (url.endsWith("/recipes")) {
          return jsonResponse({ items: [] });
        }
        if (init?.method === "POST") {
          uploaded = true;
          return jsonResponse(pendingAsset, 201);
        }
        return jsonResponse({
          items: [],
          total: 0,
          limit: 50,
          offset: 0,
        });
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const { container } = render(<App />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));

    const input = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const file = new File(["jpeg"], "forest.jpg", { type: "image/jpeg" });
    await userEvent.upload(input, file);

    await waitFor(() => expect(uploaded).toBe(true));
    expect(await screen.findByText("forest.jpg")).toBeInTheDocument();
  });

  it("shows a safe fallback when version request fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/version")) {
          return Promise.resolve(new Response("{}", { status: 500 }));
        }
        if (url.endsWith("/recipes")) {
          return jsonResponse({ items: [] });
        }
        return jsonResponse({
          items: [],
          total: 0,
          limit: 50,
          offset: 0,
        });
      }),
    );

    render(<App />);
    expect(await screen.findByText("Версия недоступна")).toBeInTheDocument();
  });

  it("opens the editor, adds an effect and saves a recipe", async () => {
    const readyAsset = {
      ...pendingAsset,
      thumbnail_status: "ready",
      thumbnail_url: "/api/v1/assets/asset-1/thumbnail",
    };
    const noiseEffect = {
      id: "noise",
      display_name: "Шум",
      description: "Добавляет шум.",
      category: "digital",
      implementation_version: 1,
      uses_seed: true,
      default_params: { sigma: 18, monochrome: false },
      params_schema: {
        type: "object",
        properties: {
          sigma: {
            type: "number",
            title: "Сила шума",
            minimum: 0,
            maximum: 120,
          },
          monochrome: {
            type: "boolean",
            title: "Монохромный",
          },
        },
      },
    };
    const requestCapture: { body: Record<string, unknown> | null } = {
      body: null,
    };
    const originalCrypto = globalThis.crypto;
    vi.stubGlobal("crypto", {
      getRandomValues: originalCrypto.getRandomValues.bind(originalCrypto),
    });

    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith("/version")) {
          return jsonResponse(version);
        }
        if (url.endsWith("/effects")) {
          return jsonResponse({ items: [noiseEffect] });
        }
        if (url.endsWith("/recipes") && init?.method === "POST") {
          const body = JSON.parse(String(init.body)) as Record<string, unknown>;
          requestCapture.body = body;
          return jsonResponse(
            {
              schema_version: 1,
              recipe_id: "recipe-1",
              origin_asset_id: readyAsset.id,
              name: "Мой рецепт",
              revision: 1,
              operations: body.operations,
            },
            201,
          );
        }
        if (url.endsWith("/recipes")) {
          return jsonResponse({ items: [] });
        }
        if (url.endsWith("/renders")) {
          return jsonResponse(
            {
              render_id: "render-1",
              job_id: "render-1",
              status: "completed",
              mode: "preview",
              content_url: "/api/v1/renders/render-1/content",
              error: null,
            },
            202,
          );
        }
        return jsonResponse({
          items: [readyAsset],
          total: 1,
          limit: 50,
          offset: 0,
        });
      }),
    );

    render(<App />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Открыть редактор" }),
    );
    const groupToggle = await screen.findByRole("button", {
      name: "Цифровые следы",
    });
    expect(groupToggle).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(groupToggle);
    expect(groupToggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: /Шум/ })).not.toBeInTheDocument();
    await userEvent.click(groupToggle);
    await userEvent.click(await screen.findByRole("button", { name: /Шум/ }));
    expect(screen.getByText("Сила шума")).toBeInTheDocument();

    await userEvent.click(screen.getByTitle("Отменить"));
    expect(screen.queryByText("Сила шума")).not.toBeInTheDocument();
    await userEvent.click(screen.getByTitle("Повторить"));
    expect(screen.getByText("Сила шума")).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Сохранить рецепт" }),
    );
    await waitFor(() => expect(requestCapture.body).not.toBeNull());
    expect(requestCapture.body?.origin_asset_id).toBe(readyAsset.id);
    expect(requestCapture.body?.operations).toHaveLength(1);
  });

  it("loads a global recipe and exports it to the current image", async () => {
    const readyAsset = {
      ...pendingAsset,
      thumbnail_status: "ready",
      thumbnail_url: "/api/v1/assets/asset-1/thumbnail",
    };
    const globalRecipe = {
      schema_version: 1,
      recipe_id: "recipe-global",
      origin_asset_id: "deleted-asset",
      name: "Глобальный рецепт",
      revision: 1,
      operations: [
        {
          id: "op-global",
          type: "noise",
          enabled: true,
          params: { sigma: 12, monochrome: false },
          seed: 42,
        },
      ],
    };
    const noiseEffect = {
      id: "noise",
      display_name: "Шум",
      description: "Добавляет шум.",
      category: "digital",
      implementation_version: 1,
      uses_seed: true,
      default_params: { sigma: 18, monochrome: false },
      params_schema: {
        type: "object",
        properties: {
          sigma: {
            type: "number",
            title: "Сила шума",
            minimum: 0,
            maximum: 120,
          },
          monochrome: {
            type: "boolean",
            title: "Монохромный",
          },
        },
      },
    };
    let recipeListRequested = false;
    const exportCapture: { body: Record<string, unknown> | null } = {
      body: null,
    };
    const renderCapture: { body: Record<string, unknown> | null } = {
      body: null,
    };

    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith("/version")) {
          return jsonResponse(version);
        }
        if (url.endsWith("/effects")) {
          return jsonResponse({ items: [noiseEffect] });
        }
        if (url.endsWith("/recipes") && init?.method === undefined) {
          recipeListRequested = true;
          return jsonResponse({ items: [globalRecipe] });
        }
        if (url.endsWith("/recipes/recipe-global") && init?.method === "PUT") {
          return jsonResponse({
            ...globalRecipe,
            revision: 2,
          });
        }
        if (url.endsWith("/renders") && init?.method === "POST") {
          renderCapture.body = JSON.parse(String(init.body)) as Record<
            string,
            unknown
          >;
          return jsonResponse(
            {
              render_id: "render-global",
              job_id: "render-global",
              status: "completed",
              mode: "preview",
              content_url: "/api/v1/renders/render-global/content",
              error: null,
            },
            202,
          );
        }
        if (url.endsWith("/exports") && init?.method === "POST") {
          exportCapture.body = JSON.parse(String(init.body)) as Record<
            string,
            unknown
          >;
          return jsonResponse(
            {
              export_id: "export-global",
              job_id: "export-global",
              status: "completed",
              format: "jpeg",
              size_bytes: 128,
              download_url: "/api/v1/exports/export-global/content",
              error: null,
            },
            202,
          );
        }
        return jsonResponse({
          items: [readyAsset],
          total: 1,
          limit: 50,
          offset: 0,
        });
      }),
    );

    render(<App />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Открыть редактор" }),
    );

    const recipeName = (await screen.findByLabelText(
      "Название рецепта",
    )) as HTMLInputElement;
    await waitFor(() => expect(recipeListRequested).toBe(true));
    expect(recipeName.value).toBe("Глобальный рецепт");
    await waitFor(() => expect(renderCapture.body).not.toBeNull());
    expect(renderCapture.body?.asset_id).toBe(readyAsset.id);
    expect(renderCapture.body?.operations).toEqual(globalRecipe.operations);

    await userEvent.click(
      screen.getByRole("button", { name: "Экспортировать" }),
    );
    await waitFor(() => expect(exportCapture.body).not.toBeNull());
    expect(exportCapture.body).toMatchObject({
      asset_id: readyAsset.id,
      recipe_id: globalRecipe.recipe_id,
      format: "jpeg",
    });
  });

  it("selects, exports and bulk-deletes recipes", async () => {
    const recipes = [
      {
        schema_version: 1,
        recipe_id: "recipe-1",
        origin_asset_id: null,
        name: "Первый рецепт",
        revision: 2,
        created_at: "2026-12-14T15:48:07Z",
        updated_at: "2026-12-14T15:48:07Z",
        operations: [
          {
            id: "op-1",
            type: "noise",
            enabled: true,
            params: { sigma: 12, monochrome: false },
            seed: 42,
          },
        ],
      },
      {
        schema_version: 1,
        recipe_id: "recipe-2",
        origin_asset_id: null,
        name: "Второй рецепт",
        revision: 1,
        created_at: "2026-12-15T10:00:00Z",
        updated_at: "2026-12-15T10:00:00Z",
        operations: [],
      },
    ];
    const exportCapture: { body: Record<string, unknown> | null } = {
      body: null,
    };
    const deleteCapture: { body: Record<string, unknown> | null } = {
      body: null,
    };
    const createObjectUrl = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:photorisc-recipes");
    const revokeObjectUrl = vi.spyOn(URL, "revokeObjectURL");
    const anchorClick = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);

    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith("/version")) {
          return jsonResponse(version);
        }
        if (url.endsWith("/recipes/export") && init?.method === "POST") {
          exportCapture.body = JSON.parse(String(init.body)) as Record<
            string,
            unknown
          >;
          return jsonResponse({
            format: "photorisc.recipes",
            format_version: 1,
            exported_at: "2026-12-15T00:00:00Z",
            recipes: recipes.map(({ schema_version, name, operations }) => ({
              schema_version,
              name,
              operations,
            })),
          });
        }
        if (url.endsWith("/recipes/bulk-delete") && init?.method === "POST") {
          deleteCapture.body = JSON.parse(String(init.body)) as Record<
            string,
            unknown
          >;
          return jsonResponse({ deleted: 2, missing_ids: [] });
        }
        if (url.endsWith("/recipes")) {
          return jsonResponse({ items: recipes });
        }
        return jsonResponse({
          items: [],
          total: 0,
          limit: 50,
          offset: 0,
        });
      }),
    );

    const { container } = render(<App />);
    expect(await screen.findByText("Первый рецепт")).toBeInTheDocument();
    expect(container.textContent).toMatch(/Создан:\s+\d{2}\.\d{2}\.\d{4}/);
    expect(screen.getByText("Рецептов: 2")).toBeInTheDocument();

    const selectAll = screen.getByLabelText("Выбрать все");
    await userEvent.click(
      screen.getByLabelText("Выбрать рецепт Первый рецепт"),
    );
    expect(selectAll).toBePartiallyChecked();
    await userEvent.click(selectAll);
    expect(selectAll).toBeChecked();

    await userEvent.click(
      screen.getByRole("button", { name: "Экспортировать (2)" }),
    );
    await waitFor(() => expect(exportCapture.body).not.toBeNull());
    expect(exportCapture.body).toEqual({
      recipe_ids: ["recipe-1", "recipe-2"],
    });
    expect(createObjectUrl).toHaveBeenCalledOnce();
    expect(anchorClick).toHaveBeenCalledOnce();
    expect(revokeObjectUrl).toHaveBeenCalledOnce();
    expect(
      await screen.findByText("Экспортировано рецептов: 2."),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Удалить (2)" }),
    );
    await waitFor(() => expect(deleteCapture.body).not.toBeNull());
    expect(deleteCapture.body).toEqual({
      recipe_ids: ["recipe-1", "recipe-2"],
    });
    expect(confirm).toHaveBeenCalledWith(
      "Удалить выбранные рецепты (2)? Это действие нельзя отменить.",
    );
    await waitFor(() => {
      expect(screen.queryByText("Первый рецепт")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Рецептов: 0")).toBeInTheDocument();
    expect(screen.getByText("Удалено рецептов: 2.")).toBeInTheDocument();
  });

  it("imports recipes from a JSON file", async () => {
    const importedRecipe = {
      schema_version: 1,
      recipe_id: "recipe-imported",
      origin_asset_id: null,
      source_asset_id: null,
      name: "Импортированный",
      revision: 1,
      created_at: "2026-12-15T11:00:00Z",
      updated_at: "2026-12-15T11:00:00Z",
      operations: [],
    };
    const bundle = {
      format: "photorisc.recipes",
      format_version: 1,
      exported_at: "2026-12-15T10:30:00Z",
      recipes: [
        {
          schema_version: 1,
          name: "Импортированный",
          operations: [],
        },
      ],
    };
    const importCapture: { body: Record<string, unknown> | null } = {
      body: null,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith("/version")) {
          return jsonResponse(version);
        }
        if (url.endsWith("/recipes/import") && init?.method === "POST") {
          importCapture.body = JSON.parse(String(init.body)) as Record<
            string,
            unknown
          >;
          return jsonResponse(
            { imported: 1, items: [importedRecipe] },
            201,
          );
        }
        if (url.endsWith("/recipes")) {
          return jsonResponse({ items: [] });
        }
        return jsonResponse({
          items: [],
          total: 0,
          limit: 50,
          offset: 0,
        });
      }),
    );

    const { container } = render(<App />);
    await screen.findByText("Рецептов: 0");
    const input = container.querySelector(
      'input[type="file"][accept=".json,application/json"]',
    ) as HTMLInputElement;
    const file = new File([JSON.stringify(bundle)], "recipes.json", {
      type: "application/json",
    });
    await userEvent.upload(input, file);

    await waitFor(() => expect(importCapture.body).not.toBeNull());
    expect(importCapture.body).toEqual(bundle);
    expect(
      await screen.findByText("Импортированный"),
    ).toBeInTheDocument();
    expect(screen.getByText("Импортировано рецептов: 1.")).toBeInTheDocument();
    expect(screen.getByText("Рецептов: 1")).toBeInTheDocument();
  });

  it("shows a clear error for invalid recipe JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/version")) {
          return jsonResponse(version);
        }
        if (url.endsWith("/recipes")) {
          return jsonResponse({ items: [] });
        }
        return jsonResponse({
          items: [],
          total: 0,
          limit: 50,
          offset: 0,
        });
      }),
    );

    const { container } = render(<App />);
    await screen.findByText("Рецептов: 0");
    const input = container.querySelector(
      'input[type="file"][accept=".json,application/json"]',
    ) as HTMLInputElement;
    const file = new File(["{broken"], "broken.json", {
      type: "application/json",
    });
    await userEvent.upload(input, file);

    expect(
      await screen.findByText("Файл не является корректным JSON."),
    ).toBeInTheDocument();
  });
});
