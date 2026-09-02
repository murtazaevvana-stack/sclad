import "server-only";
import { VehiclePartCategory } from "@/lib/generated/prisma/enums";

function text(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export function parseVehiclePartInput(form: FormData) {
  const stockCode = text(form, "stockCode").toUpperCase();
  const categoryValue = text(form, "category").toUpperCase();
  const category = Object.values(VehiclePartCategory).includes(
    categoryValue as VehiclePartCategory,
  )
    ? (categoryValue as VehiclePartCategory)
    : null;
  const descriptionRu = text(form, "descriptionRu");
  const descriptionEn = text(form, "descriptionEn") || null;
  if (!stockCode || !category || !descriptionRu)
    return {
      ok: false as const,
      error: "Заполните Stock Code, категорию и описание на русском",
    };
  return {
    ok: true as const,
    data: { stockCode, category, descriptionRu, descriptionEn },
  };
}

export function serializeVehiclePart(part: {
  id: string;
  stockCode: string;
  category: VehiclePartCategory;
  descriptionRu: string;
  descriptionEn: string | null;
  imagePath: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: part.id,
    stockCode: part.stockCode,
    category: part.category,
    descriptionRu: part.descriptionRu,
    descriptionEn: part.descriptionEn,
    hasImage: Boolean(part.imagePath),
    createdAt: part.createdAt.toISOString(),
    updatedAt: part.updatedAt.toISOString(),
  };
}
