import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { auth } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { consumerCatalogCacheTag, inventoryCacheTag } from "@/lib/cached-data";

type Context = { params: Promise<{ warehouseCode: string; materialId: string }> };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request, { params }: Context) {
  const { data } = await auth.getSession();
  if (!data?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const route = await params;
  const warehouseCode = route.warehouseCode.toUpperCase();
  if (!uuidPattern.test(route.materialId)) return NextResponse.json({ error: "Материал не найден" }, { status: 404 });
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const isCritical = body?.isCritical;
  const minQuantity = Number(body?.minQuantity);
  if (typeof isCritical !== "boolean" || !Number.isFinite(minQuantity) || minQuantity < 0)
    return NextResponse.json({ error: "Укажите статус критичности и корректный минимальный запас" }, { status: 400 });
  const warehouse = await prisma.warehouse.findUnique({ where: { code: warehouseCode }, select: { id: true, kind: true } });
  if (!warehouse) return NextResponse.json({ error: "Склад не найден" }, { status: 404 });
  const where = { warehouseId_materialId: { warehouseId: warehouse.id, materialId: route.materialId } };
  if (!isCritical) {
    const result = await prisma.warehouseMaterial.updateMany({ where: { warehouseId: warehouse.id, materialId: route.materialId }, data: { isCritical: false } });
    if (!result.count) return NextResponse.json({ error: "Материал не найден на этом складе" }, { status: 404 });
    revalidateTag(warehouse.kind === "STORAGE" ? inventoryCacheTag(warehouseCode) : consumerCatalogCacheTag(warehouseCode), { expire: 0 });
    return NextResponse.json({ ok: true, isCritical: false });
  }
  const relation = await prisma.warehouseMaterial.upsert({
    where,
    update: { isCritical: true, minQuantity },
    create: { warehouseId: warehouse.id, materialId: route.materialId, isCritical: true, minQuantity },
  });
  revalidateTag(warehouse.kind === "STORAGE" ? inventoryCacheTag(warehouseCode) : consumerCatalogCacheTag(warehouseCode), { expire: 0 });
  return NextResponse.json({ ok: true, isCritical: relation.isCritical, minQuantity: Number(relation.minQuantity?.toString() ?? 0) });
}
