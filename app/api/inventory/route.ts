import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { auth } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import {
  catalogImageCacheTag,
  consumerCatalogCacheTag,
  getCachedInventory,
  inventoryCacheTag,
} from "@/lib/cached-data";
import {
  parseInventoryInput,
  serializeInventoryBatch,
  storageWarehouseCodes,
} from "@/lib/inventory";
import { consumerWarehouseCodes } from "@/lib/consumer-catalog";
import {
  getBlobUploadError,
  removeCatalogImage,
  uploadCatalogImage,
  validateCatalogImage,
} from "@/lib/catalog-image";

const allowedWarehouses = new Set<string>(storageWarehouseCodes);

async function isAuthorized() {
  const { data: session } = await auth.getSession();
  return Boolean(session?.user);
}

export async function GET(request: Request) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const warehouseCode =
    new URL(request.url).searchParams.get("warehouse")?.toUpperCase() ?? "";
  if (!allowedWarehouses.has(warehouseCode)) {
    return NextResponse.json(
      { error: "Доступны только склады K301 и K411" },
      { status: 400 },
    );
  }

  return NextResponse.json(await getCachedInventory(warehouseCode));
}

export async function POST(request: Request) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const form = await request.formData();
  const parsed = parseInventoryInput(Object.fromEntries(form));
  if (!parsed.ok)
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  const input = parsed.data;
  const imageValue = form.get("image");
  const checkedImage = await validateCatalogImage(
    imageValue instanceof File ? imageValue : null,
  );
  if (!checkedImage.ok)
    return NextResponse.json({ error: checkedImage.error }, { status: 400 });
  const existingMaterial = await prisma.material.findUnique({
    where: { stockCode: input.code },
    select: { imagePath: true },
  });
  let uploadedPath: string | null = null;

  try {
    if (checkedImage.file)
      uploadedPath = (await uploadCatalogImage(checkedImage.file, input.code))
        .pathname;
    const created = await prisma.$transaction(async (tx) => {
      const warehouse = await tx.warehouse.upsert({
        where: { code: input.warehouseCode },
        update: { kind: "STORAGE", isActive: true },
        create: {
          code: input.warehouseCode,
          name: `Склад ${input.warehouseCode}`,
          kind: "STORAGE",
        },
      });
      const category = await tx.materialCategory.upsert({
        where: { nameRu: input.category },
        update: {},
        create: { nameRu: input.category },
      });
      const material = await tx.material.upsert({
        where: { stockCode: input.code },
        update: {
          descriptionRu: input.name,
          descriptionEn: input.descriptionEn,
          unit: input.unit,
          categoryId: category.id,
          isActive: true,
          ...(uploadedPath ? { imagePath: uploadedPath } : {}),
        },
        create: {
          stockCode: input.code,
          descriptionRu: input.name,
          descriptionEn: input.descriptionEn,
          unit: input.unit,
          categoryId: category.id,
          imagePath: uploadedPath,
        },
      });

      return tx.inventoryBatch.create({
        data: {
          materialId: material.id,
          storageWarehouseId: warehouse.id,
          batch: input.batch,
          location: input.location,
          initialQuantity: input.quantity,
          currentQuantity: input.quantity,
          expiryDate: input.expiryDate,
          movements: {
            create: {
              type: "RECEIPT",
              quantity: input.quantity,
              balanceAfter: input.quantity,
            },
          },
        },
        include: { material: { include: { category: true } } },
      });
    });

    if (
      uploadedPath &&
      existingMaterial?.imagePath &&
      existingMaterial.imagePath !== uploadedPath
    ) {
      await removeCatalogImage(existingMaterial.imagePath);
    }
    for (const code of storageWarehouseCodes)
      revalidateTag(inventoryCacheTag(code), { expire: 0 });
    revalidateTag(catalogImageCacheTag(created.materialId), { expire: 0 });
    for (const code of consumerWarehouseCodes)
      revalidateTag(consumerCatalogCacheTag(code), { expire: 0 });
    return NextResponse.json(serializeInventoryBatch(created), { status: 201 });
  } catch (error) {
    if (uploadedPath) await removeCatalogImage(uploadedPath);
    const blobError = getBlobUploadError(error);
    if (blobError)
      return NextResponse.json({ error: blobError }, { status: 503 });
    if ((error as { code?: string }).code === "P2002") {
      return NextResponse.json(
        {
          error:
            "Такой Batch уже существует для этого Stock Code на выбранном складе",
        },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "Не удалось сохранить Batch" },
      { status: 500 },
    );
  }
}
