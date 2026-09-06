import "server-only";
import { VehiclePartCategory } from "@/lib/generated/prisma/enums";

function text(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export function parseVehiclePartInput(form: FormData) {
  const stockCode = text(form, "stockCode").toUpperCase() || null;
  const categoryValue = text(form, "category").toUpperCase();
  const category = Object.values(VehiclePartCategory).includes(
    categoryValue as VehiclePartCategory,
  )
    ? (categoryValue as VehiclePartCategory)
    : null;
  const descriptionRu = text(form, "descriptionRu");
  const descriptionEn = text(form, "descriptionEn") || null;
  const originalPartNumber =
    text(form, "originalPartNumber").toUpperCase() || null;
  const analogPartNumber = text(form, "analogPartNumber").toUpperCase() || null;
  if (
    (originalPartNumber && originalPartNumber.length > 300) ||
    (analogPartNumber && analogPartNumber.length > 300)
  )
    return {
      ok: false as const,
      error: "Номера OEM и аналогов не должны превышать 300 символов",
    };
  if (stockCode && stockCode.length > 80)
    return {
      ok: false as const,
      error: "Stock Code не должен превышать 80 символов",
    };
  if (!category || !descriptionRu)
    return {
      ok: false as const,
      error: "Заполните категорию и описание на русском",
    };
  return {
    ok: true as const,
    data: {
      stockCode,
      category,
      descriptionRu,
      descriptionEn,
      originalPartNumber,
      analogPartNumber,
    },
  };
}

export function serializeVehiclePart(part: {
  id: string;
  stockCode: string | null;
  category: VehiclePartCategory;
  descriptionRu: string;
  descriptionEn: string | null;
  originalPartNumber: string | null;
  analogPartNumber: string | null;
  imagePath: string | null;
  imagePath2: string | null;
  imagePath3: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  const imageVersions = [part.imagePath, part.imagePath2, part.imagePath3].map(
    (path) => path?.split("/").at(-1) ?? null,
  ) as [string | null, string | null, string | null];

  return {
    id: part.id,
    stockCode: part.stockCode,
    category: part.category,
    descriptionRu: part.descriptionRu,
    descriptionEn: part.descriptionEn,
    originalPartNumber: part.originalPartNumber,
    analogPartNumber: part.analogPartNumber,
    hasImage: Boolean(part.imagePath || part.imagePath2 || part.imagePath3),
    imageSlots: [
      Boolean(part.imagePath),
      Boolean(part.imagePath2),
      Boolean(part.imagePath3),
    ] as [boolean, boolean, boolean],
    imageVersions,
    createdAt: part.createdAt.toISOString(),
    updatedAt: part.updatedAt.toISOString(),
  };
}
