import "server-only";
import { copy, del, put } from "@vercel/blob";
import { validateCatalogImage } from "@/lib/catalog-image";

export const validatePartImage = validateCatalogImage;

function imageFolder(stockCode: string | null) {
  return stockCode || "without-stock-code";
}

export async function uploadPartImage(file: File, stockCode: string | null) {
  return put(`vehicle-parts/${imageFolder(stockCode)}/${crypto.randomUUID()}.webp`, file, {
    access: "private",
    contentType: "image/webp",
    addRandomSuffix: false,
    cacheControlMaxAge: 60 * 60 * 24 * 30,
  });
}

export async function removePartImage(path: string | null | undefined) {
  if (path) await del(path).catch(() => undefined);
}

export async function copyPartImage(path: string, stockCode: string | null) {
  return copy(path, `vehicle-parts/${imageFolder(stockCode)}/${crypto.randomUUID()}.webp`, {
    access: "private",
    contentType: "image/webp",
    addRandomSuffix: false,
    cacheControlMaxAge: 60 * 60 * 24 * 30,
  });
}
