import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { getBlobUploadError } from "@/lib/catalog-image";
import { vehiclePartImageCacheTag, vehiclesCacheTag } from "@/lib/cached-data";
import { copyPartImage, removePartImage } from "@/lib/part-image";
import { prisma } from "@/lib/prisma";
import { serializeVehiclePart } from "@/lib/vehicle-part";

type RouteContext = { params: Promise<{ vehicleId: string }> };

async function isAuthorized() {
  const { data: session } = await auth.getSession();
  return Boolean(session?.user);
}

export async function POST(request: Request, { params }: RouteContext) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { vehicleId } = await params;
  const payload = (await request.json().catch(() => null)) as {
    sourcePartId?: unknown;
  } | null;
  const sourcePartId =
    typeof payload?.sourcePartId === "string" ? payload.sourcePartId : "";
  if (!sourcePartId)
    return NextResponse.json(
      { error: "Не выбрана исходная запчасть" },
      { status: 400 },
    );

  const [targetVehicle, source] = await prisma.$transaction([
    prisma.vehicle.findUnique({
      where: { id: vehicleId },
      select: { id: true },
    }),
    prisma.vehiclePart.findUnique({ where: { id: sourcePartId } }),
  ]);
  if (!targetVehicle || !source)
    return NextResponse.json(
      { error: "Автомобиль или запчасть не найдены" },
      { status: 404 },
    );
  if (source.vehicleId === vehicleId)
    return NextResponse.json(
      { error: "Запчасть уже находится в этой карточке" },
      { status: 409 },
    );

  let copiedImagePath: string | null = null;
  let copiedImagePath2: string | null = null;
  let copiedImagePath3: string | null = null;
  try {
    if (source.imagePath)
      copiedImagePath = (
        await copyPartImage(source.imagePath, source.stockCode)
      ).pathname;
    if (source.imagePath2)
      copiedImagePath2 = (
        await copyPartImage(source.imagePath2, source.stockCode)
      ).pathname;
    if (source.imagePath3)
      copiedImagePath3 = (
        await copyPartImage(source.imagePath3, source.stockCode)
      ).pathname;
    const copied = await prisma.vehiclePart.create({
      data: {
        vehicleId,
        stockCode: source.stockCode,
        category: source.category,
        descriptionRu: source.descriptionRu,
        descriptionEn: source.descriptionEn,
        originalPartNumber: source.originalPartNumber,
        analogPartNumber: source.analogPartNumber,
        imagePath: copiedImagePath,
        imagePath2: copiedImagePath2,
        imagePath3: copiedImagePath3,
      },
    });
    revalidateTag(vehiclesCacheTag, { expire: 0 });
    if (copiedImagePath || copiedImagePath2 || copiedImagePath3)
      revalidateTag(vehiclePartImageCacheTag(copied.id), { expire: 0 });
    return NextResponse.json(serializeVehiclePart(copied), { status: 201 });
  } catch (error) {
    if (copiedImagePath) await removePartImage(copiedImagePath);
    if (copiedImagePath2) await removePartImage(copiedImagePath2);
    if (copiedImagePath3) await removePartImage(copiedImagePath3);
    const blobError = getBlobUploadError(error);
    if (blobError)
      return NextResponse.json({ error: blobError }, { status: 503 });
    if ((error as { code?: string }).code === "P2002")
      return NextResponse.json(
        { error: "Эта запчасть уже добавлена к выбранной машине" },
        { status: 409 },
      );
    return NextResponse.json(
      { error: "Не удалось добавить запчасть к другой машине" },
      { status: 500 },
    );
  }
}
