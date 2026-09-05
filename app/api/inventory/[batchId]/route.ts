import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { auth } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import {
  catalogImageCacheTag,
  consumerCatalogCacheTag,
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

type RouteContext = { params: Promise<{ batchId: string }> };

async function isAuthorized() {
  const { data: session } = await auth.getSession();
  return Boolean(session?.user);
}

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { batchId } = await params;
  const form = await request.formData();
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

  const existing = await prisma.inventoryBatch.findFirst({
    where: {
      id: batchId,
      archivedAt: null,
      storageWarehouse: { code: input.warehouseCode },
    },
    include: { material: true },
  });
  if (!existing)
    return NextResponse.json({ error: "Batch не найден" }, { status: 404 });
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
    const updated = await prisma.$transaction(async (tx) => {
      const category = await tx.materialCategory.upsert({
        where: { nameRu: input.category },
        update: {},
        create: { nameRu: input.category },
      });
      await tx.material.update({
        where: { id: existing.materialId },
        data: {
          stockCode: input.code,
          descriptionRu: input.name,
          descriptionEn: input.descriptionEn,
          unit: input.unit,
          categoryId: category.id,
          ...(uploadedPath ? { imagePath: uploadedPath } : {}),
          ...(uploadedPath2 ? { imagePath2: uploadedPath2 } : {}),
          ...(uploadedPath3 ? { imagePath3: uploadedPath3 } : {}),
        },
      });

      const previousQuantity = Number(existing.currentQuantity.toString());
      const quantityChanged = previousQuantity !== input.quantity;
      const batch = await tx.inventoryBatch.update({
        where: { id: batchId },
        data: {
          batch: input.batch,
          location: input.location,
          currentQuantity: input.quantity,
          expiryDate: input.expiryDate,
          ...(quantityChanged
            ? {
                movements: {
                  create: {
                    type: "ADJUSTMENT",
                    quantity: input.quantity - previousQuantity,
                    balanceAfter: input.quantity,
                  },
                },
              }
            : {}),
        },
        include: { material: { include: { category: true } } },
      });
      return batch;
    });

    if (
      uploadedPath &&
      existing.material.imagePath &&
      existing.material.imagePath !== uploadedPath
    ) {
      await removeCatalogImage(existing.material.imagePath);
    }
    if (
      uploadedPath2 &&
      existing.material.imagePath2 &&
      existing.material.imagePath2 !== uploadedPath2
    )
      await removeCatalogImage(existing.material.imagePath2);
    if (
      uploadedPath3 &&
      existing.material.imagePath3 &&
      existing.material.imagePath3 !== uploadedPath3
    )
      await removeCatalogImage(existing.material.imagePath3);
    for (const code of storageWarehouseCodes)
      revalidateTag(inventoryCacheTag(code), { expire: 0 });
    for (const code of consumerWarehouseCodes)
      revalidateTag(consumerCatalogCacheTag(code), { expire: 0 });
    revalidateTag(catalogImageCacheTag(existing.materialId), { expire: 0 });
    return NextResponse.json(serializeInventoryBatch(updated));
  } catch (error) {
    if (uploadedPath) await removeCatalogImage(uploadedPath);
    if (uploadedPath2) await removeCatalogImage(uploadedPath2);
    if (uploadedPath3) await removeCatalogImage(uploadedPath3);
    const blobError = getBlobUploadError(error);
    if (blobError)
      return NextResponse.json({ error: blobError }, { status: 503 });
    if ((error as { code?: string }).code === "P2002") {
      return NextResponse.json(
        { error: "Stock Code или Batch конфликтует с существующей записью" },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "Не удалось обновить Batch" },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { batchId } = await params;
  const archived = await prisma.inventoryBatch.updateMany({
    where: { id: batchId, archivedAt: null },
    data: { archivedAt: new Date() },
  });
  if (archived.count === 0)
    return NextResponse.json({ error: "Batch не найден" }, { status: 404 });
  revalidateTag(inventoryCacheTag("K301"), { expire: 0 });
  revalidateTag(inventoryCacheTag("K411"), { expire: 0 });
  return new NextResponse(null, { status: 204 });
}
