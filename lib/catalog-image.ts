import "server-only";
import { del, put } from "@vercel/blob";

const maxImageBytes = 5 * 1024 * 1024;

export function getBlobUploadError(error: unknown) {
  const details = error as { name?: string; message?: string };
  const message = details.message ?? "";
  if (
    details.name === "BlobOidcEnvironmentNotAllowedError" ||
    message.includes('not for the "development" environment')
  ) {
    return "Для локальной загрузки фото включите Development в настройках подключения Private Blob на Vercel, затем перезапустите сайт.";
  }
  if (
    message.includes("No blob credentials found") ||
    message.includes("No read-write token found")
  ) {
    return "Private Blob не получил ключ доступа. Проверьте подключение Blob к окружению сайта и сделайте новый Deployment.";
  }
  return null;
}

export async function validateCatalogImage(file: File | null) {
  if (!file || file.size === 0) return { ok: true as const, file: null };
  if (file.size > maxImageBytes)
    return { ok: false as const, error: "Фото не должно превышать 5 MB" };
  if (
    !file.name.toLowerCase().endsWith(".webp") ||
    file.type !== "image/webp"
  ) {
    return { ok: false as const, error: "Для фото используйте WebP" };
  }
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const riff = new TextDecoder().decode(bytes.slice(0, 4));
  const webp = new TextDecoder().decode(bytes.slice(8, 12));
  if (riff !== "RIFF" || webp !== "WEBP")
    return { ok: false as const, error: "Файл не является корректным WebP" };
  if (!process.env.VERCEL_OIDC_TOKEN && !process.env.BLOB_READ_WRITE_TOKEN) {
    const isVercel = Boolean(process.env.VERCEL);
    return {
      ok: false as const,
      error: isVercel
        ? "Private Blob не получил ключ доступа. В Vercel включите OIDC для проекта и сделайте новый Production Deployment."
        : "На localhost нет доступа к Private Blob. Выполните `vercel link`, затем `vercel env pull .env.local` и перезапустите dev-сервер.",
    };
  }
  return { ok: true as const, file };
}

export async function uploadCatalogImage(file: File, stockCode: string) {
  return put(`catalog/${stockCode}/${crypto.randomUUID()}.webp`, file, {
    access: "private",
    contentType: "image/webp",
    addRandomSuffix: false,
    cacheControlMaxAge: 60 * 60 * 24 * 30,
  });
}

export async function removeCatalogImage(path: string | null | undefined) {
  if (path) await del(path).catch(() => undefined);
}
