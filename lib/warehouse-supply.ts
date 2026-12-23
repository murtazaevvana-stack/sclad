import "server-only";
import { Unit } from "@/lib/generated/prisma/enums";

export type WarehouseSupplyInput = {
  code: string | null;
  name: string;
  category: string | null;
  quantity: string;
  unit: Unit;
  minQuantity: string | null;
  maxQuantity: string | null;
  location: string | null;
  note: string | null;
};

function text(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

function quantityText(value: string) {
  if (!/^\d{1,11}(?:\.\d{1,3})?$/.test(value)) return null;
  return value;
}

export function parseWarehouseSupplyInput(form: FormData) {
  const code = text(form, "code").toUpperCase() || null;
  const name = text(form, "name");
  const category = text(form, "category") || null;
  const quantity = quantityText(text(form, "quantity"));
  const unit = text(form, "unit").toUpperCase();
  const minRaw = text(form, "minQuantity");
  const maxRaw = text(form, "maxQuantity");
  const minQuantity = minRaw ? quantityText(minRaw) : null;
  const maxQuantity = maxRaw ? quantityText(maxRaw) : null;
  const location = text(form, "location") || null;
  const note = text(form, "note") || null;

  if (!name || quantity === null || !Object.values(Unit).includes(unit as Unit)) {
    return {
      ok: false as const,
      error: "Укажите название, количество и единицу измерения.",
    };
  }
  if ((minRaw && minQuantity === null) || (maxRaw && maxQuantity === null)) {
    return {
      ok: false as const,
      error: "Количество и пороги должны быть неотрицательными числами (до 3 знаков после запятой).",
    };
  }
  if (minQuantity && maxQuantity && Number(minQuantity) > Number(maxQuantity)) {
    return {
      ok: false as const,
      error: "Минимум не может быть больше максимума.",
    };
  }
  if (
    (code?.length ?? 0) > 80 || name.length > 180 ||
    (category?.length ?? 0) > 80 || (location?.length ?? 0) > 140 ||
    (note?.length ?? 0) > 500
  ) {
    return { ok: false as const, error: "Проверьте длину введённых данных." };
  }

  return {
    ok: true as const,
    data: {
      code,
      name,
      category,
      quantity,
      unit: unit as Unit,
      minQuantity,
      maxQuantity,
      location,
      note,
    } satisfies WarehouseSupplyInput,
  };
}

export function serializeWarehouseSupply(item: {
  id: string;
  code: string | null;
  name: string;
  category: string | null;
  quantity: { toString(): string };
  unit: Unit;
  minQuantity: { toString(): string } | null;
  maxQuantity: { toString(): string } | null;
  location: string | null;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    ...item,
    quantity: Number(item.quantity.toString()),
    minQuantity: item.minQuantity ? Number(item.minQuantity.toString()) : null,
    maxQuantity: item.maxQuantity ? Number(item.maxQuantity.toString()) : null,
    updatedAt: item.updatedAt.toISOString(),
  };
}
