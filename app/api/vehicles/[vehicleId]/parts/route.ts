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

type RouteContext = { params: Promise<{ vehicleId: string }> };

async function isAuthorized() {
  const { data: session } = await auth.getSession();
  return Boolean(session?.user);
}

export async function POST(request: Request, { params }: RouteContext) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { vehicleId } = await params;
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

  const vehicle = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
    select: { id: true },
  });
  if (!vehicle)
    return NextResponse.json(
      { error: "Автомобиль не найден" },
      { status: 404 },
    );

  let uploadedPath: string | null = null;
  try {
    if (checkedImage.file)
      uploadedPath = (
        await uploadPartImage(checkedImage.file, parsed.data.stockCode)
      ).pathname;
    const part = await prisma.vehiclePart.create({
      data: { vehicleId, ...parsed.data, imagePath: uploadedPath },
    });
    revalidateTag(vehiclesCacheTag, { expire: 0 });
    revalidateTag(vehiclePartImageCacheTag(part.id), { expire: 0 });
    return NextResponse.json(serializeVehiclePart(part), { status: 201 });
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
      { error: "Не удалось сохранить запчасть" },
      { status: 500 },
    );
  }
}
