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
  const imageValue2 = form.get("image2");
  const imageValue3 = form.get("image3");
  const checkedImage = await validatePartImage(
    imageValue instanceof File ? imageValue : null,
  );
  const checkedImage2 = await validatePartImage(
    imageValue2 instanceof File ? imageValue2 : null,
  );
  const checkedImage3 = await validatePartImage(
    imageValue3 instanceof File ? imageValue3 : null,
  );
  if (!checkedImage.ok)
    return NextResponse.json({ error: checkedImage.error }, { status: 400 });
  if (!checkedImage2.ok)
    return NextResponse.json({ error: checkedImage2.error }, { status: 400 });
  if (!checkedImage3.ok)
    return NextResponse.json({ error: checkedImage3.error }, { status: 400 });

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
  let uploadedPath2: string | null = null;
  let uploadedPath3: string | null = null;
  try {
    if (checkedImage.file)
      uploadedPath = (
        await uploadPartImage(checkedImage.file, parsed.data.stockCode)
      ).pathname;
    if (checkedImage2.file)
      uploadedPath2 = (
        await uploadPartImage(checkedImage2.file, parsed.data.stockCode)
      ).pathname;
    if (checkedImage3.file)
      uploadedPath3 = (
        await uploadPartImage(checkedImage3.file, parsed.data.stockCode)
      ).pathname;
    const part = await prisma.vehiclePart.create({
      data: {
        vehicleId,
        ...parsed.data,
        imagePath: uploadedPath,
        imagePath2: uploadedPath2,
        imagePath3: uploadedPath3,
      },
    });
    revalidateTag(vehiclesCacheTag, { expire: 0 });
    if (uploadedPath || uploadedPath2 || uploadedPath3)
      revalidateTag(vehiclePartImageCacheTag(part.id), { expire: 0 });
    return NextResponse.json(serializeVehiclePart(part), { status: 201 });
  } catch (error) {
    if (uploadedPath) await removePartImage(uploadedPath);
    if (uploadedPath2) await removePartImage(uploadedPath2);
    if (uploadedPath3) await removePartImage(uploadedPath3);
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
