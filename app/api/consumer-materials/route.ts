import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { auth } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import {
  consumerWarehouseCodes,
  parseConsumerCatalogInput,
  serializeCatalogMaterial,
} from "@/lib/consumer-catalog";
import {
  consumerCatalogCacheTag,
  catalogImageCacheTag,
  getCachedConsumerCatalog,
} from "@/lib/cached-data";
import {
  getBlobUploadError,
  removeCatalogImage,
  uploadCatalogImage,
  validateCatalogImage,
} from "@/lib/catalog-image";

const allowedCodes = new Set<string>(consumerWarehouseCodes);

async function isAuthorized() {
  const { data: session } = await auth.getSession();
  return Boolean(session?.user);
}

function invalidateCatalogs(materialId: string) {
  for (const code of consumerWarehouseCodes)
    revalidateTag(consumerCatalogCacheTag(code), { expire: 0 });
  revalidateTag(catalogImageCacheTag(materialId), { expire: 0 });
}

export async function GET(request: Request) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const warehouseCode =
    new URL(request.url).searchParams.get("warehouse")?.toUpperCase() ?? "";
  if (!allowedCodes.has(warehouseCode))
    return NextResponse.json(
      { error: "Неизвестный постоянный каталог" },
      { status: 400 },
    );
  return NextResponse.json(await getCachedConsumerCatalog(warehouseCode));
}

export async function POST(request: Request) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const form = await request.formData();
  const parsed = parseConsumerCatalogInput(form);
  if (!parsed.ok)
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  const imageValue = form.get("image");
  const checkedImage = await validateCatalogImage(
    imageValue instanceof File ? imageValue : null,
  );
  if (!checkedImage.ok)
    return NextResponse.json({ error: checkedImage.error }, { status: 400 });
  const input = parsed.data;
  const existing = await prisma.material.findUnique({
    where: { stockCode: input.stockCode },
    select: { imagePath: true },
  });
  let uploadedPath: string | null = null;

  try {
    if (checkedImage.file)
      uploadedPath = (
        await uploadCatalogImage(checkedImage.file, input.stockCode)
      ).pathname;
    const item = await prisma.$transaction(async (tx) => {
      const warehouse = await tx.warehouse.upsert({
        where: { code: input.warehouseCode },
        update: {
          name:
            input.warehouseCode === "SELLENO"
              ? "Selleno"
              : `Склад ${input.warehouseCode}`,
          kind: "CONSUMER",
          isActive: true,
        },
        create: {
          code: input.warehouseCode,
          name:
            input.warehouseCode === "SELLENO"
              ? "Selleno"
              : `Склад ${input.warehouseCode}`,
          kind: "CONSUMER",
        },
      });
      const category = await tx.materialCategory.upsert({
        where: { nameRu: input.category },
        update: {},
        create: { nameRu: input.category },
      });
      const material = await tx.material.upsert({
        where: { stockCode: input.stockCode },
        update: {
          descriptionRu: input.descriptionRu,
          descriptionEn: input.descriptionEn,
          unit: input.unit,
          categoryId: category.id,
          isActive: true,
          ...(uploadedPath ? { imagePath: uploadedPath } : {}),
        },
        create: {
          stockCode: input.stockCode,
          descriptionRu: input.descriptionRu,
          descriptionEn: input.descriptionEn,
          unit: input.unit,
          categoryId: category.id,
          imagePath: uploadedPath,
        },
      });
      return tx.warehouseMaterial.create({
        data: {
          warehouseId: warehouse.id,
          materialId: material.id,
          minQuantity: input.minQuantity,
          maxQuantity: input.maxQuantity,
          note: input.note,
        },
        include: { material: { include: { category: true } } },
      });
    });
    if (
      uploadedPath &&
      existing?.imagePath &&
      existing.imagePath !== uploadedPath
    )
      await removeCatalogImage(existing.imagePath);
    invalidateCatalogs(item.materialId);
    return NextResponse.json(serializeCatalogMaterial(item), { status: 201 });
  } catch (error) {
    if (uploadedPath) await removeCatalogImage(uploadedPath);
    const blobError = getBlobUploadError(error);
    if (blobError)
      return NextResponse.json({ error: blobError }, { status: 503 });
    if ((error as { code?: string }).code === "P2002")
      return NextResponse.json(
        { error: "Этот Stock Code уже добавлен в выбранный каталог" },
        { status: 409 },
      );
    return NextResponse.json(
      { error: "Не удалось сохранить материал" },
      { status: 500 },
    );
  }
}
