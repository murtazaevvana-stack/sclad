import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { warehouseSuppliesCacheTag } from "@/lib/cached-data";
import { parseWarehouseSupplyInput, serializeWarehouseSupply } from "@/lib/warehouse-supply";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ supplyId: string }> };

async function isAuthorized() {
  const { data: session } = await auth.getSession();
  return Boolean(session?.user);
}

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = parseWarehouseSupplyInput(await request.formData());
  if (!parsed.ok)
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { supplyId } = await params;
  try {
    const item = await prisma.warehouseSupply.update({ where: { id: supplyId }, data: parsed.data });
    revalidateTag(warehouseSuppliesCacheTag, { expire: 0 });
    return NextResponse.json(serializeWarehouseSupply(item));
  } catch (error) {
    if ((error as { code?: string }).code === "P2002")
      return NextResponse.json({ error: "Такой код уже используется." }, { status: 409 });
    if ((error as { code?: string }).code === "P2025")
      return NextResponse.json({ error: "Позиция не найдена." }, { status: 404 });
    return NextResponse.json({ error: "Не удалось обновить принадлежность." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supplyId } = await params;
  const removed = await prisma.warehouseSupply.deleteMany({ where: { id: supplyId } });
  if (!removed.count)
    return NextResponse.json({ error: "Позиция не найдена." }, { status: 404 });
  revalidateTag(warehouseSuppliesCacheTag, { expire: 0 });
  return NextResponse.json({ ok: true });
}
