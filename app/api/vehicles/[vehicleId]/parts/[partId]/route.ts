import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { auth } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { vehiclePartImageCacheTag, vehiclesCacheTag } from "@/lib/cached-data";
import {
  removePartImage,
  uploadPartImage,
  validatePartImage,
} from "@/lib/part-image";
import { getBlobUploadError } from "@/lib/catalog-image";
import {
  parseVehiclePartInput,
  serializeVehiclePart,
} from "@/lib/vehicle-part";

type RouteContext = { params: Promise<{ vehicleId: string; partId: string }> };

async function isAuthorized() {
  const { data: session } = await auth.getSession();
  return Boolean(session?.user);
}

function invalidatePart(partId: string) {
  revalidateTag(vehiclesCacheTag, { expire: 0 });
  revalidateTag(vehiclePartImageCacheTag(partId), { expire: 0 });
}

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { vehicleId, partId } = await params;
  const form = await request.formData();
  const parsed = parseVehiclePartInput(form);
  if (!parsed.ok)
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  const imageValue = form.get("image");
  const checkedImage = await validatePartImage(
    imageValue instanceof File ? imageValue : null,
  );
  if (!checkedImage.ok)
    return NextResponse.json({ error: checkedImage.error }, { status: 400 });

  const current = await prisma.vehiclePart.findFirst({
    where: { id: partId, vehicleId },
  });
  if (!current)
    return NextResponse.json({ error: "Запчасть не найдена" }, { status: 404 });

  let uploadedPath: string | null = null;
  try {
    if (checkedImage.file)
      uploadedPath = (
        await uploadPartImage(checkedImage.file, parsed.data.stockCode)
      ).pathname;
    const part = await prisma.vehiclePart.update({
      where: { id: partId },
      data: {
        ...parsed.data,
        ...(uploadedPath ? { imagePath: uploadedPath } : {}),
      },
    });
    if (uploadedPath && current.imagePath !== uploadedPath)
      await removePartImage(current.imagePath);
    invalidatePart(partId);
    return NextResponse.json(serializeVehiclePart(part));
  } catch (error) {
    if (uploadedPath) await removePartImage(uploadedPath);
    const blobError = getBlobUploadError(error);
    if (blobError)
      return NextResponse.json({ error: blobError }, { status: 503 });
    if ((error as { code?: string }).code === "P2002")
      return NextResponse.json(
        { error: "Этот Stock Code уже добавлен для данной машины" },
        { status: 409 },
      );
    return NextResponse.json(
      { error: "Не удалось обновить запчасть" },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { vehicleId, partId } = await params;
  const part = await prisma.vehiclePart.findFirst({
    where: { id: partId, vehicleId },
    select: { imagePath: true },
  });
  if (!part)
    return NextResponse.json({ error: "Запчасть не найдена" }, { status: 404 });
  await prisma.vehiclePart.delete({ where: { id: partId } });
  await removePartImage(part.imagePath);
  invalidatePart(partId);
  return new NextResponse(null, { status: 204 });
}
