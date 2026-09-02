"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Atom,
  Bell,
  BookOpen,
  ChevronDown,
  Clock3,
  Filter,
  ImageIcon,
  LogOut,
  Menu,
  Moon,
  Package,
  Pencil,
  Plus,
  Search,
  Sun,
  Truck,
  X,
} from "lucide-react";
import { logoutAction } from "./login/actions";
import { TransportCatalog } from "@/components/transport-catalog";
import { MaterialDocuments } from "@/components/material-documents";
import {
  ConsumerCatalog,
  type ConsumerWarehouseCode,
} from "@/components/consumer-catalog";

type StorageSection = "K301" | "K411";
type Section = StorageSection | "K506" | ConsumerWarehouseCode;
type Material = {
  id: string;
  materialId: string;
  code: string;
  name: string;
  descriptionEn: string | null;
  category: string;
  location: string;
  qty: number;
  unit: "KG" | "ROL" | "EA";
  expiry: string;
  batch: string;
  hasImage: boolean;
  updatedAt: string;
};
type Transport = {
  vehicle: string;
  plate: string;
  type: string;
  stockCode: string;
  material: string;
  quantity: number;
  location: string;
  updated: string;
};
const initialMaterials: Record<StorageSection, Material[]> = {
  K301: [],
  K411: [],
};
const transport: Transport[] = [];
function daysLeft(date: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil(
    (new Date(`${date}T00:00:00`).getTime() - today.getTime()) / 86400000,
  );
}
function status(days: number): [string, string] {
  return days > 60
    ? ["Срок в норме", "success"]
    : days > 30
      ? ["До 60 дней", "warning"]
      : days >= 0
        ? ["До 30 дней", "danger"]
        : ["Просрочено", "critical"];
}
async function readError(response: Response) {
  const payload = (await response.json().catch(() => null)) as {
    error?: string;
  } | null;
  return payload?.error ?? "Произошла ошибка";
}

function InventoryMaterialImage({ material }: { material: Material }) {
  return (
    <span className="inventory-material-image">
      <ImageIcon />
      {material.hasImage && (
        <img
          src={`/api/catalog-images/${material.materialId}?v=${encodeURIComponent(material.updatedAt)}`}
          alt={material.name}
          loading="lazy"
        />
      )}
    </span>
  );
}

export default function Home() {
  const [inventory, setInventory] = useState(initialMaterials);
  const [section, setSection] = useState<Section>("K301");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("Все статусы");
  const [dark, setDark] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [selected, setSelected] = useState<Material | Transport | null>(null);
  const [editing, setEditing] = useState(false);
  const [add, setAdd] = useState(false);
  const [inventoryLoading, setInventoryLoading] = useState(true);
  const [inventoryError, setInventoryError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [materialImagePreview, setMaterialImagePreview] = useState(false);
  const isTransport = section === "K506";
  const isConsumerCatalog =
    section === "K315" || section === "K316" || section === "SELLENO";
  const isStorage = section === "K301" || section === "K411";
  const inventorySection: StorageSection = isStorage ? section : "K301";
  const sectionLabel = section === "SELLENO" ? "Selleno" : section;

  useEffect(() => {
    if (section !== "K301" && section !== "K411") return;
    const warehouseCode = section;
    let active = true;
    setInventoryLoading(true);
    setInventoryError(null);
    fetch(`/api/inventory?warehouse=${warehouseCode}`)
      .then(async (response) => {
        if (!response.ok) throw new Error(await readError(response));
        return response.json() as Promise<Material[]>;
      })
      .then((data) => {
        if (active)
          setInventory((current) => ({ ...current, [warehouseCode]: data }));
      })
      .catch((reason: unknown) => {
        if (active)
          setInventoryError(
            reason instanceof Error
              ? reason.message
              : "Не удалось загрузить склад",
          );
      })
      .finally(() => {
        if (active) setInventoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [section]);

  const rows = useMemo(
    () =>
      !isStorage
        ? transport.filter((x) =>
            `${x.vehicle} ${x.plate} ${x.stockCode} ${x.material}`
              .toLowerCase()
              .includes(query.toLowerCase()),
          )
        : inventory[inventorySection]
            .filter((x) =>
              `${x.code} ${x.name} ${x.location} ${x.batch}`
                .toLowerCase()
                .includes(query.toLowerCase()),
            )
            .filter(
              (x) =>
                filter === "Все статусы" ||
                (filter === "Требует внимания"
                  ? daysLeft(x.expiry) <= 60
                  : status(daysLeft(x.expiry))[0] === filter),
            ),
    [query, filter, isStorage, inventory, inventorySection],
  );
  const heading = isTransport
    ? "Транспорт"
    : isConsumerCatalog
      ? "Постоянные материалы"
      : section === "K301"
        ? "Материалы"
        : "Материалы и химия";
  const attentionCount = inventory[inventorySection].filter(
    (item) => daysLeft(item.expiry) <= 60,
  ).length;

  async function addMaterial(formData: FormData) {
    if (!isStorage) return;
    const warehouseCode = section;
    setSaving(true);
    setInventoryError(null);
    formData.set("warehouseCode", warehouseCode);
    formData.set("quantity", String(formData.get("qty") ?? ""));
    const response = await fetch("/api/inventory", {
      method: "POST",
      body: formData,
    });
    if (!response.ok) {
      setInventoryError(await readError(response));
      setSaving(false);
      return;
    }
    const material = (await response.json()) as Material;
    setInventory((current) => ({
      ...current,
      [warehouseCode]: [material, ...current[warehouseCode]],
    }));
    setAdd(false);
    setSaving(false);
  }

  async function deleteMaterial(material: Material) {
    if (
      !isStorage ||
      !window.confirm(`Удалить Batch ${material.batch} из активного склада?`)
    )
      return;
    const warehouseCode = section;
    const response = await fetch(`/api/inventory/${material.id}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      setInventoryError(await readError(response));
      return;
    }
    setInventory((current) => ({
      ...current,
      [warehouseCode]: current[warehouseCode].filter(
        (item) => item.id !== material.id,
      ),
    }));
    setSelected(null);
  }

  async function updateMaterial(formData: FormData) {
    if (!isStorage || !selected || !("batch" in selected)) return;
    const previous = selected;
    const warehouseCode = section;
    setSaving(true);
    setInventoryError(null);
    formData.set("warehouseCode", warehouseCode);
    formData.set("quantity", String(formData.get("qty") ?? ""));
    const response = await fetch(`/api/inventory/${previous.id}`, {
      method: "PATCH",
      body: formData,
    });
    if (!response.ok) {
      setInventoryError(await readError(response));
      setSaving(false);
      return;
    }
    const updated = (await response.json()) as Material;
    setInventory((current) => ({
      ...current,
      [warehouseCode]: current[warehouseCode].map((item) =>
        item.id === previous.id ? updated : item,
      ),
    }));
    setSelected(updated);
    setEditing(false);
    setSaving(false);
  }
  function closeDetails() {
    setSelected(null);
    setEditing(false);
    setMaterialImagePreview(false);
  }
  return (
    <div className={dark ? "dark" : ""}>
      <div className="app-shell">
        <aside className={`sidebar ${mobile ? "open" : ""}`}>
          <div className="brand">
            <span className="brand-mark">
              <Atom />
            </span>
            <span className="brand-copy">
              <b>Василий Гудомаров</b>
              <small>Личный складской кабинет</small>
            </span>
            <button
              className="icon-btn mobile-close"
              onClick={() => setMobile(false)}
            >
              <X />
            </button>
          </div>
          <nav>
            <p className="nav-label">СКЛАДЫ</p>
            {(["K301", "K411", "K506"] as const).map((x) => (
              <button
                className={`nav-item ${section === x ? "active" : ""}`}
                key={x}
                onClick={() => {
                  setSection(x);
                  setFilter("Все статусы");
                  setMobile(false);
                }}
              >
                {x === "K506" ? <Truck /> : <Package />}
                <span>{x}</span>
                <small>
                  {x === "K506"
                    ? "Транспорт"
                    : x === "K301"
                      ? "Материалы"
                      : "Химия"}
                </small>
              </button>
            ))}
            <p className="nav-label catalog-nav-label">ПОСТОЯННЫЕ КАТАЛОГИ</p>
            {(["K315", "K316", "SELLENO"] as const).map((x) => (
              <button
                className={`nav-item ${section === x ? "active" : ""}`}
                key={x}
                onClick={() => {
                  setSection(x);
                  setMobile(false);
                }}
              >
                <BookOpen />
                <span>{x === "SELLENO" ? "Selleno" : x}</span>
                <small>Материалы</small>
              </button>
            ))}
          </nav>
          <div className="sidebar-foot">
            <i />
            <span>
              <b>Склад работает</b>
              <small>Все данные защищены</small>
            </span>
          </div>
        </aside>
        <main className="main">
          <header>
            <button
              className="icon-btn mobile-menu"
              onClick={() => setMobile(true)}
            >
              <Menu />
            </button>
            <div className="breadcrumb">
              <span className="eyebrow">ОПЕРАЦИОННЫЙ ЦЕНТР</span>
              <h1>
                <b>{sectionLabel}</b>
                <span>/</span>
                {heading}
              </h1>
            </div>
            <div className="header-actions">
              <span className="sync-status">
                <i /> Данные актуальны
              </span>
              <button
                className="icon-btn"
                aria-label="Переключить тему"
                onClick={() => setDark(!dark)}
              >
                {dark ? <Sun /> : <Moon />}
              </button>
              <button
                className="icon-btn notification"
                aria-label="Уведомления"
              >
                <Bell />
                <i />
              </button>
              <form action={logoutAction}>
                <button
                  className="icon-btn logout-button"
                  aria-label="Выйти из кабинета"
                  title="Выйти"
                >
                  <LogOut />
                </button>
              </form>
            </div>
          </header>
          <div className="content">
            {isTransport && <TransportCatalog />}
            {isConsumerCatalog && (
              <ConsumerCatalog
                warehouseCode={section as ConsumerWarehouseCode}
                displayName={sectionLabel}
              />
            )}
            <div
              className={`${
                isTransport || isConsumerCatalog ? "legacy-content-hidden" : ""
              } ${isStorage ? "inventory-workspace" : ""}`}
            >
              <div className="page-intro">
                <div>
                  <span className="eyebrow">ОБЗОР · {section}</span>
                  <h2>{heading}</h2>
                  <p>
                    {isTransport
                      ? "Транспорт, закреплённые материалы и места хранения"
                      : "Остатки, размещение и контроль сроков годности"}
                  </p>
                </div>
                <button
                  className="secondary add-button"
                  onClick={() => {
                    setInventoryError(null);
                    setAdd(true);
                  }}
                >
                  <span className="add-button-icon">
                    <Plus />
                  </span>
                  Добавить товар
                </button>
              </div>
              {inventoryError && (
                <p className="catalog-error" role="alert">
                  {inventoryError}
                </p>
              )}
              <div className="search-row">
                <label className="search search-large">
                  <Search />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      isTransport
                        ? "Поиск по транспорту, Stock Code или материалу"
                        : "Поиск по названию, коду или месту хранения"
                    }
                  />
                </label>
                {!isTransport && (
                  <select
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  >
                    <option>Все статусы</option>
                    <option>Требует внимания</option>
                    <option>Срок в норме</option>
                    <option>До 60 дней</option>
                    <option>До 30 дней</option>
                    <option>Просрочено</option>
                  </select>
                )}
              </div>
              {!isTransport && (
                <div className="expiry-filters">
                  <button
                    className={filter === "Все статусы" ? "selected" : ""}
                    onClick={() => setFilter("Все статусы")}
                  >
                    <span>Всего партий</span>
                    <strong>{inventory[inventorySection].length}</strong>
                  </button>
                  <button
                    className={filter === "Срок в норме" ? "selected" : ""}
                    onClick={() => setFilter("Срок в норме")}
                  >
                    <span>Срок в норме</span>
                    <strong className="green">
                      {
                        inventory[inventorySection].filter(
                          (x) => daysLeft(x.expiry) > 60,
                        ).length
                      }
                    </strong>
                  </button>
                  <button
                    className={filter === "До 60 дней" ? "selected" : ""}
                    onClick={() => setFilter("До 60 дней")}
                  >
                    <span>До 60 дней</span>
                    <strong className="yellow">
                      {
                        inventory[inventorySection].filter(
                          (x) =>
                            daysLeft(x.expiry) > 30 && daysLeft(x.expiry) <= 60,
                        ).length
                      }
                    </strong>
                  </button>
                  <button
                    className={filter === "До 30 дней" ? "selected" : ""}
                    onClick={() => setFilter("До 30 дней")}
                  >
                    <span>До 30 дней</span>
                    <strong className="orange">
                      {
                        inventory[inventorySection].filter(
                          (x) =>
                            daysLeft(x.expiry) >= 0 && daysLeft(x.expiry) <= 30,
                        ).length
                      }
                    </strong>
                  </button>
                  <button
                    className={filter === "Просрочено" ? "selected" : ""}
                    onClick={() => setFilter("Просрочено")}
                  >
                    <span>Просрочено</span>
                    <strong className="red">
                      {
                        inventory[inventorySection].filter(
                          (x) => daysLeft(x.expiry) < 0,
                        ).length
                      }
                    </strong>
                  </button>
                </div>
              )}
              {!isTransport && (
                <div
                  className={`attention ${attentionCount === 0 ? "attention-clear" : ""}`}
                >
                  <div>
                    <Clock3 />
                    <span>
                      <b>
                        {attentionCount === 0
                          ? "Всё под контролем"
                          : "Требует внимания"}
                      </b>
                      <small>
                        {attentionCount === 0
                          ? "Нет просроченных или истекающих в течение 60 дней партий"
                          : `${attentionCount} партий просрочены или истекают в течение 60 дней`}
                      </small>
                    </span>
                  </div>
                  {attentionCount > 0 && (
                    <button onClick={() => setFilter("Требует внимания")}>
                      Показать позиции <ChevronDown />
                    </button>
                  )}
                </div>
              )}
              <div className="data-panel">
                <div className="panel-head">
                  <div className="panel-title">
                    <span>
                      <Package />
                    </span>
                    <div>
                      <b>
                        {isTransport
                          ? "Транспорт и запчасти"
                          : "Партии материалов"}
                      </b>
                      <small>Одна строка — одна отдельная поставка (Batch)</small>
                    </div>
                  </div>
                  <span className="panel-live">
                    <i />
                    Актуальные данные
                  </span>
                </div>
                <div className="table-wrap">
                  {rows.length ? (
                    <table>
                      <thead>
                        <tr>
                          {isTransport ? (
                            <>
                              <th>Транспорт</th>
                              <th>Stock Code</th>
                              <th>Материал</th>
                              <th>Количество</th>
                              <th>Место хранения</th>
                              <th>Обновлено</th>
                            </>
                          ) : (
                            <>
                              <th>Описание материала</th>
                              <th>Stock Code / Batch</th>
                              <th>Место хранения</th>
                              <th>Количество</th>
                              <th>Срок годности</th>
                              <th>Осталось</th>
                              <th>Статус</th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row, i) =>
                          isTransport ? (
                            <tr
                              key={i}
                              onClick={() => setSelected(row as Transport)}
                            >
                              <td>
                                <b>{(row as Transport).vehicle}</b>
                                <small>
                                  {(row as Transport).plate} ·{" "}
                                  {(row as Transport).type}
                                </small>
                              </td>
                              <td>
                                <code>{(row as Transport).stockCode}</code>
                              </td>
                              <td>{(row as Transport).material}</td>
                              <td>{(row as Transport).quantity} EA</td>
                              <td>{(row as Transport).location}</td>
                              <td className="muted">
                                {(row as Transport).updated}
                              </td>
                            </tr>
                          ) : (
                            <tr
                              key={(row as Material).id}
                              onClick={() => setSelected(row as Material)}
                            >
                              <td>
                                <span className="inventory-material-cell">
                                  <InventoryMaterialImage
                                    material={row as Material}
                                  />
                                  <span>
                                    <b>{(row as Material).name}</b>
                                    <small>
                                      {(row as Material).category}
                                      {(row as Material).descriptionEn
                                        ? ` · ${(row as Material).descriptionEn}`
                                        : ""}
                                    </small>
                                  </span>
                                </span>
                              </td>
                              <td>
                                <code>{(row as Material).code}</code>
                                <small>Batch {(row as Material).batch}</small>
                              </td>
                              <td>{(row as Material).location}</td>
                              <td>
                                <b className="quantity">
                                  {(row as Material).qty}{" "}
                                  <span>{(row as Material).unit}</span>
                                </b>
                              </td>
                              <td>
                                <b>{(row as Material).expiry}</b>
                              </td>
                              <td
                                className={
                                  daysLeft((row as Material).expiry) < 0
                                    ? "critical remaining"
                                    : "remaining"
                                }
                              >
                                {daysLeft((row as Material).expiry) < 0
                                  ? `${Math.abs(daysLeft((row as Material).expiry))} дн. просрочено`
                                  : `${daysLeft((row as Material).expiry)} дней`}
                              </td>
                              <td>
                                <span
                                  className={`badge ${status(daysLeft((row as Material).expiry))[1]}`}
                                >
                                  <i />
                                  {
                                    status(
                                      daysLeft((row as Material).expiry),
                                    )[0]
                                  }
                                </span>
                              </td>
                            </tr>
                          ),
                        )}
                      </tbody>
                    </table>
                  ) : (
                    <div className="inventory-empty">
                      <span>
                        <Package />
                      </span>
                      <h3>
                        {inventoryLoading
                          ? "Загружаем материалы…"
                          : inventory[inventorySection].length === 0
                            ? "Склад пока пуст"
                            : "Ничего не найдено"}
                      </h3>
                      <p>
                        {inventoryLoading
                          ? "Получаем актуальные данные"
                          : inventory[inventorySection].length === 0
                            ? "Добавьте первую поставку — она сразу появится в таблице и статистике."
                            : "Попробуйте изменить поиск или выбрать другой статус."}
                      </p>
                      {!inventoryLoading &&
                        inventory[inventorySection].length === 0 && (
                          <button
                            className="primary"
                            onClick={() => setAdd(true)}
                          >
                            <Plus />
                            Добавить первый материал
                          </button>
                        )}
                    </div>
                  )}
                </div>
                <div className="panel-foot">
                  <span>
                    Показано {rows.length} из{" "}
                    {isTransport
                      ? transport.length
                      : inventory[inventorySection].length}{" "}
                    Batch
                  </span>
                  <span>
                    <Filter /> Нажмите на строку для подробностей и удаления
                  </span>
                </div>
              </div>
            </div>
          </div>
        </main>
        {selected && (
          <div className="drawer-backdrop" onClick={closeDetails}>
            <aside className="details" onClick={(e) => e.stopPropagation()}>
              <button className="icon-btn close" onClick={closeDetails}>
                <X />
              </button>
              {"batch" in selected && editing ? (
                <form
                  className="drawer-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    updateMaterial(new FormData(e.currentTarget));
                  }}
                >
                  <span className="eyebrow">РЕДАКТИРОВАНИЕ BATCH</span>
                  <h2>Основные данные</h2>
                  <label>
                    Описание материала · RU
                    <input name="name" required defaultValue={selected.name} />
                  </label>
                  <label>
                    Description · EN
                    <input
                      name="descriptionEn"
                      defaultValue={selected.descriptionEn ?? ""}
                      placeholder="Необязательно"
                    />
                  </label>
                  <label className="inventory-image-upload">
                    <span>
                      <ImageIcon />
                      Фото материала · WebP
                    </span>
                    <input name="image" type="file" accept="image/webp,.webp" />
                    {selected.hasImage && (
                      <small>
                        Выберите файл только для замены текущего фото.
                      </small>
                    )}
                  </label>
                  <div className="form-row">
                    <label>
                      Stock Code
                      <input
                        name="code"
                        required
                        defaultValue={selected.code}
                      />
                    </label>
                    <label>
                      Batch
                      <input
                        name="batch"
                        required
                        defaultValue={selected.batch}
                      />
                    </label>
                  </div>
                  <div className="form-row">
                    <label>
                      Количество
                      <input
                        name="qty"
                        required
                        min="0"
                        step="0.01"
                        type="number"
                        defaultValue={selected.qty}
                      />
                    </label>
                    <label>
                      Единица
                      <select name="unit" defaultValue={selected.unit}>
                        <option>KG</option>
                        <option>ROL</option>
                        <option>EA</option>
                      </select>
                    </label>
                  </div>
                  <label>
                    Место хранения
                    <input
                      name="location"
                      required
                      defaultValue={selected.location}
                    />
                  </label>
                  <div className="form-row">
                    <label>
                      Категория
                      <input
                        name="category"
                        required
                        defaultValue={selected.category}
                      />
                    </label>
                    <label>
                      Срок годности
                      <input
                        name="expiry"
                        required
                        type="date"
                        defaultValue={selected.expiry}
                      />
                    </label>
                  </div>
                  {inventoryError && (
                    <p className="catalog-error" role="alert">
                      {inventoryError}
                    </p>
                  )}
                  <div className="drawer-form-actions">
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => setEditing(false)}
                    >
                      Отмена
                    </button>
                    <button type="submit" className="primary" disabled={saving}>
                      {saving ? "Сохраняем…" : "Сохранить изменения"}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  {"batch" in selected && (
                    <button
                      type="button"
                      className={`inventory-detail-image ${selected.hasImage ? "has-image" : ""}`}
                      onClick={() =>
                        selected.hasImage && setMaterialImagePreview(true)
                      }
                    >
                      <InventoryMaterialImage material={selected} />
                      <span>
                        {selected.hasImage
                          ? "Нажмите, чтобы открыть крупно"
                          : "Фото материала не добавлено"}
                      </span>
                    </button>
                  )}
                  <span className="eyebrow">ПОДРОБНОСТИ BATCH</span>
                  <h2>
                    {"name" in selected ? selected.name : selected.vehicle}
                  </h2>
                  {"descriptionEn" in selected && selected.descriptionEn && (
                    <p className="detail-description-en">
                      {selected.descriptionEn}
                    </p>
                  )}
                  <p className="detail-code">
                    {"code" in selected ? selected.code : selected.plate}
                  </p>
                  {"batch" in selected && (
                    <MaterialDocuments
                      batchId={selected.id}
                      stockCode={selected.code}
                    />
                  )}
                  <div className="detail-grid">
                    <div className="detail-highlight">
                      <span>Текущий остаток</span>
                      <b className="detail-quantity">
                        {"qty" in selected
                          ? `${selected.qty} ${selected.unit}`
                          : `${selected.quantity} EA`}
                      </b>
                    </div>
                    <div>
                      <span>Место хранения</span>
                      <b>{selected.location}</b>
                    </div>
                    <div>
                      <span>{"batch" in selected ? "Batch" : "Категория"}</span>
                      <b>
                        {"batch" in selected ? selected.batch : selected.type}
                      </b>
                    </div>
                    <div>
                      <span>Категория</span>
                      <b>
                        {"category" in selected
                          ? selected.category
                          : selected.type}
                      </b>
                    </div>
                    <div>
                      <span>
                        {"expiry" in selected ? "Срок годности" : "Обновлено"}
                      </span>
                      <b>
                        {"expiry" in selected
                          ? selected.expiry
                          : selected.updated}
                      </b>
                    </div>
                    {"expiry" in selected && (
                      <div className="expiry-detail">
                        <span>Осталось до окончания срока</span>
                        <b
                          className={
                            daysLeft(selected.expiry) < 0 ? "critical" : ""
                          }
                        >
                          {daysLeft(selected.expiry) < 0
                            ? `Просрочено на ${Math.abs(daysLeft(selected.expiry))} дней`
                            : `${daysLeft(selected.expiry)} дней`}
                        </b>
                      </div>
                    )}
                  </div>
                  <div className="detail-actions">
                    {"batch" in selected && (
                      <button
                        className="edit-button"
                        onClick={() => {
                          setInventoryError(null);
                          setEditing(true);
                        }}
                      >
                        <Pencil />
                        Редактировать
                      </button>
                    )}
                    <button className="primary" onClick={closeDetails}>
                      Закрыть
                    </button>
                  </div>
                  {"batch" in selected && (
                    <button
                      className="delete-link"
                      onClick={() => deleteMaterial(selected)}
                    >
                      Удалить этот Batch
                    </button>
                  )}
                </>
              )}
            </aside>
          </div>
        )}
        {materialImagePreview &&
          selected &&
          "batch" in selected &&
          selected.hasImage && (
            <div
              className="part-preview-backdrop"
              onClick={() => setMaterialImagePreview(false)}
            >
              <div
                className="part-preview"
                onClick={(event) => event.stopPropagation()}
              >
                <button
                  className="icon-btn close"
                  onClick={() => setMaterialImagePreview(false)}
                >
                  <X />
                </button>
                <img
                  src={`/api/catalog-images/${selected.materialId}?v=${encodeURIComponent(selected.updatedAt)}`}
                  alt={selected.name}
                />
                <div>
                  <code>{selected.code}</code>
                  <b>{selected.name}</b>
                </div>
              </div>
            </div>
          )}
        {add && isStorage && (
          <div className="modal-backdrop" onClick={() => setAdd(false)}>
            <form
              className="modal material-form"
              onSubmit={(e) => {
                e.preventDefault();
                addMaterial(new FormData(e.currentTarget));
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-head">
                <div>
                  <span className="eyebrow">НОВАЯ ПОСТАВКА · {section}</span>
                  <h2>Добавить Batch</h2>
                  <p>
                    Одинаковый Stock Code можно добавить повторно с другим Batch
                    и сроком.
                  </p>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setAdd(false)}
                >
                  <X />
                </button>
              </div>
              <label>
                Описание материала · RU
                <input
                  name="name"
                  required
                  placeholder="Например, Ferodor 22"
                />
              </label>
              <label>
                Description · EN
                <input
                  name="descriptionEn"
                  placeholder="Например, Industrial brake lining"
                />
              </label>
              <label className="inventory-image-upload">
                <span>
                  <ImageIcon />
                  Фото материала · WebP
                </span>
                <input name="image" type="file" accept="image/webp,.webp" />
                <small>
                  Необязательно. Фото будет общим для всех Batch этого Stock
                  Code.
                </small>
              </label>
              <div className="form-row">
                <label>
                  Stock Code
                  <input name="code" required placeholder="CHEM-0001" />
                </label>
                <label>
                  Batch
                  <input name="batch" required placeholder="BATCH-2026-01" />
                </label>
              </div>
              <div className="form-row three">
                <label>
                  Количество
                  <input
                    name="qty"
                    required
                    min="0.01"
                    step="0.01"
                    placeholder="0"
                    type="number"
                  />
                </label>
                <label>
                  Единица
                  <select name="unit" defaultValue="KG">
                    <option>KG</option>
                    <option>ROL</option>
                    <option>EA</option>
                  </select>
                </label>
                <label>
                  Срок годности
                  <input name="expiry" required type="date" />
                </label>
              </div>
              <div className="form-row">
                <label>
                  Категория
                  <input name="category" required placeholder="Химия" />
                </label>
                <label>
                  Место хранения
                  <input
                    name="location"
                    required
                    placeholder="C-04 / Шкаф 02"
                  />
                </label>
              </div>
              {inventoryError && (
                <p className="catalog-error" role="alert">
                  {inventoryError}
                </p>
              )}
              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setAdd(false)}
                >
                  Отмена
                </button>
                <button type="submit" className="primary" disabled={saving}>
                  {saving ? "Сохраняем…" : "Добавить Batch"}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
