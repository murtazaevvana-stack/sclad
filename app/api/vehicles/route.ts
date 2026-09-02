import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { auth } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { getCachedVehicles, vehiclesCacheTag } from "@/lib/cached-data";
import { parseVehicleInput, serializeVehicle } from "@/lib/vehicle";

async function isAuthorized() {
  const { data: session } = await auth.getSession();
  return Boolean(session?.user);
}

export async function GET() {
  if (!(await isAuthorized())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json(await getCachedVehicles());
}

export async function POST(request: Request) {
  if (!(await isAuthorized())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = parseVehicleInput(await request.json().catch(() => null));
  if (!parsed.ok)
    return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const vehicle = await prisma.vehicle.create({
      data: parsed.data,
      include: { parts: true },
    });
    revalidateTag(vehiclesCacheTag, { expire: 0 });
    return NextResponse.json(serializeVehicle(vehicle), { status: 201 });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") {
      return NextResponse.json(
        { error: "Такой госномер или VIN уже существует" },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "Не удалось сохранить автомобиль" },
      { status: 500 },
    );
  }
}
