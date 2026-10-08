"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  ArrowUpDown,
  ArrowRight,
  CarFront,
  Check,
  CircleAlert,
  Copy,
  CopyPlus,
  Hash,
  ImageIcon,
  Maximize2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wrench,
  X,
} from "lucide-react";

type FuelType = "GASOLINE" | "DIESEL" | "HYBRID" | "ELECTRIC" | "OTHER";
type PartCategory =
  | "ELECTRICAL"
  | "FILTERS"
  | "LIGHTS"
  | "BATTERIES"
  | "ALTERNATORS"
  | "AIR_CONDITIONING"
  | "BRAKES"
  | "STEERING"
  | "SUSPENSION"
  | "SHOCKS_STRUTS"
  | "TIRES_WHEELS"
  | "ENGINE"
  | "CLUTCH_TRANSMISSION"
  | "BELTS_PULLEYS"
  | "BODY_GLASS"
  | "CONSUMABLES"
  | "OTHER";
type PartCategoryFilter = "ALL" | PartCategory;
type VehicleSort = "MODEL_ASC" | "PLATE_ASC" | "PARTS_DESC" | "NEWEST";
const PARTS_PAGE_SIZE = 30;

type VehiclePart = {
  id: string;
  stockCode: string | null;
  category: PartCategory;
  descriptionRu: string;
  descriptionEn: string | null;
  originalPartNumber: string | null;
  analogPartNumber: string | null;
  hasImage: boolean;
  imageSlots: [boolean, boolean, boolean];
  imageVersions?: [string | null, string | null, string | null];
  updatedAt: string;
};

type Vehicle = {
  id: string;
  model: string;
  plateNumber: string | null;
  vinOrChassis: string | null;
  year: number | null;
  fuelType: FuelType | null;
  engine: string | null;
  imageFile: string | null;
  imageFile2: string | null;
  imageFile3: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  parts: VehiclePart[];
};

let vehiclesMemoryCache: Vehicle[] | null = null;
let vehiclesRequest: Promise<Vehicle[]> | null = null;

const fuelLabels: Record<FuelType, string> = {
  GASOLINE: "Бензин",
  DIESEL: "Дизель",
  HYBRID: "Гибрид",
  ELECTRIC: "Электро",
  OTHER: "Другое",
};

const partCategoryOptions: { value: PartCategory; label: string }[] = [
  { value: "ELECTRICAL", label: "Электрика" },
  { value: "FILTERS", label: "Фильтры" },
  { value: "LIGHTS", label: "Лампы" },
  { value: "BATTERIES", label: "Аккумуляторы" },
  { value: "ALTERNATORS", label: "Генераторы" },
  { value: "AIR_CONDITIONING", label: "Кондиционер" },
  { value: "BRAKES", label: "Тормозная система" },
  { value: "STEERING", label: "Рулевое управление" },
  { value: "SUSPENSION", label: "Подвеска" },
  { value: "SHOCKS_STRUTS", label: "Амортизаторы и стойки" },
  { value: "TIRES_WHEELS", label: "Шины и диски" },
  { value: "ENGINE", label: "Двигатель" },
  { value: "CLUTCH_TRANSMISSION", label: "Сцепление и трансмиссия" },
  { value: "BELTS_PULLEYS", label: "Ремни и ролики" },
  { value: "BODY_GLASS", label: "Кузов, двери и стекла" },
  { value: "CONSUMABLES", label: "Расходники" },
  { value: "OTHER", label: "Другое" },
];
const partCategoryLabels = Object.fromEntries(
  partCategoryOptions.map((option) => [option.value, option.label]),
) as Record<PartCategory, string>;

async function readError(response: Response) {
  const payload = (await response.json().catch(() => null)) as {
    error?: string;
  } | null;
  return payload?.error ?? "Произошла ошибка";
}

function getVehicleImageFiles(vehicle: Vehicle) {
  return [vehicle.imageFile, vehicle.imageFile2, vehicle.imageFile3].filter(
    (fileName): fileName is string => Boolean(fileName),
  );
}

function getPartImageSlots(part: VehiclePart) {
  return part.imageSlots ?? [part.hasImage, false, false];
}

function getFirstPartImageSlot(part: VehiclePart) {
  const index = getPartImageSlots(part).findIndex(Boolean);
  return index < 0 ? 1 : index + 1;
}

function getPartImageVersion(part: VehiclePart, slot: number) {
  return part.imageVersions?.[slot - 1] || part.updatedAt;
}

function VehicleImage({
  vehicle,
  compact = false,
  imageFile = getVehicleImageFiles(vehicle)[0] ?? null,
  onOpen,
}: {
  vehicle: Vehicle;
  compact?: boolean;
  imageFile?: string | null;
  onOpen?: () => void;
}) {
  return (
    <div
      className={`${compact ? "vehicle-image vehicle-image-compact" : "vehicle-image"}${onOpen ? " has-gallery" : ""}`}
      onClick={onOpen}
      role={onOpen ? "button" : undefined}
      tabIndex={onOpen ? 0 : undefined}
      onKeyDown={(event) => {
        if (onOpen && (event.key === "Enter" || event.key === " ")) onOpen();
      }}
    >
      <span className="vehicle-image-placeholder">
        <CarFront />
      </span>
      {imageFile && (
        <img
          src={`/vehicles/${encodeURIComponent(imageFile)}?v=${encodeURIComponent(vehicle.updatedAt)}`}
          alt={vehicle.model}
          loading="lazy"
          onError={(event) => {
            event.currentTarget.style.display = "none";
          }}
        />
      )}
    </div>
  );
}

export function TransportCatalog() {
  const [vehicles, setVehicles] = useState<Vehicle[]>(
    vehiclesMemoryCache ?? [],
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [vehicleSort, setVehicleSort] = useState<VehicleSort>("MODEL_ASC");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [vehicleFormMode, setVehicleFormMode] = useState<
    "create" | "edit" | null
  >(null);
  const [partFormOpen, setPartFormOpen] = useState(false);
  const [editingPartId, setEditingPartId] = useState<string | null>(null);
  const [previewPartId, setPreviewPartId] = useState<string | null>(null);
  const [previewPartSlot, setPreviewPartSlot] = useState(1);
  const [vehicleImagePreview, setVehicleImagePreview] = useState<string | null>(
    null,
  );
  const [partCategory, setPartCategory] = useState<PartCategoryFilter>("ALL");
  const [partQuery, setPartQuery] = useState("");
  const [visiblePartLimit, setVisiblePartLimit] = useState(PARTS_PAGE_SIZE);
  const [copiedPartId, setCopiedPartId] = useState<string | null>(null);
  const [copiedVehicleField, setCopiedVehicleField] = useState<
    "vin" | "engine" | "notes" | null
  >(null);
  const [partTemplateId, setPartTemplateId] = useState("");
  const [copyPartId, setCopyPartId] = useState<string | null>(null);
  const [copyTargetVehicleId, setCopyTargetVehicleId] = useState("");
  const [copyingPart, setCopyingPart] = useState(false);
  const [partNotice, setPartNotice] = useState<string | null>(null);

  useEffect(() => {
    if (vehiclesMemoryCache) {
      setVehicles(vehiclesMemoryCache);
      setLoading(false);
      return;
    }
    let active = true;
    if (!vehiclesRequest) {
      vehiclesRequest = fetch("/api/vehicles")
        .then(async (response) => {
          if (!response.ok) throw new Error(await readError(response));
          return response.json() as Promise<Vehicle[]>;
        })
        .then((data) => {
          vehiclesMemoryCache = data;
          vehiclesRequest = null;
          return data;
        })
        .catch((reason: unknown) => {
          vehiclesRequest = null;
          throw reason;
        });
    }
    vehiclesRequest
      .then((data) => {
        if (active) setVehicles(data);
      })
      .catch((reason: unknown) => {
        if (active)
          setError(
            reason instanceof Error
              ? reason.message
              : "Не удалось загрузить транспорт",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setVehicleImagePreview(null);
    setCopiedVehicleField(null);
  }, [selectedId]);

  useEffect(() => {
    setVisiblePartLimit(PARTS_PAGE_SIZE);
  }, [selectedId, partCategory, partQuery]);

  function updateVehicles(updater: (current: Vehicle[]) => Vehicle[]) {
    setVehicles((current) => {
      const next = updater(current);
      vehiclesMemoryCache = next;
      return next;
    });
  }

  const selected =
    vehicles.find((vehicle) => vehicle.id === selectedId) ?? null;
  const editingPart =
    selected?.parts.find((part) => part.id === editingPartId) ?? null;
  const previewPart =
    selected?.parts.find((part) => part.id === previewPartId) ?? null;
  const partToCopy =
    selected?.parts.find((part) => part.id === copyPartId) ?? null;
  const copyTargets = partToCopy
    ? vehicles.filter(
        (vehicle) =>
          vehicle.id !== selected?.id &&
          (!partToCopy.stockCode ||
            !vehicle.parts.some(
              (part) => part.stockCode === partToCopy.stockCode,
            )),
      )
    : [];
  const availablePartCategories = partCategoryOptions.filter((option) =>
    selected?.parts.some((part) => part.category === option.value),
  );
  const partNeedle = partQuery.trim().toLowerCase();
  const visibleParts =
    selected?.parts.filter(
      (part) =>
        (partCategory === "ALL" || part.category === partCategory) &&
        (!partNeedle ||
          [
            part.stockCode,
            part.descriptionRu,
            part.descriptionEn,
            part.originalPartNumber,
            part.analogPartNumber,
          ].some((value) => value?.toLowerCase().includes(partNeedle))),
    ) ?? [];
  const renderedParts = visibleParts.slice(0, visiblePartLimit);
  const remainingParts = Math.max(0, visibleParts.length - renderedParts.length);
  const reusableParts = useMemo(() => {
    const ownCodes = new Set(
      selected?.parts.flatMap((part) =>
        part.stockCode ? [part.stockCode] : [],
      ),
    );
    const seen = new Set<string>();
    return vehicles.flatMap((vehicle) =>
      vehicle.id === selected?.id
        ? []
        : vehicle.parts
            .filter((part) => {
              const key = part.stockCode
                ? `stock:${part.stockCode}`
                : `part:${part.id}`;
              if (
                (part.stockCode && ownCodes.has(part.stockCode)) ||
                seen.has(key)
              )
                return false;
              seen.add(key);
              return true;
            })
            .map((part) => ({ part, vehicleModel: vehicle.model })),
    );
  }, [selected, vehicles]);
  const partTemplate =
    reusableParts.find(({ part }) => part.id === partTemplateId)?.part ?? null;
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const result = needle
      ? vehicles.filter((vehicle) =>
          [
            vehicle.model,
            vehicle.plateNumber,
            vehicle.vinOrChassis,
            ...vehicle.parts.flatMap((part) => [
              part.stockCode,
              part.descriptionRu,
              part.descriptionEn,
              part.originalPartNumber,
              part.analogPartNumber,
            ]),
          ].some((value) => value?.toLowerCase().includes(needle)),
        )
      : [...vehicles];

    return result.sort((left, right) => {
      if (vehicleSort === "PARTS_DESC") {
        return (
          right.parts.length - left.parts.length ||
          left.model.localeCompare(right.model, "ru", {
            numeric: true,
            sensitivity: "base",
          })
        );
      }
      if (vehicleSort === "NEWEST") {
        return Date.parse(right.createdAt) - Date.parse(left.createdAt);
      }
      if (vehicleSort === "PLATE_ASC") {
        if (!left.plateNumber) return right.plateNumber ? 1 : 0;
        if (!right.plateNumber) return -1;
        return left.plateNumber.localeCompare(right.plateNumber, "ru", {
          numeric: true,
          sensitivity: "base",
        });
      }
      return left.model.localeCompare(right.model, "ru", {
        numeric: true,
        sensitivity: "base",
      });
    });
  }, [query, vehicleSort, vehicles]);

  function openVehicleForm(mode: "create" | "edit") {
    setError(null);
    setVehicleFormMode(mode);
  }

  async function saveVehicle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (vehicleFormMode === "edit" && !selected) return;
    setSaving(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const editing = vehicleFormMode === "edit";
    const response = await fetch(
      editing ? `/api/vehicles/${selected!.id}` : "/api/vehicles",
      {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(form)),
      },
    );
    if (!response.ok) {
      setError(await readError(response));
      setSaving(false);
      return;
    }
    const vehicle = (await response.json()) as Vehicle;
    updateVehicles((current) =>
      editing
        ? current.map((item) => (item.id === vehicle.id ? vehicle : item))
        : [vehicle, ...current],
    );
    setVehicleFormMode(null);
    setSelectedId(vehicle.id);
    setSaving(false);
  }

  async function savePart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const editing = Boolean(editingPart);
    const response = await fetch(
      editing
        ? `/api/vehicles/${selected.id}/parts/${editingPart!.id}`
        : `/api/vehicles/${selected.id}/parts`,
      { method: editing ? "PATCH" : "POST", body: form },
    );
    if (!response.ok) {
      setError(await readError(response));
      setSaving(false);
      return;
    }
    const part = (await response.json()) as VehiclePart;
    updateVehicles((current) =>
      current.map((vehicle) =>
        vehicle.id === selected.id
          ? {
              ...vehicle,
              parts: editing
                ? vehicle.parts.map((item) =>
                    item.id === part.id ? part : item,
                  )
                : [part, ...vehicle.parts],
            }
          : vehicle,
      ),
    );
    setPartFormOpen(false);
    setEditingPartId(null);
    setPartTemplateId("");
    setSaving(false);
  }

  async function deletePart(partId: string) {
    if (!selected || !window.confirm("Удалить эту запчасть из карточки?"))
      return;
    const response = await fetch(
      `/api/vehicles/${selected.id}/parts/${partId}`,
      { method: "DELETE" },
    );
    if (!response.ok) {
      setError(await readError(response));
      return;
    }
    updateVehicles((current) =>
      current.map((vehicle) =>
        vehicle.id === selected.id
          ? {
              ...vehicle,
              parts: vehicle.parts.filter((part) => part.id !== partId),
            }
          : vehicle,
      ),
    );
  }

  async function copyStockCode(part: VehiclePart) {
    if (!part.stockCode) return;
    try {
      await navigator.clipboard.writeText(part.stockCode);
      setCopiedPartId(part.id);
      window.setTimeout(() => {
        setCopiedPartId((current) => (current === part.id ? null : current));
      }, 1600);
    } catch {
      setError("Не удалось скопировать Stock Code");
    }
  }

  async function copyVehicleValue(
    field: "vin" | "engine" | "notes",
    value: string,
  ) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedVehicleField(field);
      window.setTimeout(() => {
        setCopiedVehicleField((current) => (current === field ? null : current));
      }, 1600);
    } catch {
      setError("Не удалось скопировать значение");
    }
  }

  async function copyPartToVehicle() {
    if (!partToCopy || !copyTargetVehicleId) return;
    setCopyingPart(true);
    setError(null);
    const response = await fetch(
      `/api/vehicles/${copyTargetVehicleId}/parts/copy`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourcePartId: partToCopy.id }),
      },
    );
    if (!response.ok) {
      setError(await readError(response));
      setCopyingPart(false);
      return;
    }
    const copiedPart = (await response.json()) as VehiclePart;
    const targetModel =
      vehicles.find((vehicle) => vehicle.id === copyTargetVehicleId)?.model ??
      "другую машину";
    updateVehicles((current) =>
      current.map((vehicle) =>
        vehicle.id === copyTargetVehicleId
          ? { ...vehicle, parts: [copiedPart, ...vehicle.parts] }
          : vehicle,
      ),
    );
    setPartNotice(
      `${partToCopy.stockCode || partToCopy.descriptionRu} добавлен к ${targetModel}`,
    );
    setCopyPartId(null);
    setCopyTargetVehicleId("");
    setCopyingPart(false);
  }

  async function deleteVehicle() {
    if (
      !selected ||
      !window.confirm(`Удалить ${selected.model} и список его запчастей?`)
    )
      return;
    const response = await fetch(`/api/vehicles/${selected.id}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      setError(await readError(response));
      return;
    }
    updateVehicles((current) =>
      current.filter((vehicle) => vehicle.id !== selected.id),
    );
    setSelectedId(null);
  }

  return (
    <>
      <div className="page-intro transport-intro">
        <div className="transport-intro-copy">
          <span className="eyebrow">КАТАЛОГ · K506</span>
          <h2>Транспорт и запчасти</h2>
          <p>
            Автомобили, VIN и совместимые запчасти — в одном персональном
            каталоге.
          </p>
        </div>
        <button
          className="secondary add-button"
          onClick={() => openVehicleForm("create")}
        >
          <span className="add-button-icon">
            <Plus />
          </span>
          <span className="add-button-copy">
            <b>Добавить машину</b>
            <small>Новая карточка</small>
          </span>
          <ArrowRight className="add-button-arrow" />
        </button>
      </div>

      <label className="search search-large transport-search">
        <Search />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Поиск по модели, VIN, Stock Code или описанию запчасти"
        />
      </label>

      {error && !vehicleFormMode && !partFormOpen && (
        <p className="catalog-error" role="alert">
          {error}
        </p>
      )}

      <div className="vehicle-list-heading">
        <div>
          <span className="eyebrow">АВТОПАРК</span>
          <b>{vehicles.length} автомобилей</b>
        </div>
        <div className="vehicle-list-tools">
          <span>
            {vehicles.reduce(
              (total, vehicle) => total + vehicle.parts.length,
              0,
            )}{" "}
            запчастей в каталоге
          </span>
          <label className="vehicle-sort">
            <ArrowUpDown aria-hidden="true" />
            <select
              aria-label="Сортировка автомобилей"
              value={vehicleSort}
              onChange={(event) =>
                setVehicleSort(event.target.value as VehicleSort)
              }
            >
              <option value="MODEL_ASC">По модели</option>
              <option value="PLATE_ASC">По госномеру</option>
              <option value="PARTS_DESC">Больше запчастей</option>
              <option value="NEWEST">Сначала новые</option>
            </select>
          </label>
        </div>
      </div>

      {loading ? (
        <div className="catalog-empty">Загружаем транспорт…</div>
      ) : filtered.length === 0 ? (
        <div className="catalog-empty">
          <span>
            <CarFront />
          </span>
          <h3>
            {vehicles.length === 0
              ? "Автомобилей пока нет"
              : "Ничего не найдено"}
          </h3>
          <p>
            {vehicles.length === 0
              ? "Создайте первую карточку, например Toyota Hiace или Prado 150."
              : "Попробуйте изменить запрос."}
          </p>
          {vehicles.length === 0 && (
            <button
              className="primary"
              onClick={() => openVehicleForm("create")}
            >
              <Plus />
              Добавить машину
            </button>
          )}
        </div>
      ) : (
        <div className="vehicle-grid">
          {filtered.map((vehicle) => (
            <button
              key={vehicle.id}
              className="vehicle-card"
              onClick={() => {
                setError(null);
                setPartCategory("ALL");
                setPartQuery("");
                setSelectedId(vehicle.id);
              }}
            >
              <span className="vehicle-card-media">
                <VehicleImage vehicle={vehicle} />
                <span
                  className={`vehicle-plate-badge ${!vehicle.plateNumber ? "missing" : ""}`}
                >
                  <small>ГОСНОМЕР</small>
                  <b>{vehicle.plateNumber ?? "Не указан"}</b>
                </span>
                <span
                  className={`vehicle-status-badge ${vehicle.parts.length ? "has-parts" : ""}`}
                  aria-label={
                    vehicle.parts.length
                      ? "Каталог запчастей заполнен"
                      : "Запчасти пока не добавлены"
                  }
                  title={
                    vehicle.parts.length
                      ? "Каталог запчастей заполнен"
                      : "Запчасти пока не добавлены"
                  }
                >
                  {vehicle.parts.length ? <Check /> : <CircleAlert />}
                </span>
              </span>
              <span className="vehicle-card-body">
                <span className="vehicle-card-copy">
                  <strong>{vehicle.model}</strong>
                  <span className="vehicle-card-meta">
                    {[
                      vehicle.year,
                      vehicle.fuelType ? fuelLabels[vehicle.fuelType] : null,
                      vehicle.engine,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Характеристики не указаны"}
                  </span>
                  <small className="vehicle-card-vin">
                    <span>VIN / НОМЕР КУЗОВА</span>
                    <b>{vehicle.vinOrChassis ?? "Не указан"}</b>
                  </small>
                </span>
                <span className="vehicle-part-count">
                  <small>Запчастей</small>
                  <b>{vehicle.parts.length}</b>
                </span>
                <span className="vehicle-more">
                  Подробнее <ArrowRight />
                </span>
              </span>
            </button>
          ))}
        </div>
      )}

      {selected && (
        <div
          className="drawer-backdrop"
          onClick={() => {
            setSelectedId(null);
            setPartFormOpen(false);
          }}
        >
          <aside
            className="details vehicle-details"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="icon-btn close"
              onClick={() => {
                setSelectedId(null);
                setPartFormOpen(false);
              }}
            >
              <X />
            </button>
            <div className="vehicle-detail-hero">
              <VehicleImage
                vehicle={selected}
                compact
                onOpen={
                  getVehicleImageFiles(selected).length
                    ? () =>
                        setVehicleImagePreview(
                          getVehicleImageFiles(selected)[0],
                        )
                    : undefined
                }
              />
              <span>{selected.plateNumber ?? "Без госномера"}</span>
              {getVehicleImageFiles(selected).length > 1 && (
                <div className="vehicle-gallery-thumbs">
                  {getVehicleImageFiles(selected).map((fileName, index) => (
                    <button
                      type="button"
                      key={fileName}
                      onClick={() => setVehicleImagePreview(fileName)}
                      aria-label={`Открыть фото автомобиля ${index + 1}`}
                    >
                      <img
                        src={`/vehicles/${encodeURIComponent(fileName)}?v=${encodeURIComponent(selected.updatedAt)}`}
                        alt={`${selected.model}, фото ${index + 1}`}
                        loading="lazy"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="vehicle-detail-title">
              <div>
                <span className="eyebrow">КАРТОЧКА АВТОМОБИЛЯ</span>
                <h2>{selected.model}</h2>
              </div>
              <button
                className="vehicle-edit"
                onClick={() => openVehicleForm("edit")}
              >
                <Pencil />
                Изменить
              </button>
            </div>

            <div className="vehicle-specs">
              <div className="vehicle-spec-copy">
                <span>VIN / номер кузова</span>
                {selected.vinOrChassis ? (
                  <button
                    type="button"
                    onClick={() =>
                      copyVehicleValue("vin", selected.vinOrChassis!)
                    }
                    title="Нажмите, чтобы скопировать VIN"
                  >
                    <b>{selected.vinOrChassis}</b>
                    {copiedVehicleField === "vin" ? <Check /> : <Copy />}
                  </button>
                ) : (
                  <b>Не указан</b>
                )}
              </div>
              <div>
                <span>Год выпуска</span>
                <b>{selected.year ?? "Не указан"}</b>
              </div>
              <div>
                <span>Топливо</span>
                <b>
                  {selected.fuelType
                    ? fuelLabels[selected.fuelType]
                    : "Не указано"}
                </b>
              </div>
              <div className="vehicle-spec-copy">
                <span>Двигатель</span>
                {selected.engine ? (
                  <button
                    type="button"
                    onClick={() =>
                      copyVehicleValue("engine", selected.engine!)
                    }
                    title="Нажмите, чтобы скопировать код двигателя"
                  >
                    <b>{selected.engine}</b>
                    {copiedVehicleField === "engine" ? <Check /> : <Copy />}
                  </button>
                ) : (
                  <b>Не указан</b>
                )}
              </div>
            </div>
            {selected.notes && (
              <button
                type="button"
                className="vehicle-notes vehicle-notes-copy"
                onClick={() => copyVehicleValue("notes", selected.notes!)}
                title="Нажмите, чтобы скопировать"
              >
                <span>
                  <small>ДОПОЛНИТЕЛЬНАЯ ИНФОРМАЦИЯ</small>
                  <b>{selected.notes}</b>
                </span>
                {copiedVehicleField === "notes" ? <Check /> : <Copy />}
              </button>
            )}

            <div className="parts-heading">
              <div>
                <span className="eyebrow">КАТАЛОГ ЗАПЧАСТЕЙ</span>
                <b>{selected.parts.length} позиций</b>
              </div>
              <button
                className="edit-button"
                onClick={() => {
                  setError(null);
                  setEditingPartId(null);
                  setPartTemplateId("");
                  setPartFormOpen(true);
                }}
              >
                <Plus />
                Добавить
              </button>
            </div>
            {partNotice && <p className="part-notice">{partNotice}</p>}

            {selected.parts.length > 0 && (
              <div className="part-search">
                <Search aria-hidden="true" />
                <input
                  type="search"
                  value={partQuery}
                  onChange={(event) => setPartQuery(event.target.value)}
                  placeholder="Stock Code, описание, OEM или аналог"
                  aria-label="Поиск по запчастям автомобиля"
                />
                <span>{visibleParts.length}</span>
                {partQuery && (
                  <button
                    type="button"
                    onClick={() => setPartQuery("")}
                    aria-label="Очистить поиск"
                    title="Очистить поиск"
                  >
                    <X />
                  </button>
                )}
              </div>
            )}

            {selected.parts.length > 0 && (
              <div
                className="part-filters"
                aria-label="Фильтр категорий запчастей"
              >
                <button
                  className={`part-filter part-filter-all ${partCategory === "ALL" ? "active" : ""}`}
                  onClick={() => setPartCategory("ALL")}
                >
                  Все <span>{selected.parts.length}</span>
                </button>
                {availablePartCategories.map((option) => (
                  <button
                    key={option.value}
                    className={`part-filter part-filter-${option.value.toLowerCase()} ${partCategory === option.value ? "active" : ""}`}
                    onClick={() => setPartCategory(option.value)}
                  >
                    {option.label}
                    <span>
                      {
                        selected.parts.filter(
                          (part) => part.category === option.value,
                        ).length
                      }
                    </span>
                  </button>
                ))}
              </div>
            )}

            {selected.parts.length === 0 ? (
              <div className="parts-empty">
                <Wrench />
                <span>Для этой машины запчасти ещё не добавлены</span>
              </div>
            ) : visibleParts.length > 0 ? (
              <div className="parts-list">
                {renderedParts.map((part) => (
                  <article
                    key={part.id}
                    className="part-row"
                    data-category={part.category}
                  >
                    <button
                      type="button"
                      className={`part-thumbnail ${part.hasImage ? "has-image" : ""}`}
                      onClick={() => {
                        if (!part.hasImage) return;
                        setPreviewPartSlot(getFirstPartImageSlot(part));
                        setPreviewPartId(part.id);
                      }}
                      aria-label={
                        part.hasImage
                          ? `Открыть фото ${part.descriptionRu}`
                          : "Фото не добавлено"
                      }
                    >
                      <ImageIcon />
                      {part.hasImage && (
                        <>
                          <img
                            src={`/api/part-images/${part.id}?slot=${getFirstPartImageSlot(part)}&v=${encodeURIComponent(getPartImageVersion(part, getFirstPartImageSlot(part)))}`}
                            alt={part.descriptionRu}
                            loading="lazy"
                            onError={(event) => {
                              event.currentTarget.style.display = "none";
                            }}
                          />
                          <Maximize2 className="part-zoom" />
                          <span className="part-photo-count">
                            {getPartImageSlots(part).filter(Boolean).length}
                          </span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      className={`part-code ${!part.stockCode ? "missing" : ""} ${copiedPartId === part.id ? "copied" : ""}`}
                      onClick={() => copyStockCode(part)}
                      disabled={!part.stockCode}
                      aria-label={
                        part.stockCode
                          ? `Скопировать Stock Code ${part.stockCode}`
                          : "Stock Code не указан"
                      }
                      title={
                        part.stockCode
                          ? "Нажмите, чтобы скопировать"
                          : "Stock Code не указан"
                      }
                    >
                      {!part.stockCode ? (
                        <CircleAlert />
                      ) : copiedPartId === part.id ? (
                        <Check />
                      ) : (
                        <Hash />
                      )}
                      <span>
                        {copiedPartId === part.id
                          ? "Скопировано"
                          : "Stock Code"}
                      </span>
                      <code>{part.stockCode || "НЕ УКАЗАН"}</code>
                      {part.stockCode && <Copy className="part-copy-icon" />}
                    </button>
                    <div className="part-description">
                      <span className="part-category-label">
                        {partCategoryLabels[part.category]}
                      </span>
                      <b>{part.descriptionRu}</b>
                      <small>
                        {part.descriptionEn ||
                          "English description not provided"}
                      </small>
                      {(part.originalPartNumber || part.analogPartNumber) && (
                        <span className="part-number-meta">
                          {part.originalPartNumber && (
                            <span>
                              <b>OEM</b>
                              {part.originalPartNumber}
                            </span>
                          )}
                          {part.analogPartNumber && (
                            <span>
                              <b>АНАЛОГИ</b>
                              {part.analogPartNumber}
                            </span>
                          )}
                        </span>
                      )}
                    </div>
                    <div className="part-actions">
                      <button
                        className="part-copy-to-vehicle"
                        onClick={() => {
                          setError(null);
                          setCopyTargetVehicleId("");
                          setCopyPartId(part.id);
                        }}
                        aria-label="Добавить к другой машине"
                        title="Добавить к другой машине"
                      >
                        <CopyPlus />
                      </button>
                      <button
                        className="part-edit"
                        onClick={() => {
                          setError(null);
                          setEditingPartId(part.id);
                          setPartTemplateId("");
                          setPartFormOpen(true);
                        }}
                        aria-label="Изменить запчасть"
                      >
                        <Pencil />
                      </button>
                      <button
                        className="part-delete"
                        onClick={() => deletePart(part.id)}
                        aria-label="Удалить запчасть"
                      >
                        <Trash2 />
                      </button>
                    </div>
                  </article>
                ))}
                {remainingParts > 0 && (
                  <button
                    type="button"
                    className="parts-load-more"
                    onClick={() =>
                      setVisiblePartLimit((current) => current + PARTS_PAGE_SIZE)
                    }
                  >
                    <span>
                      Показано {renderedParts.length} из {visibleParts.length}
                    </span>
                    <b>
                      <Plus />
                      Показать ещё {Math.min(PARTS_PAGE_SIZE, remainingParts)}
                    </b>
                  </button>
                )}
              </div>
            ) : (
              <div className="parts-empty">
                {partQuery ? <Search /> : <Wrench />}
                <span>
                  {partQuery
                    ? "По вашему запросу ничего не найдено"
                    : "В этой категории пока нет запчастей"}
                </span>
              </div>
            )}

            <button className="delete-link" onClick={deleteVehicle}>
              Удалить карточку автомобиля
            </button>
          </aside>
        </div>
      )}

      {previewPart && (
        <div
          className="part-preview-backdrop"
          onClick={() => setPreviewPartId(null)}
        >
          <div
            className="part-preview"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="icon-btn close"
              onClick={() => setPreviewPartId(null)}
            >
              <X />
            </button>
            <img
              src={`/api/part-images/${previewPart.id}?slot=${previewPartSlot}&v=${encodeURIComponent(getPartImageVersion(previewPart, previewPartSlot))}`}
              alt={previewPart.descriptionRu}
            />
            {getPartImageSlots(previewPart).filter(Boolean).length > 1 && (
              <nav
                className="part-preview-gallery"
                aria-label="Фотографии запчасти"
              >
                {getPartImageSlots(previewPart).map(
                  (available, index) =>
                    available && (
                      <button
                        type="button"
                        key={index}
                        className={
                          previewPartSlot === index + 1 ? "active" : ""
                        }
                        onClick={() => setPreviewPartSlot(index + 1)}
                        aria-label={`Показать фото ${index + 1}`}
                      >
                        <img
                          src={`/api/part-images/${previewPart.id}?slot=${index + 1}&v=${encodeURIComponent(getPartImageVersion(previewPart, index + 1))}`}
                          alt={`${previewPart.descriptionRu}, фото ${index + 1}`}
                        />
                      </button>
                    ),
                )}
              </nav>
            )}
            <div>
              <code className={!previewPart.stockCode ? "missing" : undefined}>
                {previewPart.stockCode || "STOCK CODE НЕ УКАЗАН"}
              </code>
              <b>{previewPart.descriptionRu}</b>
            </div>
          </div>
        </div>
      )}

      {vehicleImagePreview && selected && (
        <div
          className="part-preview-backdrop"
          onClick={() => setVehicleImagePreview(null)}
        >
          <div
            className="part-preview vehicle-photo-preview"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="icon-btn close"
              onClick={() => setVehicleImagePreview(null)}
            >
              <X />
            </button>
            <img
              src={`/vehicles/${encodeURIComponent(vehicleImagePreview)}?v=${encodeURIComponent(selected.updatedAt)}`}
              alt={selected.model}
            />
            <div>
              <code>{selected.plateNumber ?? "БЕЗ ГОСНОМЕРА"}</code>
              <b>{selected.model}</b>
            </div>
          </div>
        </div>
      )}

      {partToCopy && (
        <div className="modal-backdrop">
          <div className="modal copy-part-modal">
            <div className="modal-head">
              <div>
                <span className="eyebrow">СОВМЕСТИМОСТЬ ЗАПЧАСТИ</span>
                <h2>Добавить к другой машине</h2>
                <p>Исходная запись останется на текущем автомобиле.</p>
              </div>
              <button
                className="icon-btn"
                onClick={() => {
                  setCopyPartId(null);
                  setCopyTargetVehicleId("");
                }}
              >
                <X />
              </button>
            </div>
            <div className="copy-part-source">
              <span>STOCK CODE</span>
              <code className={!partToCopy.stockCode ? "missing" : undefined}>
                {partToCopy.stockCode || "STOCK CODE НЕ УКАЗАН"}
              </code>
              <b>{partToCopy.descriptionRu}</b>
            </div>
            {copyTargets.length ? (
              <label>
                Автомобиль
                <select
                  value={copyTargetVehicleId}
                  onChange={(event) =>
                    setCopyTargetVehicleId(event.target.value)
                  }
                >
                  <option value="">Выберите машину</option>
                  {copyTargets.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {vehicle.model}
                      {vehicle.plateNumber ? ` · ${vehicle.plateNumber}` : ""}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="copy-part-empty">
                Нет другой машины, куда можно добавить этот Stock Code.
              </p>
            )}
            {error && (
              <p className="catalog-error" role="alert">
                {error}
              </p>
            )}
            <div className="modal-actions">
              <button
                className="secondary"
                onClick={() => {
                  setCopyPartId(null);
                  setCopyTargetVehicleId("");
                }}
              >
                Отмена
              </button>
              <button
                className="primary"
                disabled={!copyTargetVehicleId || copyingPart}
                onClick={copyPartToVehicle}
              >
                {copyingPart ? "Добавляем…" : "Добавить к машине"}
              </button>
            </div>
          </div>
        </div>
      )}

      {vehicleFormMode && (
        <div className="modal-backdrop">
          <form
            className="modal material-form vehicle-form"
            onSubmit={saveVehicle}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <span className="eyebrow">
                  {vehicleFormMode === "edit"
                    ? "РЕДАКТИРОВАНИЕ"
                    : "НОВЫЙ ТРАНСПОРТ"}
                </span>
                <h2>
                  {vehicleFormMode === "edit"
                    ? "Изменить машину"
                    : "Добавить машину"}
                </h2>
                <p>
                  Заполните основные данные автомобиля и добавьте до трёх фото.
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setVehicleFormMode(null)}
              >
                <X />
              </button>
            </div>
            <div className="vehicle-form-content">
              <section className="vehicle-form-section">
              <div className="vehicle-form-section-title">
                <span>1</span>
                <div>
                  <b>Основные данные</b>
                  <small>Модель и идентификаторы автомобиля</small>
                </div>
              </div>
              <label>
                Модель автомобиля
                <input
                  name="model"
                  required
                  placeholder="Toyota Hiace"
                  autoFocus
                  defaultValue={
                    vehicleFormMode === "edit" ? selected?.model : ""
                  }
                />
              </label>
              <div className="form-row">
                <label>
                  Госномер
                  <input
                    name="plateNumber"
                    placeholder="123 ABC 07"
                    defaultValue={
                      vehicleFormMode === "edit"
                        ? (selected?.plateNumber ?? "")
                        : ""
                    }
                  />
                </label>
                <label>
                  VIN / номер кузова
                  <input
                    name="vinOrChassis"
                    placeholder="JT1234567890"
                    defaultValue={
                      vehicleFormMode === "edit"
                        ? (selected?.vinOrChassis ?? "")
                        : ""
                    }
                  />
                </label>
              </div>
              </section>
              <section className="vehicle-form-section">
              <div className="vehicle-form-section-title">
                <span>2</span>
                <div>
                  <b>Характеристики</b>
                  <small>Год выпуска, топливо и двигатель</small>
                </div>
              </div>
              <div className="form-row three">
                <label>
                  Год выпуска
                  <input
                    name="year"
                    type="number"
                    min="1900"
                    max={new Date().getFullYear() + 1}
                    placeholder="2018"
                    defaultValue={
                      vehicleFormMode === "edit" ? (selected?.year ?? "") : ""
                    }
                  />
                </label>
                <label>
                  Топливо
                  <select
                    name="fuelType"
                    defaultValue={
                      vehicleFormMode === "edit"
                        ? (selected?.fuelType ?? "")
                        : ""
                    }
                  >
                    <option value="">Не указано</option>
                    <option value="GASOLINE">Бензин</option>
                    <option value="DIESEL">Дизель</option>
                    <option value="HYBRID">Гибрид</option>
                    <option value="ELECTRIC">Электро</option>
                    <option value="OTHER">Другое</option>
                  </select>
                </label>
                <label>
                  Двигатель
                  <input
                    name="engine"
                    placeholder="2.8 D / 1GD-FTV"
                    defaultValue={
                      vehicleFormMode === "edit"
                        ? (selected?.engine ?? "")
                        : ""
                    }
                  />
                </label>
              </div>
              </section>
              <section className="vehicle-form-section vehicle-form-media-section">
              <div className="vehicle-form-section-title">
                <span>3</span>
                <div>
                  <b>Фото и заметка</b>
                  <small>
                    WebP из public/vehicles — по одному имени файла в поле
                  </small>
                </div>
              </div>
              <div className="vehicle-photo-fields">
                {(["imageFile", "imageFile2", "imageFile3"] as const).map(
                  (fieldName, index) => (
                    <label key={fieldName}>
                      Фото {index + 1} · WebP
                      <input
                        name={fieldName}
                        placeholder={
                          index === 0
                            ? "toyota-hiace.webp"
                            : `toyota-hiace-${index + 1}.webp`
                        }
                        defaultValue={
                          vehicleFormMode === "edit"
                            ? (selected?.[fieldName] ?? "")
                            : ""
                        }
                      />
                    </label>
                  ),
                )}
              </div>
              <label>
                Заметка
                <input
                  name="notes"
                  placeholder="Например: номера подразделений или особенности машины"
                  defaultValue={
                    vehicleFormMode === "edit" ? (selected?.notes ?? "") : ""
                  }
                />
              </label>
              </section>
              {error && (
                <p className="catalog-error" role="alert">
                  {error}
                </p>
              )}
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary"
                onClick={() => setVehicleFormMode(null)}
              >
                Отмена
              </button>
              <button type="submit" className="primary" disabled={saving}>
                {saving ? (
                  "Сохраняем…"
                ) : (
                  <>
                    {vehicleFormMode === "edit" ? <Check /> : <Plus />}
                    {vehicleFormMode === "edit"
                      ? "Сохранить изменения"
                      : "Создать карточку"}
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {partFormOpen && selected && (
        <div className="modal-backdrop">
          <form
            key={`${editingPart?.id ?? "new"}-${partTemplateId}`}
            className="modal material-form part-form"
            onSubmit={savePart}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <span className="eyebrow">{selected.model}</span>
                <h2>
                  {editingPart ? "Изменить запчасть" : "Добавить запчасть"}
                </h2>
                <p>Фото необязательно. Поддерживается WebP до 5 МБ.</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => {
                  setPartFormOpen(false);
                  setEditingPartId(null);
                  setPartTemplateId("");
                }}
              >
                <X />
              </button>
            </div>
            <div className="part-form-content">
              {!editingPart && reusableParts.length > 0 && (
                <label className="part-template-select">
                  Взять данные готовой запчасти
                  <select
                    value={partTemplateId}
                    onChange={(event) => setPartTemplateId(event.target.value)}
                  >
                    <option value="">Заполнить вручную</option>
                    {reusableParts.map(({ part, vehicleModel }) => (
                      <option key={part.id} value={part.id}>
                        {part.stockCode || "Без Stock Code"} · {part.descriptionRu}{" "}
                        · {vehicleModel}
                      </option>
                    ))}
                  </select>
                  <small>Stock Code и описания подставятся автоматически</small>
                </label>
              )}

              <section className="part-form-section part-form-main">
                <div className="part-form-section-title">
                  <span>1</span>
                  <div>
                    <strong>Основные данные</strong>
                    <small>Категория, код и понятное описание</small>
                  </div>
                </div>
                <div className="form-row part-identity-fields">
                  <label>
                    Категория
                    <select
                      name="category"
                      defaultValue={
                        editingPart?.category ?? partTemplate?.category ?? "OTHER"
                      }
                      required
                    >
                      {partCategoryOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Stock Code · необязательно
                    <input
                      name="stockCode"
                      placeholder="Если кода нет — оставьте пустым"
                      autoFocus
                      defaultValue={
                        editingPart?.stockCode ?? partTemplate?.stockCode ?? ""
                      }
                    />
                    <small>Запчасть можно сохранить без Stock Code</small>
                  </label>
                </div>
                <div className="form-row part-description-fields">
                  <label>
                    Описание на русском
                    <input
                      name="descriptionRu"
                      required
                      placeholder="Лампа головного света"
                      defaultValue={
                        editingPart?.descriptionRu ??
                        partTemplate?.descriptionRu ??
                        ""
                      }
                    />
                  </label>
                  <label>
                    Description in English
                    <input
                      name="descriptionEn"
                      placeholder="Headlight bulb"
                      defaultValue={
                        editingPart?.descriptionEn ??
                        partTemplate?.descriptionEn ??
                        ""
                      }
                    />
                  </label>
                </div>
              </section>

              <section className="part-form-section part-form-numbers">
                <div className="part-form-section-title">
                  <span>2</span>
                  <div>
                    <strong>Номера запчасти</strong>
                    <small>Оригинал и подходящие замены</small>
                  </div>
                </div>
                <div className="part-number-fields">
                  <label>
                    Оригинальный номер · OEM
                    <input
                      name="originalPartNumber"
                      placeholder="90981-13075"
                      defaultValue={
                        editingPart?.originalPartNumber ??
                        partTemplate?.originalPartNumber ??
                        ""
                      }
                    />
                    <small>Несколько номеров укажите через запятую</small>
                  </label>
                  <label>
                    Номера аналогов
                    <input
                      name="analogPartNumber"
                      placeholder="W5W-12V, 2825"
                      defaultValue={
                        editingPart?.analogPartNumber ??
                        partTemplate?.analogPartNumber ??
                        ""
                      }
                    />
                    <small>Подходящие дубликаты и замены</small>
                  </label>
                </div>
              </section>

              <section className="part-form-section part-form-photos">
                <div className="part-form-section-title">
                  <span>3</span>
                  <div>
                    <strong>Фотографии</strong>
                    <small>До трёх WebP-файлов, каждый не больше 5 МБ</small>
                  </div>
                </div>
                <div className="part-photo-fields">
                  {[1, 2, 3].map((slot) => (
                    <label className="part-image-upload" key={slot}>
                      <span>
                        <ImageIcon />
                        Фото {slot} · WebP
                      </span>
                      <input
                        name={slot === 1 ? "image" : `image${slot}`}
                        type="file"
                        accept="image/webp,.webp"
                      />
                      {editingPart && getPartImageSlots(editingPart)[slot - 1] && (
                        <small className="photo-uploaded-status">
                          <Check /> Фото загружено · новый файл заменит его
                        </small>
                      )}
                    </label>
                  ))}
                </div>
              </section>

              {error && (
                <p className="catalog-error" role="alert">
                  {error}
                </p>
              )}
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setPartFormOpen(false);
                  setEditingPartId(null);
                  setPartTemplateId("");
                }}
              >
                Отмена
              </button>
              <button type="submit" className="primary" disabled={saving}>
                {saving
                  ? "Сохраняем…"
                  : editingPart
                    ? "Сохранить изменения"
                    : "Добавить запчасть"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
