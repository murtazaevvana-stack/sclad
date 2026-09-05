import "server-only";
import { Unit } from "@/lib/generated/prisma/enums";

export const storageWarehouseCodes = ["K301", "K411"] as const;
export type StorageWarehouseCode = (typeof storageWarehouseCodes)[number];

const allowedWarehouses = new Set<string>(storageWarehouseCodes);
const allowedUnits = new Set<string>(Object.values(Unit));

export type InventoryInput = {
  warehouseCode: StorageWarehouseCode;
  code: string;
  name: string;
  descriptionEn: string | null;
  category: string;
  location: string;
  quantity: number;
  unit: Unit;
  expiryDate: Date;
  batch: string;
};

type ParseResult =
  { ok: true; data: InventoryInput } | { ok: false; error: string };

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export function parseInventoryInput(value: unknown): ParseResult {
  if (!value || typeof value !== "object")
    return { ok: false, error: "Некорректные данные" };
  const body = value as Record<string, unknown>;
  const warehouseCode = text(body.warehouseCode).toUpperCase();
  const code = text(body.code).toUpperCase();
  const name = text(body.name);
  const descriptionEn = text(body.descriptionEn) || null;
  const category = text(body.category);
  const location = text(body.location);
  const batch = text(body.batch).toUpperCase();
  const unit = text(body.unit).toUpperCase();
  const quantity = Number(body.quantity);
  const expiry = text(body.expiry);
  const expiryDate = /^\d{4}-\d{2}-\d{2}$/.test(expiry)
    ? new Date(`${expiry}T00:00:00.000Z`)
    : new Date(Number.NaN);

  if (!allowedWarehouses.has(warehouseCode))
    return { ok: false, error: "Доступны только склады K301 и K411" };
  if (!code || !name || !category || !location || !batch)
    return { ok: false, error: "Заполните обязательные поля" };
  if (!allowedUnits.has(unit))
    return { ok: false, error: "Выберите правильную единицу измерения" };
  if (!Number.isFinite(quantity) || quantity < 0)
    return { ok: false, error: "Количество не может быть отрицательным" };
  if (Number.isNaN(expiryDate.getTime()))
    return { ok: false, error: "Проверьте срок годности" };

  return {
    ok: true,
    data: {
      warehouseCode: warehouseCode as StorageWarehouseCode,
      code,
      name,
      descriptionEn,
      category,
      location,
      batch,
      unit: unit as Unit,
      quantity,
      expiryDate,
    },
  };
}

type BatchWithMaterial = {
  id: string;
  batch: string;
  location: string;
  currentQuantity: { toString(): string };
  expiryDate: Date;
  material: {
    id: string;
    stockCode: string;
    descriptionRu: string;
    descriptionEn: string | null;
    unit: Unit;
    imagePath: string | null;
    imagePath2: string | null;
    imagePath3: string | null;
    updatedAt: Date;
    category: { nameRu: string } | null;
  };
};

export function serializeInventoryBatch(record: BatchWithMaterial) {
  return {
    id: record.id,
    materialId: record.material.id,
    code: record.material.stockCode,
    name: record.material.descriptionRu,
    descriptionEn: record.material.descriptionEn,
    category: record.material.category?.nameRu ?? "Без категории",
    location: record.location,
    qty: Number(record.currentQuantity.toString()),
    unit: record.material.unit,
    expiry: record.expiryDate.toISOString().slice(0, 10),
    batch: record.batch,
    hasImage: Boolean(
      record.material.imagePath ||
      record.material.imagePath2 ||
      record.material.imagePath3,
    ),
    imageSlots: [
      Boolean(record.material.imagePath),
      Boolean(record.material.imagePath2),
      Boolean(record.material.imagePath3),
    ] as [boolean, boolean, boolean],
    updatedAt: record.material.updatedAt.toISOString(),
  };
}
