import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { costCentersCacheTag } from "@/lib/cached-data";
import { parseCostCenterInput, serializeCostCenter } from "@/lib/cost-center";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ centerId: string }> };

async function isAuthorized() {
  const { data: session } = await auth.getSession();
  return Boolean(session?.user);
}

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = parseCostCenterInput(await request.formData());
  if (!parsed.ok)
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { centerId } = await params;
  try {
    const center = await prisma.costCenter.update({
      where: { id: centerId },
      data: parsed.data,
    });
    revalidateTag(costCentersCacheTag, { expire: 0 });
    return NextResponse.json(serializeCostCenter(center));
  } catch (error) {
    if ((error as { code?: string }).code === "P2002")
      return NextResponse.json(
        { error: "Такой центр затрат уже существует" },
        { status: 409 },
      );
    return NextResponse.json(
      { error: "Не удалось обновить центр затрат" },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { centerId } = await params;
  const removed = await prisma.costCenter.deleteMany({
    where: { id: centerId },
  });
  if (!removed.count)
    return NextResponse.json({ error: "Центр не найден" }, { status: 404 });
  revalidateTag(costCentersCacheTag, { expire: 0 });
  return NextResponse.json({ ok: true });
}
