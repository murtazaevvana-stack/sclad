import "server-only";
import { Unit } from "@/lib/generated/prisma/enums";

export const consumerWarehouseCodes = ["K315", "K316", "SELLENO"] as const;
export type ConsumerWarehouseCode = (typeof consumerWarehouseCodes)[number];

const allowedCodes = new Set<string>(consumerWarehouseCodes);
const allowedUnits = new Set<string>(Object.values(Unit));

function text(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function optionalNumber(form: FormData, key: string) {
  const raw = text(form, key);
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : Number.NaN;
}

export function parseConsumerCatalogInput(form: FormData) {
  const warehouseCode = text(form, "warehouseCode").toUpperCase();
  const stockCode = text(form, "stockCode").toUpperCase();
  const descriptionRu = text(form, "descriptionRu");
  const descriptionEn = text(form, "descriptionEn") || null;
  const category = text(form, "category") || "Без категории";
  const unitValue = text(form, "unit").toUpperCase();
  const note = text(form, "note") || null;
  const minQuantity = optionalNumber(form, "minQuantity");
  const maxQuantity = optionalNumber(form, "maxQuantity");

  if (!allowedCodes.has(warehouseCode))
    return { ok: false as const, error: "Неизвестный постоянный каталог" };
  if (!stockCode || !descriptionRu)
    return {
      ok: false as const,
      error: "Заполните Stock Code и описание на русском",
    };
  if (!allowedUnits.has(unitValue))
    return { ok: false as const, error: "Выберите единицу измерения" };
  if (
    Number.isNaN(minQuantity) ||
    Number.isNaN(maxQuantity) ||
    (minQuantity !== null && minQuantity < 0) ||
    (maxQuantity !== null && maxQuantity < 0)
  ) {
    return {
      ok: false as const,
      error: "Min и Max должны быть положительными числами",
    };
  }
  if (
    minQuantity !== null &&
    maxQuantity !== null &&
    minQuantity > maxQuantity
  ) {
    return { ok: false as const, error: "Min не может быть больше Max" };
  }

  return {
    ok: true as const,
    data: {
      warehouseCode: warehouseCode as ConsumerWarehouseCode,
      stockCode,
      descriptionRu,
      descriptionEn,
      category,
      unit: unitValue as Unit,
      note,
      minQuantity,
      maxQuantity,
    },
  };
}

export function serializeCatalogMaterial(item: {
  warehouseId: string;
  materialId: string;
  note: string | null;
  minQuantity: { toString(): string } | null;
  maxQuantity: { toString(): string } | null;
  isCritical: boolean;
  updatedAt: Date;
  material: {
    stockCode: string;
    descriptionRu: string;
    descriptionEn: string | null;
    unit: Unit;
    imagePath: string | null;
    updatedAt: Date;
    category: { nameRu: string } | null;
  };
}) {
  return {
    id: item.materialId,
    stockCode: item.material.stockCode,
    descriptionRu: item.material.descriptionRu,
    descriptionEn: item.material.descriptionEn,
    category: item.material.category?.nameRu ?? "Без категории",
    unit: item.material.unit,
    hasImage: Boolean(item.material.imagePath),
    minQuantity:
      item.minQuantity === null ? null : Number(item.minQuantity.toString()),
    maxQuantity:
      item.maxQuantity === null ? null : Number(item.maxQuantity.toString()),
    isCritical: item.isCritical,
    note: item.note,
    updatedAt: (item.updatedAt > item.material.updatedAt
      ? item.updatedAt
      : item.material.updatedAt
    ).toISOString(),
  };
}
