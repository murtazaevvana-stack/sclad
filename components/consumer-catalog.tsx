"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  ImagePlus,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";

export type ConsumerWarehouseCode = "K315" | "K316" | "SELLENO";

type CatalogMaterial = {
  id: string;
  stockCode: string;
  descriptionRu: string;
  descriptionEn: string | null;
  category: string;
  unit: "KG" | "ROL" | "EA" | "M";
  hasImage: boolean;
  minQuantity: number | null;
  maxQuantity: number | null;
  isCritical: boolean;
  note: string | null;
  updatedAt: string;
};

const catalogMemoryCache = new Map<ConsumerWarehouseCode, CatalogMaterial[]>();
const catalogRequests = new Map<
  ConsumerWarehouseCode,
  Promise<CatalogMaterial[]>
>();

export function invalidateConsumerCatalogMemoryCache() {
  catalogMemoryCache.clear();
}

async function readError(response: Response) {
  const payload = (await response.json().catch(() => null)) as {
    error?: string;
  } | null;
  return payload?.error ?? "Произошла ошибка";
}

function MaterialImage({
  material,
  onOpen,
}: {
  material: CatalogMaterial;
  onOpen?: () => void;
}) {
  return (
    <button
      type="button"
      className={`consumer-image-frame ${material.hasImage ? "has-image" : ""}`}
      onClick={(event) => {
        event.stopPropagation();
        if (material.hasImage) onOpen?.();
      }}
      aria-label={
        material.hasImage ? "Открыть фото материала" : "Фото отсутствует"
      }
    >
      <span className="consumer-image-placeholder">
        <Package />
      </span>
      {material.hasImage && (
        <img
          src={`/api/catalog-images/${material.id}?v=${encodeURIComponent(material.updatedAt)}`}
          alt={material.descriptionRu}
          loading="lazy"
          onError={(event) => {
            event.currentTarget.style.display = "none";
          }}
        />
      )}
    </button>
  );
}

export function ConsumerCatalog({
  warehouseCode,
  displayName,
}: {
  warehouseCode: ConsumerWarehouseCode;
  displayName: string;
}) {
  const [materials, setMaterials] = useState<CatalogMaterial[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formMode, setFormMode] = useState<"create" | "edit" | null>(null);
  const [copied, setCopied] = useState(false);
  const [preview, setPreview] = useState<CatalogMaterial | null>(null);
  const [copyTarget, setCopyTarget] = useState<ConsumerWarehouseCode | "">("");
  const [copying, setCopying] = useState(false);
  const [copySuccess, setCopySuccess] = useState<string | null>(null);

  useEffect(() => {
    const cached = catalogMemoryCache.get(warehouseCode);
    if (cached) {
      setMaterials(cached);
      setLoading(false);
      setError(null);
      setSelectedId(null);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    setSelectedId(null);
    let request = catalogRequests.get(warehouseCode);
    if (!request) {
      request = fetch(`/api/consumer-materials?warehouse=${warehouseCode}`)
        .then(async (response) => {
          if (!response.ok) throw new Error(await readError(response));
          return response.json() as Promise<CatalogMaterial[]>;
        })
        .then((data) => {
          catalogMemoryCache.set(warehouseCode, data);
          catalogRequests.delete(warehouseCode);
          return data;
        })
        .catch((reason: unknown) => {
          catalogRequests.delete(warehouseCode);
          throw reason;
        });
      catalogRequests.set(warehouseCode, request);
    }
    request
      .then((data) => {
        if (active) setMaterials(data);
      })
      .catch((reason: unknown) => {
        if (active)
          setError(
            reason instanceof Error
              ? reason.message
              : "Не удалось загрузить каталог",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [warehouseCode]);

  const selected = materials.find((item) => item.id === selectedId) ?? null;
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return materials;
    return materials.filter((item) =>
      [
        item.stockCode,
        item.descriptionRu,
        item.descriptionEn,
        item.category,
      ].some((value) => value?.toLowerCase().includes(needle)),
    );
  }, [materials, query]);

  async function saveMaterial(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (formMode === "edit" && !selected) return;
    setSaving(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    form.set("warehouseCode", warehouseCode);
    const editing = formMode === "edit";
    const response = await fetch(
      editing
        ? `/api/consumer-materials/${warehouseCode}/${selected!.id}`
        : "/api/consumer-materials",
      { method: editing ? "PATCH" : "POST", body: form },
    );
    if (!response.ok) {
      setError(await readError(response));
      setSaving(false);
      return;
    }
    const saved = (await response.json()) as CatalogMaterial;
    setMaterials((current) => {
      const next = editing
        ? current.map((item) => (item.id === saved.id ? saved : item))
        : [saved, ...current];
      catalogMemoryCache.set(warehouseCode, next);
      return next;
    });
    for (const code of ["K315", "K316", "SELLENO"] as const) {
      if (code !== warehouseCode) catalogMemoryCache.delete(code);
    }
    setSelectedId(saved.id);
    setFormMode(null);
    setSaving(false);
  }

  async function removeMaterial() {
    if (
      !selected ||
      !window.confirm(
        `Удалить ${selected.stockCode} из каталога ${displayName}?`,
      )
    )
      return;
    const response = await fetch(
      `/api/consumer-materials/${warehouseCode}/${selected.id}`,
      { method: "DELETE" },
    );
    if (!response.ok) {
      setError(await readError(response));
      return;
    }
    setMaterials((current) => {
      const next = current.filter((item) => item.id !== selected.id);
      catalogMemoryCache.set(warehouseCode, next);
      return next;
    });
    setSelectedId(null);
  }

  async function copyStockCode() {
    if (!selected) return;
    try {
      await navigator.clipboard.writeText(selected.stockCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Не удалось скопировать Stock Code");
    }
  }

  async function copyToCatalog() {
    if (!selected || !copyTarget) return;
    setCopying(true);
    setError(null);
    setCopySuccess(null);
    const form = new FormData();
    form.set("warehouseCode", copyTarget);
    form.set("stockCode", selected.stockCode);
    form.set("descriptionRu", selected.descriptionRu);
    form.set("descriptionEn", selected.descriptionEn ?? "");
    form.set("category", selected.category);
    form.set("unit", selected.unit);
    form.set("minQuantity", String(selected.minQuantity ?? ""));
    form.set("maxQuantity", String(selected.maxQuantity ?? ""));
    form.set("note", selected.note ?? "");
    const response = await fetch("/api/consumer-materials", {
      method: "POST",
      body: form,
    });
    if (!response.ok) {
      setError(await readError(response));
      setCopying(false);
      return;
    }
    catalogMemoryCache.delete(copyTarget);
    setCopySuccess(
      `${selected.stockCode} добавлен в ${copyTarget === "SELLENO" ? "Selleno" : copyTarget}`,
    );
    setCopyTarget("");
    setCopying(false);
  }

  return (
    <>
      <section
        className="consumer-workspace"
        data-warehouse={warehouseCode}
      >
      <div className="page-intro consumer-intro">
        <div>
          <span className="eyebrow">ПОСТОЯННЫЙ КАТАЛОГ · {displayName}</span>
          <h2>Материалы склада</h2>
          <p>Постоянно используемые позиции без остатков и сроков годности.</p>
        </div>
        <button
          className="secondary add-button"
          onClick={() => {
            setError(null);
            setFormMode("create");
          }}
        >
          <span className="add-button-icon">
            <Plus />
          </span>
          Добавить материал
        </button>
      </div>

      <label className="search search-large consumer-search">
        <Search />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Поиск по Stock Code, описанию или категории"
        />
      </label>

      {error && !formMode && (
        <p className="catalog-error" role="alert">
          {error}
        </p>
      )}

      <div className="consumer-list-heading">
        <div>
          <span className="eyebrow">КАТАЛОГ</span>
          <b>{materials.length} позиций</b>
        </div>
        <span>Min / Max — ориентир для заказа</span>
      </div>

      {loading ? (
        <div className="catalog-empty">Загружаем материалы…</div>
      ) : filtered.length === 0 ? (
        <div className="catalog-empty">
          <span>
            <Package />
          </span>
          <h3>
            {materials.length ? "Ничего не найдено" : "Каталог пока пуст"}
          </h3>
          <p>
            {materials.length
              ? "Попробуйте изменить запрос."
              : "Добавьте первую постоянно используемую позицию."}
          </p>
          {!materials.length && (
            <button className="primary" onClick={() => setFormMode("create")}>
              <Plus />
              Добавить материал
            </button>
          )}
        </div>
      ) : (
        <div className="consumer-table-wrap">
          <table className="consumer-table">
            <thead>
              <tr>
                <th>Фото</th>
                <th>Stock Code</th>
                <th>Описание материала</th>
                <th>Категория</th>
                <th>Min</th>
                <th>Max</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((material) => (
                <tr
                  key={material.id}
                  onClick={() => {
                    setError(null);
                    setSelectedId(material.id);
                  }}
                >
                  <td>
                    <MaterialImage
                      material={material}
                      onOpen={() => setPreview(material)}
                    />
                  </td>
                  <td>
                    <code className="consumer-table-code">
                      {material.stockCode}
                    </code>
                    {material.isCritical && <span className="critical-inline-badge">КРИТИЧЕСКИЙ</span>}
                  </td>
                  <td className="consumer-table-description">
                    <b>{material.descriptionRu}</b>
                    <small>
                      {material.descriptionEn ||
                        "Описание на английском не указано"}
                    </small>
                  </td>
                  <td>
                    <span className="consumer-category-chip">
                      {material.category}
                    </span>
                  </td>
                  <td>
                    <b className="consumer-limit-value">
                      {material.minQuantity ?? "—"} <span>{material.unit}</span>
                    </b>
                  </td>
                  <td>
                    <b className="consumer-limit-value">
                      {material.maxQuantity ?? "—"} <span>{material.unit}</span>
                    </b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      </section>

      {selected && (
        <div className="drawer-backdrop" onClick={() => setSelectedId(null)}>
          <aside
            className="details consumer-details"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="icon-btn close"
              onClick={() => setSelectedId(null)}
            >
              <X />
            </button>
            <div className="consumer-detail-image">
              <MaterialImage
                material={selected}
                onOpen={() => setPreview(selected)}
              />
            </div>
            <div className="consumer-detail-title">
              <div>
                <span className="eyebrow">{displayName} · МАТЕРИАЛ</span>
                <h2>{selected.descriptionRu}</h2>
              </div>
              <button
                className="vehicle-edit"
                onClick={() => {
                  setError(null);
                  setFormMode("edit");
                }}
              >
                <Pencil />
                Изменить
              </button>
            </div>
            <button
              className={`consumer-copy-code ${copied ? "copied" : ""}`}
              onClick={copyStockCode}
            >
              <span>STOCK CODE</span>
              <code>{selected.stockCode}</code>
              {copied ? <Check /> : <Copy />}
            </button>
            {selected.descriptionEn && (
              <p className="consumer-english">{selected.descriptionEn}</p>
            )}
            <div className="consumer-specs">
              <div>
                <span>Категория</span>
                <b>{selected.category}</b>
              </div>
              <div>
                <span>Важность</span>
                <b>{selected.isCritical ? <span className="critical-inline-badge">КРИТИЧЕСКИЙ</span> : "Обычный материал"}</b>
              </div>
              <div>
                <span>Единица</span>
                <b>{selected.unit}</b>
              </div>
              <div>
                <span>Минимум</span>
                <b>
                  {selected.minQuantity ?? "Не указан"}
                  {selected.minQuantity !== null ? ` ${selected.unit}` : ""}
                </b>
              </div>
              <div>
                <span>Максимум</span>
                <b>
                  {selected.maxQuantity ?? "Не указан"}
                  {selected.maxQuantity !== null ? ` ${selected.unit}` : ""}
                </b>
              </div>
            </div>
            {selected.note && (
              <div className="consumer-note">
                <span>Заметка</span>
                <p>{selected.note}</p>
              </div>
            )}
            <div className="consumer-copy-catalog">
              <div>
                <span>ДОБАВИТЬ В ДРУГОЙ КАТАЛОГ</span>
                <small>
                  Все данные и фото Stock Code будут использованы повторно
                </small>
              </div>
              <div>
                <select
                  value={copyTarget}
                  onChange={(event) =>
                    setCopyTarget(
                      event.target.value as ConsumerWarehouseCode | "",
                    )
                  }
                >
                  <option value="">Выберите склад</option>
                  {(["K315", "K316", "SELLENO"] as const)
                    .filter((code) => code !== warehouseCode)
                    .map((code) => (
                      <option key={code} value={code}>
                        {code === "SELLENO" ? "Selleno" : code}
                      </option>
                    ))}
                </select>
                <button
                  className="secondary"
                  onClick={copyToCatalog}
                  disabled={!copyTarget || copying}
                >
                  {copying ? "Добавляем…" : "Добавить"}
                </button>
              </div>
              {copySuccess && <p>{copySuccess}</p>}
              {error && (
                <p className="catalog-error" role="alert">
                  {error}
                </p>
              )}
            </div>
            <button className="delete-link" onClick={removeMaterial}>
              <Trash2 />
              Удалить из каталога {displayName}
            </button>
          </aside>
        </div>
      )}

      {preview && (
        <div className="part-preview-backdrop" onClick={() => setPreview(null)}>
          <div
            className="part-preview"
            onClick={(event) => event.stopPropagation()}
          >
            <button className="icon-btn close" onClick={() => setPreview(null)}>
              <X />
            </button>
            <img
              src={`/api/catalog-images/${preview.id}?v=${encodeURIComponent(preview.updatedAt)}`}
              alt={preview.descriptionRu}
            />
            <div>
              <code>{preview.stockCode}</code>
              <b>{preview.descriptionRu}</b>
            </div>
          </div>
        </div>
      )}

      {formMode && (
        <div className="modal-backdrop">
          <form
            className="modal material-form consumer-form"
            onSubmit={saveMaterial}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <span className="eyebrow">
                  {formMode === "edit"
                    ? "РЕДАКТИРОВАНИЕ"
                    : `НОВЫЙ МАТЕРИАЛ · ${displayName}`}
                </span>
                <h2>
                  {formMode === "edit"
                    ? "Изменить материал"
                    : "Добавить материал"}
                </h2>
                <p>Фото необязательно. Поддерживается WebP до 5 МБ.</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setFormMode(null)}
              >
                <X />
              </button>
            </div>
            <div className="form-row">
              <label>
                Stock Code
                <input
                  name="stockCode"
                  required
                  autoFocus
                  placeholder="CHE1060"
                  defaultValue={formMode === "edit" ? selected?.stockCode : ""}
                />
              </label>
              <label>
                Категория
                <input
                  name="category"
                  placeholder="Химия"
                  defaultValue={formMode === "edit" ? selected?.category : ""}
                />
              </label>
            </div>
            <label>
              Описание на русском
              <input
                name="descriptionRu"
                required
                placeholder="Альгицид"
                defaultValue={
                  formMode === "edit" ? selected?.descriptionRu : ""
                }
              />
            </label>
            <label>
              Description in English
              <input
                name="descriptionEn"
                placeholder="Algicide"
                defaultValue={
                  formMode === "edit" ? (selected?.descriptionEn ?? "") : ""
                }
              />
            </label>
            <div className="form-row three">
              <label>
                Единица
                <select
                  name="unit"
                  required
                  defaultValue={formMode === "edit" ? selected?.unit : "EA"}
                >
                  <option value="EA">EA</option>
                  <option value="KG">KG</option>
                  <option value="ROL">ROL</option>
                  <option value="M">M</option>
                </select>
              </label>
              <label>
                Min
                <input
                  name="minQuantity"
                  type="number"
                  min="0"
                  step="0.001"
                  placeholder="10"
                  defaultValue={
                    formMode === "edit" ? (selected?.minQuantity ?? "") : ""
                  }
                />
              </label>
              <label>
                Max
                <input
                  name="maxQuantity"
                  type="number"
                  min="0"
                  step="0.001"
                  placeholder="50"
                  defaultValue={
                    formMode === "edit" ? (selected?.maxQuantity ?? "") : ""
                  }
                />
              </label>
            </div>
            <label className="consumer-file">
              <span>
                <ImagePlus />
                Фото материала · WebP
              </span>
              <input name="image" type="file" accept="image/webp,.webp" />
            </label>
            <label>
              Заметка
              <textarea
                name="note"
                rows={3}
                placeholder="Необязательно"
                defaultValue={formMode === "edit" ? (selected?.note ?? "") : ""}
              />
            </label>
            {error && (
              <p className="catalog-error" role="alert">
                {error}
              </p>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="secondary"
                onClick={() => setFormMode(null)}
              >
                Отмена
              </button>
              <button type="submit" className="primary" disabled={saving}>
                {saving
                  ? "Сохраняем…"
                  : formMode === "edit"
                    ? "Сохранить изменения"
                    : "Добавить материал"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
