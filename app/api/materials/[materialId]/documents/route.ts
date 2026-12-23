import { del, put } from "@vercel/blob";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { getCachedMaterialDocuments, materialDocumentsCacheTag } from "@/lib/cached-data";
import { MaterialDocumentType } from "@/lib/generated/prisma/enums";
import { prisma } from "@/lib/prisma";

type Context = { params: Promise<{ materialId: string }> };
const maxBytes = 15 * 1024 * 1024;
const documentTypes = new Set<string>(Object.values(MaterialDocumentType));
const allowedTypes = new Map([
  ["application/pdf", [0x25, 0x50, 0x44, 0x46, 0x2d]],
  ["image/jpeg", [0xff, 0xd8, 0xff]],
  ["image/png", [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  ["image/webp", [0x52, 0x49, 0x46, 0x46]],
]);

async function authorized() {
  const { data } = await auth.getSession();
  return Boolean(data?.user);
}

function cleanFileName(name: string) {
  return name.replace(/[\\/]/g, "-").replace(/[^\p{L}\p{N}._ -]+/gu, "-").replace(/\s+/g, " ").slice(0, 150);
}

export async function GET(request: Request, { params }: Context) {
  if (!(await authorized())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { materialId } = await params;
  const batchId = new URL(request.url).searchParams.get("batchId") ?? undefined;
  const documents = await getCachedMaterialDocuments(materialId, batchId);
  if (!documents) return NextResponse.json({ error: "Материал не найден" }, { status: 404 });
  return NextResponse.json(documents);
}

export async function POST(request: Request, { params }: Context) {
  if (!(await authorized())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { materialId } = await params;
  const form = await request.formData();
  const file = form.get("file");
  const type = String(form.get("type") ?? "");
  const titleInput = String(form.get("title") ?? "").trim();
  const batchId = String(form.get("batchId") ?? "").trim() || null;

  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "Выберите PDF или фото" }, { status: 400 });
  if (file.size > maxBytes) return NextResponse.json({ error: "Размер файла не должен превышать 15 MB" }, { status: 400 });
  if (!documentTypes.has(type)) return NextResponse.json({ error: "Выберите тип документа" }, { status: 400 });
  const signature = allowedTypes.get(file.type);
  if (!signature) return NextResponse.json({ error: "Поддерживаются PDF, JPG, PNG и WebP" }, { status: 400 });
  const header = new Uint8Array(await file.slice(0, signature.length).arrayBuffer());
  if (!signature.every((value, index) => header[index] === value)) return NextResponse.json({ error: "Содержимое файла не соответствует его типу" }, { status: 400 });
  if (file.type === "image/webp") {
    const webp = new TextDecoder().decode(await file.slice(8, 12).arrayBuffer());
    if (webp !== "WEBP") return NextResponse.json({ error: "Файл WebP повреждён" }, { status: 400 });
  }

  const material = await prisma.material.findUnique({ where: { id: materialId }, select: { id: true, stockCode: true } });
  if (!material) return NextResponse.json({ error: "Материал не найден" }, { status: 404 });
  if (batchId) {
    const batch = await prisma.inventoryBatch.findFirst({ where: { id: batchId, materialId, archivedAt: null }, select: { id: true } });
    if (!batch) return NextResponse.json({ error: "Batch не найден" }, { status: 404 });
  }

  const originalName = cleanFileName(file.name) || "document";
  const title = (titleInput || originalName.replace(/\.[^.]+$/, "")).slice(0, 180);
  const pathname = `inventory/${material.stockCode}/${crypto.randomUUID()}-${originalName}`;
  let blobUrl: string | null = null;
  try {
    const blob = await put(pathname, file, { access: "private", contentType: file.type, addRandomSuffix: false, cacheControlMaxAge: 60 * 60 * 24 * 30 });
    blobUrl = blob.url;
    const document = await prisma.materialDocument.create({
      data: { materialId, batchId, type: type as MaterialDocumentType, title, originalName, contentType: file.type, blobPath: blob.pathname, sizeBytes: file.size },
    });
    revalidateTag(materialDocumentsCacheTag(materialId), { expire: 0 });
    return NextResponse.json({ id: document.id, type: document.type, title: document.title, originalName: document.originalName, contentType: document.contentType, sizeBytes: document.sizeBytes, scope: batchId ? "BATCH" : "MATERIAL", createdAt: document.createdAt.toISOString() }, { status: 201 });
  } catch {
    if (blobUrl) await del(blobUrl).catch(() => undefined);
    return NextResponse.json({ error: "Не удалось сохранить документ" }, { status: 500 });
  }
}
