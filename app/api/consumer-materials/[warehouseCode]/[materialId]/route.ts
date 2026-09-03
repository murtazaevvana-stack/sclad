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
  catalogImageCacheTag,
  consumerCatalogCacheTag,
} from "@/lib/cached-data";
import {
  getBlobUploadError,
  removeCatalogImage,
  uploadCatalogImage,
  validateCatalogImage,
} from "@/lib/catalog-image";

type RouteContext = {
  params: Promise<{ warehouseCode: string; materialId: string }>;
};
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

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const route = await params;
  const warehouseCode = route.warehouseCode.toUpperCase();
  if (!allowedCodes.has(warehouseCode))
    return NextResponse.json({ error: "Неизвестный каталог" }, { status: 400 });
  const form = await request.formData();
  form.set("warehouseCode", warehouseCode);
  const parsed = parseConsumerCatalogInput(form);
  if (!parsed.ok)
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  const imageValue = form.get("image");
  const checkedImage = await validateCatalogImage(
    imageValue instanceof File ? imageValue : null,
  );
  if (!checkedImage.ok)
    return NextResponse.json({ error: checkedImage.error }, { status: 400 });

  const current = await prisma.warehouseMaterial.findFirst({
    where: { materialId: route.materialId, warehouse: { code: warehouseCode } },
    include: { material: true, warehouse: true },
  });
  if (!current)
    return NextResponse.json({ error: "Материал не найден" }, { status: 404 });
  let uploadedPath: string | null = null;

  try {
    if (checkedImage.file)
      uploadedPath = (
        await uploadCatalogImage(checkedImage.file, parsed.data.stockCode)
      ).pathname;
    const item = await prisma.$transaction(async (tx) => {
      const category = await tx.materialCategory.upsert({
        where: { nameRu: parsed.data.category },
        update: {},
        create: { nameRu: parsed.data.category },
      });
      await tx.material.update({
        where: { id: route.materialId },
        data: {
          stockCode: parsed.data.stockCode,
          descriptionRu: parsed.data.descriptionRu,
          descriptionEn: parsed.data.descriptionEn,
          unit: parsed.data.unit,
          categoryId: category.id,
          ...(uploadedPath ? { imagePath: uploadedPath } : {}),
        },
      });
      return tx.warehouseMaterial.update({
        where: {
          warehouseId_materialId: {
            warehouseId: current.warehouseId,
            materialId: route.materialId,
          },
        },
        data: {
          minQuantity: parsed.data.minQuantity,
          maxQuantity: parsed.data.maxQuantity,
          note: parsed.data.note,
        },
        include: { material: { include: { category: true } } },
      });
    });
    if (
      uploadedPath &&
      current.material.imagePath &&
      current.material.imagePath !== uploadedPath
    )
      await removeCatalogImage(current.material.imagePath);
    invalidateCatalogs(route.materialId);
    return NextResponse.json(serializeCatalogMaterial(item));
  } catch (error) {
    if (uploadedPath) await removeCatalogImage(uploadedPath);
    const blobError = getBlobUploadError(error);
    if (blobError)
      return NextResponse.json({ error: blobError }, { status: 503 });
    if ((error as { code?: string }).code === "P2002")
      return NextResponse.json(
        { error: "Такой Stock Code уже существует" },
        { status: 409 },
      );
    return NextResponse.json(
      { error: "Не удалось обновить материал" },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const route = await params;
  const warehouseCode = route.warehouseCode.toUpperCase();
  const removed = await prisma.warehouseMaterial.deleteMany({
    where: { materialId: route.materialId, warehouse: { code: warehouseCode } },
  });
  if (!removed.count)
    return NextResponse.json({ error: "Материал не найден" }, { status: 404 });
  revalidateTag(consumerCatalogCacheTag(warehouseCode), { expire: 0 });
  return new NextResponse(null, { status: 204 });
}
