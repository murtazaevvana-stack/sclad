import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { auth } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { Unit } from "@/lib/generated/prisma/enums";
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
  if (form.get("catalogOnly") === "true") {
    const warehouseCode = String(form.get("warehouseCode") ?? "").trim().toUpperCase();
    const code = String(form.get("code") ?? "").trim().toUpperCase();
    const name = String(form.get("name") ?? "").trim();
    const descriptionEn = String(form.get("descriptionEn") ?? "").trim() || null;
    const categoryName = String(form.get("category") ?? "").trim();
    const unit = String(form.get("unit") ?? "EA").trim().toUpperCase();
    if (!allowedWarehouses.has(warehouseCode) || !code || !name || !categoryName || !Object.values(Unit).includes(unit as Unit)) {
      return NextResponse.json({ error: "Проверьте склад, Stock Code, описание и категорию" }, { status: 400 });
    }
    try {
      const material = await prisma.$transaction(async (tx) => {
        const warehouse = await tx.warehouse.upsert({
          where: { code: warehouseCode },
          update: { kind: "STORAGE", isActive: true },
          create: { code: warehouseCode, name: `Склад ${warehouseCode}`, kind: "STORAGE" },
        });
        const category = await tx.materialCategory.upsert({
          where: { nameRu: categoryName },
          update: {},
          create: { nameRu: categoryName },
        });
        const savedMaterial = await tx.material.upsert({
          where: { stockCode: code },
          update: { descriptionRu: name, descriptionEn, categoryId: category.id, unit: unit as Unit, isActive: true },
          create: { stockCode: code, descriptionRu: name, descriptionEn, categoryId: category.id, unit: unit as Unit },
          include: { category: true },
        });
        await tx.warehouseMaterial.upsert({
          where: { warehouseId_materialId: { warehouseId: warehouse.id, materialId: savedMaterial.id } },
          update: { isCatalogOnly: true },
          create: { warehouseId: warehouse.id, materialId: savedMaterial.id, isCatalogOnly: true },
        });
        return savedMaterial;
      });
      for (const warehouse of storageWarehouseCodes) revalidateTag(inventoryCacheTag(warehouse), { expire: 0 });
      for (const code of consumerWarehouseCodes) revalidateTag(consumerCatalogCacheTag(code), { expire: 0 });
      return NextResponse.json({
        id: material.id, materialId: material.id, code: material.stockCode, name: material.descriptionRu,
        descriptionEn: material.descriptionEn, category: material.category?.nameRu ?? "Без категории",
        location: "", qty: 0, unit: material.unit, expiry: "", batch: "", hasImage: false,
        imageSlots: [false, false, false], updatedAt: material.updatedAt.toISOString(), isCatalogOnly: true,
      }, { status: 201 });
    } catch {
      return NextResponse.json({ error: "Не удалось сохранить карточку материала" }, { status: 500 });
    }
  }

  const parsed = parseInventoryInput(Object.fromEntries(form));
  if (!parsed.ok)
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  const input = parsed.data;
  const imageValue = form.get("image");
  const imageValue2 = form.get("image2");
  const imageValue3 = form.get("image3");
  const checkedImage = await validateCatalogImage(
    imageValue instanceof File ? imageValue : null,
  );
  const checkedImage2 = await validateCatalogImage(
    imageValue2 instanceof File ? imageValue2 : null,
  );
  const checkedImage3 = await validateCatalogImage(
    imageValue3 instanceof File ? imageValue3 : null,
  );
  if (!checkedImage.ok)
    return NextResponse.json({ error: checkedImage.error }, { status: 400 });
  if (!checkedImage2.ok)
    return NextResponse.json({ error: checkedImage2.error }, { status: 400 });
  if (!checkedImage3.ok)
    return NextResponse.json({ error: checkedImage3.error }, { status: 400 });
  const existingMaterial = await prisma.material.findUnique({
    where: { stockCode: input.code },
    select: { imagePath: true, imagePath2: true, imagePath3: true },
  });
  let uploadedPath: string | null = null;
  let uploadedPath2: string | null = null;
  let uploadedPath3: string | null = null;

  try {
    if (checkedImage.file)
      uploadedPath = (await uploadCatalogImage(checkedImage.file, input.code))
        .pathname;
    if (checkedImage2.file)
      uploadedPath2 = (await uploadCatalogImage(checkedImage2.file, input.code))
        .pathname;
    if (checkedImage3.file)
      uploadedPath3 = (await uploadCatalogImage(checkedImage3.file, input.code))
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
          ...(uploadedPath2 ? { imagePath2: uploadedPath2 } : {}),
          ...(uploadedPath3 ? { imagePath3: uploadedPath3 } : {}),
        },
        create: {
          stockCode: input.code,
          descriptionRu: input.name,
          descriptionEn: input.descriptionEn,
          unit: input.unit,
          categoryId: category.id,
          imagePath: uploadedPath,
          imagePath2: uploadedPath2,
          imagePath3: uploadedPath3,
        },
      });

      await tx.warehouseMaterial.upsert({
        where: { warehouseId_materialId: { warehouseId: warehouse.id, materialId: material.id } },
        update: { isCatalogOnly: false },
        create: { warehouseId: warehouse.id, materialId: material.id, isCatalogOnly: false },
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
    if (
      uploadedPath2 &&
      existingMaterial?.imagePath2 &&
      existingMaterial.imagePath2 !== uploadedPath2
    )
      await removeCatalogImage(existingMaterial.imagePath2);
    if (
      uploadedPath3 &&
      existingMaterial?.imagePath3 &&
      existingMaterial.imagePath3 !== uploadedPath3
    )
      await removeCatalogImage(existingMaterial.imagePath3);
    for (const code of storageWarehouseCodes)
      revalidateTag(inventoryCacheTag(code), { expire: 0 });
    revalidateTag(catalogImageCacheTag(created.materialId), { expire: 0 });
    for (const code of consumerWarehouseCodes)
      revalidateTag(consumerCatalogCacheTag(code), { expire: 0 });
    return NextResponse.json(serializeInventoryBatch(created), { status: 201 });
  } catch (error) {
    if (uploadedPath) await removeCatalogImage(uploadedPath);
    if (uploadedPath2) await removeCatalogImage(uploadedPath2);
    if (uploadedPath3) await removeCatalogImage(uploadedPath3);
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
