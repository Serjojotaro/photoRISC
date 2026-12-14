import { useCallback, useEffect, useRef, useState } from "react";

import {
  APIError,
  bulkDeleteRecipes,
  deleteAsset,
  exportRecipes,
  getAssets,
  getRecipes,
  getVersion,
  importRecipes,
  uploadAsset,
} from "./api";
import Editor from "./Editor";
import type { Asset, BuildVersion, RecipeDocument } from "./types";
import styles from "./App.module.css";

const MAX_RECIPE_IMPORT_BYTES = 5 * 1024 * 1024;
const RECIPE_DATE_FORMATTER = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} КБ`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

function formatRecipeDate(value: string | undefined): string {
  if (!value) {
    return "дата неизвестна";
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "дата неизвестна"
    : RECIPE_DATE_FORMATTER.format(date);
}

function errorMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

function downloadJsonFile(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function RecipeRow({
  recipe,
  selected,
  disabled,
  onToggle,
}: {
  recipe: RecipeDocument;
  selected: boolean;
  disabled: boolean;
  onToggle: (recipeId: string, selected: boolean) => void;
}) {
  return (
    <label className={`${styles.recipeRow} ${selected ? styles.recipeRowSelected : ""}`}>
      <input
        type="checkbox"
        checked={selected}
        disabled={disabled}
        aria-label={`Выбрать рецепт ${recipe.name}`}
        onChange={(event) => onToggle(recipe.recipe_id, event.target.checked)}
      />
      <span className={styles.recipeInfo}>
        <strong title={recipe.name}>{recipe.name}</strong>
        <small>
          Создан: {formatRecipeDate(recipe.created_at)} · операций:{" "}
          {recipe.operations.length}
        </small>
      </span>
      <span className={styles.recipeRevision}>r{recipe.revision}</span>
    </label>
  );
}

function AssetCard({
  asset,
  deleting,
  onDelete,
  onEdit,
}: {
  asset: Asset;
  deleting: boolean;
  onDelete: (asset: Asset) => void;
  onEdit: (asset: Asset) => void;
}) {
  return (
    <article className={styles.card}>
      <a
        className={styles.preview}
        href={asset.original_url}
        target="_blank"
        rel="noreferrer"
        aria-label={`Открыть оригинал ${asset.display_name}`}
      >
        {asset.thumbnail_status === "ready" && asset.thumbnail_url ? (
          <img src={asset.thumbnail_url} alt={asset.display_name} />
        ) : (
          <div
            className={
              asset.thumbnail_status === "failed"
                ? styles.previewFailed
                : styles.previewPending
            }
          >
            <span>
              {asset.thumbnail_status === "failed"
                ? "Превью недоступно"
                : "Готовим превью"}
            </span>
            {asset.thumbnail_status === "pending" && (
              <span className={styles.spinner} aria-hidden="true" />
            )}
          </div>
        )}
      </a>
      <div className={styles.cardBody}>
        <div className={styles.cardHeading}>
          <div>
            <h2 title={asset.display_name}>{asset.display_name}</h2>
            <p>
              {asset.width} × {asset.height} · {formatBytes(asset.size_bytes)}
            </p>
          </div>
          <button
            className={styles.iconButton}
            type="button"
            disabled={deleting}
            onClick={() => onDelete(asset)}
            aria-label={`Удалить ${asset.display_name}`}
            title="Удалить изображение"
          >
            ×
          </button>
        </div>
        <button
          className={styles.editButton}
          type="button"
          onClick={() => onEdit(asset)}
        >
          Открыть редактор
        </button>
      </div>
    </article>
  );
}

export default function App() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [recipes, setRecipes] = useState<RecipeDocument[]>([]);
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [total, setTotal] = useState(0);
  const [version, setVersion] = useState<BuildVersion | null>(null);
  const [versionError, setVersionError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [recipesLoading, setRecipesLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedRecipeIds, setSelectedRecipeIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [deletingRecipes, setDeletingRecipes] = useState(false);
  const [exportingRecipes, setExportingRecipes] = useState(false);
  const [importingRecipes, setImportingRecipes] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const recipeImportInput = useRef<HTMLInputElement>(null);
  const selectAllRecipes = useRef<HTMLInputElement>(null);

  const selectedRecipeCount = selectedRecipeIds.size;
  const allRecipesSelected =
    recipes.length > 0 && selectedRecipeCount === recipes.length;
  const someRecipesSelected =
    selectedRecipeCount > 0 && !allRecipesSelected;

  const loadAssets = useCallback(async (offset = 0, append = false) => {
    try {
      const result = await getAssets(offset);
      setTotal(result.total);
      setAssets((current) => {
        if (append) {
          const known = new Set(current.map((asset) => asset.id));
          return [
            ...current,
            ...result.items.filter((asset) => !known.has(asset.id)),
          ];
        }
        const firstPageIds = new Set(result.items.map((asset) => asset.id));
        return [
          ...result.items,
          ...current.slice(50).filter((asset) => !firstPageIds.has(asset.id)),
        ];
      });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Не удалось загрузить библиотеку.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadRecipes = useCallback(async () => {
    setRecipesLoading(true);
    try {
      const items = await getRecipes();
      setRecipes(items);
      setSelectedRecipeIds((current) => {
        const existingIds = new Set(items.map((recipe) => recipe.recipe_id));
        const next = new Set(
          [...current].filter((recipeId) => existingIds.has(recipeId)),
        );
        return next.size === current.size ? current : next;
      });
    } catch (cause) {
      setError(errorMessage(cause, "Не удалось загрузить рецепты."));
    } finally {
      setRecipesLoading(false);
    }
  }, []);

  useEffect(() => {
    getVersion()
      .then(setVersion)
      .catch(() => setVersionError(true));
    void Promise.all([loadAssets(), loadRecipes()]);
  }, [loadAssets, loadRecipes]);

  useEffect(() => {
    if (selectAllRecipes.current) {
      selectAllRecipes.current.indeterminate = someRecipesSelected;
    }
  }, [someRecipesSelected]);

  useEffect(() => {
    if (!assets.some((asset) => asset.thumbnail_status === "pending")) {
      return;
    }
    const timer = window.setInterval(() => {
      void loadAssets();
    }, 1000);
    return () => window.clearInterval(timer);
  }, [assets, loadAssets]);

  async function handleFiles(files: FileList | null) {
    const file = files?.[0];
    if (!file) {
      return;
    }
    setError(null);
    setNotice(null);
    setUploading(true);
    try {
      const asset = await uploadAsset(file);
      setAssets((current) => [asset, ...current]);
      setTotal((current) => current + 1);
    } catch (cause) {
      setError(
        cause instanceof APIError ? cause.message : "Не удалось загрузить файл.",
      );
    } finally {
      setUploading(false);
      if (fileInput.current) {
        fileInput.current.value = "";
      }
    }
  }

  async function handleDelete(asset: Asset) {
    if (!window.confirm(`Удалить «${asset.display_name}» из библиотеки?`)) {
      return;
    }
    setError(null);
    setNotice(null);
    setDeletingId(asset.id);
    try {
      await deleteAsset(asset.id);
      setAssets((current) => current.filter((item) => item.id !== asset.id));
      setTotal((current) => Math.max(0, current - 1));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Не удалось удалить изображение.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  async function loadMore() {
    setLoadingMore(true);
    setError(null);
    try {
      await loadAssets(assets.length, true);
    } finally {
      setLoadingMore(false);
    }
  }

  function toggleRecipe(recipeId: string, selected: boolean) {
    setSelectedRecipeIds((current) => {
      const next = new Set(current);
      if (selected) {
        next.add(recipeId);
      } else {
        next.delete(recipeId);
      }
      return next;
    });
  }

  function toggleAllRecipes() {
    setSelectedRecipeIds((current) => {
      const allSelected =
        recipes.length > 0 &&
        recipes.every((recipe) => current.has(recipe.recipe_id));
      return allSelected
        ? new Set()
        : new Set(recipes.map((recipe) => recipe.recipe_id));
    });
  }

  async function handleExportRecipes() {
    const recipeIds = [...selectedRecipeIds];
    if (recipeIds.length === 0) {
      return;
    }
    setError(null);
    setNotice(null);
    setExportingRecipes(true);
    try {
      const bundle = await exportRecipes(recipeIds);
      const stamp = new Date()
        .toISOString()
        .slice(0, 19)
        .replaceAll("-", "")
        .replaceAll(":", "");
      downloadJsonFile(`photorisc-recipes-${stamp}Z.json`, bundle);
      setNotice(`Экспортировано рецептов: ${bundle.recipes.length}.`);
    } catch (cause) {
      setError(errorMessage(cause, "Не удалось экспортировать рецепты."));
    } finally {
      setExportingRecipes(false);
    }
  }

  async function handleDeleteRecipes() {
    const recipeIds = [...selectedRecipeIds];
    if (recipeIds.length === 0) {
      return;
    }
    if (
      !window.confirm(
        `Удалить выбранные рецепты (${recipeIds.length})? Это действие нельзя отменить.`,
      )
    ) {
      return;
    }
    setError(null);
    setNotice(null);
    setDeletingRecipes(true);
    try {
      const result = await bulkDeleteRecipes(recipeIds);
      const removedIds = new Set(recipeIds);
      setRecipes((current) =>
        current.filter((recipe) => !removedIds.has(recipe.recipe_id)),
      );
      setSelectedRecipeIds(new Set());
      const missingText =
        result.missing_ids.length > 0
          ? ` Уже отсутствовали: ${result.missing_ids.length}.`
          : "";
      setNotice(`Удалено рецептов: ${result.deleted}.${missingText}`);
    } catch (cause) {
      setError(errorMessage(cause, "Не удалось удалить рецепты."));
    } finally {
      setDeletingRecipes(false);
    }
  }

  async function handleImportRecipes(files: FileList | null) {
    const file = files?.[0];
    if (!file) {
      return;
    }
    setError(null);
    setNotice(null);
    setImportingRecipes(true);
    try {
      if (file.size > MAX_RECIPE_IMPORT_BYTES) {
        throw new Error("Файл импорта не должен превышать 5 МБ.");
      }
      let payload: unknown;
      try {
        payload = JSON.parse(await file.text());
      } catch {
        throw new Error("Файл не является корректным JSON.");
      }
      const result = await importRecipes(payload);
      setRecipes((current) => [...result.items, ...current]);
      setNotice(`Импортировано рецептов: ${result.imported}.`);
    } catch (cause) {
      setError(errorMessage(cause, "Не удалось импортировать рецепты."));
    } finally {
      setImportingRecipes(false);
      if (recipeImportInput.current) {
        recipeImportInput.current.value = "";
      }
    }
  }

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <span className={styles.brandMark}>PR</span>
          <div>
            <p className={styles.eyebrow}>Локальная glitch-лаборатория</p>
            <h1>PhotoRISC</h1>
          </div>
        </div>
      </header>

      {selectedAsset ? (
        <Editor
          asset={selectedAsset}
          onBack={() => {
            setSelectedAsset(null);
            void loadRecipes();
          }}
        />
      ) : (
      <main className={styles.main}>
        <section className={styles.intro}>
          <div>
            <h2 className={styles.kicker}>Библиотека</h2>
            <p className={styles.lead}>
              Загрузите JPEG, чтобы подготовить его к экспериментальной
              обработке. Оригинал сохраняется отдельно и никогда не
              перезаписывается.
            </p>
          </div>
        </section>

        {error && (
          <div className={styles.error} role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)}>
              Закрыть
            </button>
          </div>
        )}

        {notice && (
          <div className={styles.notice} role="status">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)}>
              Закрыть
            </button>
          </div>
        )}

        <section
          className={`${styles.dropZone} ${dragging ? styles.dropZoneActive : ""}`}
          onDragEnter={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={(event) => {
            if (event.currentTarget === event.target) {
              setDragging(false);
            }
          }}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            void handleFiles(event.dataTransfer.files);
          }}
        >
          <input
            ref={fileInput}
            type="file"
            accept=".jpg,.jpeg,image/jpeg"
            hidden
            onChange={(event) => void handleFiles(event.target.files)}
          />
          <div className={styles.dropIcon} aria-hidden="true">
            +
          </div>
          <div>
            <h3>{uploading ? "Загружаем JPEG…" : "Перетащите JPEG сюда"}</h3>
            <p>До 50 МБ и 50 мегапикселей</p>
          </div>
          <button
            className={styles.primaryButton}
            type="button"
            disabled={uploading}
            onClick={() => fileInput.current?.click()}
          >
            Выбрать файл
          </button>
        </section>

        <section aria-labelledby="library-heading">
          <div className={styles.sectionHeading}>
            <div className={styles.sectionTitle}>
              <h2 id="library-heading">Загруженные изображения</h2>
              <span className={styles.sectionCount}>Файлов: {total}</span>
            </div>
            <span>Оригиналы защищены от перезаписи</span>
          </div>

          {loading ? (
            <div className={styles.empty}>Загружаем библиотеку…</div>
          ) : assets.length === 0 ? (
            <div className={styles.empty}>
              <span className={styles.emptyMark}>01</span>
              <h3>Библиотека пока пуста</h3>
              <p>Первый JPEG появится здесь сразу после загрузки.</p>
            </div>
          ) : (
            <>
              <div className={styles.grid}>
                {assets.map((asset) => (
                  <AssetCard
                    key={asset.id}
                    asset={asset}
                    deleting={deletingId === asset.id}
                    onDelete={(item) => void handleDelete(item)}
                    onEdit={setSelectedAsset}
                  />
                ))}
              </div>
              {assets.length < total && (
                <button
                  className={styles.loadMore}
                  type="button"
                  disabled={loadingMore}
                  onClick={() => void loadMore()}
                >
                  {loadingMore ? "Загружаем…" : "Показать ещё"}
                </button>
              )}
            </>
          )}
        </section>

        <section
          className={styles.recipesSection}
          aria-labelledby="recipes-heading"
        >
          <div className={styles.sectionHeading}>
            <div className={styles.sectionTitle}>
              <h2 id="recipes-heading">Рецепты</h2>
              <span className={styles.sectionCount}>
                Рецептов: {recipes.length}
              </span>
            </div>
            <span>Перенос между установками через JSON</span>
          </div>

          <div className={styles.recipeToolbar}>
            <div className={styles.recipeActions}>
              <input
                ref={recipeImportInput}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(event) =>
                  void handleImportRecipes(event.target.files)
                }
              />
              <button
                className={styles.secondaryButton}
                type="button"
                disabled={importingRecipes}
                onClick={() => recipeImportInput.current?.click()}
              >
                {importingRecipes ? "Импортируем…" : "Импортировать"}
              </button>
              <button
                className={styles.secondaryButton}
                type="button"
                disabled={selectedRecipeCount === 0 || exportingRecipes}
                onClick={() => void handleExportRecipes()}
              >
                {exportingRecipes
                  ? "Экспортируем…"
                  : selectedRecipeCount > 0
                    ? `Экспортировать (${selectedRecipeCount})`
                    : "Экспортировать"}
              </button>
              <button
                className={`${styles.secondaryButton} ${styles.dangerButton}`}
                type="button"
                disabled={selectedRecipeCount === 0 || deletingRecipes}
                onClick={() => void handleDeleteRecipes()}
              >
                {deletingRecipes
                  ? "Удаляем…"
                  : selectedRecipeCount > 0
                    ? `Удалить (${selectedRecipeCount})`
                    : "Удалить"}
              </button>
            </div>
            {recipes.length > 0 && (
              <label className={styles.selectAllRecipes}>
                <input
                  ref={selectAllRecipes}
                  type="checkbox"
                  checked={allRecipesSelected}
                  onChange={toggleAllRecipes}
                />
                <span>Выбрать все</span>
              </label>
            )}
          </div>

          {recipesLoading ? (
            <div className={`${styles.empty} ${styles.recipesEmpty}`}>
              Загружаем рецепты…
            </div>
          ) : recipes.length === 0 ? (
            <div className={`${styles.empty} ${styles.recipesEmpty}`}>
              <span className={styles.emptyMark}>02</span>
              <h3>Рецептов пока нет</h3>
              <p>
                Сохраните рецепт в редакторе или импортируйте JSON-файл.
              </p>
            </div>
          ) : (
            <div className={styles.recipeList}>
              {recipes.map((recipe) => (
                <RecipeRow
                  key={recipe.recipe_id}
                  recipe={recipe}
                  selected={selectedRecipeIds.has(recipe.recipe_id)}
                  disabled={deletingRecipes}
                  onToggle={toggleRecipe}
                />
              ))}
            </div>
          )}
        </section>
      </main>
      )}

      <footer className={styles.footer}>
        <span>PhotoRISC</span>
        <a
          className={styles.githubLink}
          href="https://github.com/Serjojotaro/photoRISC"
          target="_blank"
          rel="noreferrer"
          aria-label="GitHub: PhotoRISC"
        >
          <svg
            className={styles.githubIcon}
            viewBox="0 0 16 16"
            aria-hidden="true"
            focusable="false"
          >
            <path
              fill="currentColor"
              d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
            />
          </svg>
        </a>
        <span className={styles.version} aria-label="Версия приложения">
          {version?.display ||
            (versionError
              ? "Версия недоступна"
              : "Определяем версию сборки…")}
        </span>
      </footer>
    </div>
  );
}
