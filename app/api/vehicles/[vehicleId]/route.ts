import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { auth } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { vehiclePartImageCacheTag, vehiclesCacheTag } from "@/lib/cached-data";
import { parseVehicleInput, serializeVehicle } from "@/lib/vehicle";
import { removePartImage } from "@/lib/part-image";

type RouteContext = { params: Promise<{ vehicleId: string }> };

async function isAuthorized() {
  const { data: session } = await auth.getSession();
  return Boolean(session?.user);
}

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!(await isAuthorized())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { vehicleId } = await params;
  const parsed = parseVehicleInput(await request.json().catch(() => null));
  if (!parsed.ok)
    return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const updated = await prisma.vehicle.update({
      where: { id: vehicleId },
      data: parsed.data,
      include: { parts: { orderBy: { createdAt: "desc" } } },
    });
    revalidateTag(vehiclesCacheTag, { expire: 0 });
    return NextResponse.json(serializeVehicle(updated));
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") {
      return NextResponse.json(
        { error: "Такой госномер или VIN уже существует" },
        { status: 409 },
      );
    }
    if ((error as { code?: string }).code === "P2025") {
      return NextResponse.json(
        { error: "Автомобиль не найден" },
        { status: 404 },
      );
    }
    return NextResponse.json(
      { error: "Не удалось обновить автомобиль" },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  if (!(await isAuthorized())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { vehicleId } = await params;
  const vehicle = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
    select: {
      parts: {
        select: {
          imagePath: true,
          imagePath2: true,
          imagePath3: true,
        },
      },
    },
  });
  if (!vehicle) {
    return NextResponse.json(
      { error: "Автомобиль не найден" },
      { status: 404 },
    );
  }

  await prisma.vehicle.delete({ where: { id: vehicleId } });
  await Promise.all(
    vehicle.parts.flatMap((part) =>
      [part.imagePath, part.imagePath2, part.imagePath3].map((path) =>
        removePartImage(path),
      ),
    ),
  );

  revalidateTag(vehiclesCacheTag, { expire: 0 });
  revalidateTag(vehiclePartImageCacheTag(), { expire: 0 });
  return new NextResponse(null, { status: 204 });
}
