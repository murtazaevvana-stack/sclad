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

function invalidatePart(partId: string, imagesChanged = false) {
  revalidateTag(vehiclesCacheTag, { expire: 0 });
  if (imagesChanged)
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

  const imagesChanged = Boolean(
    checkedImage.file || checkedImage2.file || checkedImage3.file,
  );
  const current = imagesChanged
    ? await prisma.vehiclePart.findUnique({
        where: { id: partId, vehicleId },
        select: { imagePath: true, imagePath2: true, imagePath3: true },
      })
    : null;
  if (imagesChanged && !current)
    return NextResponse.json({ error: "Запчасть не найдена" }, { status: 404 });

  let uploadedPath: string | null = null;
  let uploadedPath2: string | null = null;
  let uploadedPath3: string | null = null;
  let databaseUpdated = false;
  try {
    const uploadResults = await Promise.allSettled(
      [checkedImage.file, checkedImage2.file, checkedImage3.file].map((file) =>
        file
          ? uploadPartImage(file, parsed.data.stockCode)
          : Promise.resolve(null),
      ),
    );
    uploadedPath =
      uploadResults[0].status === "fulfilled"
        ? (uploadResults[0].value?.pathname ?? null)
        : null;
    uploadedPath2 =
      uploadResults[1].status === "fulfilled"
        ? (uploadResults[1].value?.pathname ?? null)
        : null;
    uploadedPath3 =
      uploadResults[2].status === "fulfilled"
        ? (uploadResults[2].value?.pathname ?? null)
        : null;
    const failedUpload = uploadResults.find(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );
    if (failedUpload) throw failedUpload.reason;

    const part = await prisma.vehiclePart.update({
      where: { id: partId, vehicleId },
      data: {
        ...parsed.data,
        ...(uploadedPath ? { imagePath: uploadedPath } : {}),
        ...(uploadedPath2 ? { imagePath2: uploadedPath2 } : {}),
        ...(uploadedPath3 ? { imagePath3: uploadedPath3 } : {}),
      },
    });
    databaseUpdated = true;
    await Promise.all([
      uploadedPath && current?.imagePath !== uploadedPath
        ? removePartImage(current?.imagePath)
        : Promise.resolve(),
      uploadedPath2 && current?.imagePath2 !== uploadedPath2
        ? removePartImage(current?.imagePath2)
        : Promise.resolve(),
      uploadedPath3 && current?.imagePath3 !== uploadedPath3
        ? removePartImage(current?.imagePath3)
        : Promise.resolve(),
    ]);
    invalidatePart(partId, imagesChanged);
    return NextResponse.json(serializeVehiclePart(part));
  } catch (error) {
    if (!databaseUpdated)
      await Promise.all([
        removePartImage(uploadedPath),
        removePartImage(uploadedPath2),
        removePartImage(uploadedPath3),
      ]);
    const blobError = getBlobUploadError(error);
    if (blobError)
      return NextResponse.json({ error: blobError }, { status: 503 });
    if ((error as { code?: string }).code === "P2002")
      return NextResponse.json(
        { error: "Этот Stock Code уже добавлен для данной машины" },
        { status: 409 },
      );
    if ((error as { code?: string }).code === "P2025")
      return NextResponse.json(
        { error: "Запчасть не найдена" },
        { status: 404 },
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
    select: { imagePath: true, imagePath2: true, imagePath3: true },
  });
  if (!part)
    return NextResponse.json({ error: "Запчасть не найдена" }, { status: 404 });
  await prisma.vehiclePart.delete({ where: { id: partId } });
  await removePartImage(part.imagePath);
  await removePartImage(part.imagePath2);
  await removePartImage(part.imagePath3);
  invalidatePart(
    partId,
    Boolean(part.imagePath || part.imagePath2 || part.imagePath3),
  );
  return new NextResponse(null, { status: 204 });
}
