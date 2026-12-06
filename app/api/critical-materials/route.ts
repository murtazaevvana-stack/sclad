import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { auth } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { consumerCatalogCacheTag, inventoryCacheTag } from "@/lib/cached-data";

async function authorized() {
  const { data } = await auth.getSession();
  return Boolean(data?.user);
}

function parseMinimum(value: unknown) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

export async function GET() {
  if (!(await authorized())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const relations = await prisma.warehouseMaterial.findMany({
    where: { isCritical: true, warehouse: { isActive: true }, material: { isActive: true } },
    include: { warehouse: { select: { id: true, code: true, name: true, kind: true } }, material: { include: { category: true } } },
    orderBy: [{ warehouse: { code: "asc" } }, { material: { stockCode: "asc" } }],
  });
  const storageRelations = relations.filter((item) => item.warehouse.kind === "STORAGE");
  const stock = storageRelations.length
    ? await prisma.inventoryBatch.groupBy({
        by: ["storageWarehouseId", "materialId"],
        where: {
          archivedAt: null,
          storageWarehouseId: { in: storageRelations.map((item) => item.warehouseId) },
          materialId: { in: storageRelations.map((item) => item.materialId) },
        },
        _sum: { currentQuantity: true },
      })
    : [];
  const stockByKey = new Map(stock.map((row) => [`${row.storageWarehouseId}:${row.materialId}`, Number(row._sum.currentQuantity?.toString() ?? 0)]));

  return NextResponse.json(relations.map((item) => {
    const minimum = Number(item.minQuantity?.toString() ?? 0);
    const tracksStock = item.warehouse.kind === "STORAGE";
    const actual = tracksStock ? stockByKey.get(`${item.warehouseId}:${item.materialId}`) ?? 0 : null;
    const deficit = actual === null ? null : Math.max(0, minimum - actual);
    return {
      warehouseId: item.warehouseId,
      warehouseCode: item.warehouse.code,
      warehouseName: item.warehouse.name ?? item.warehouse.code,
      tracksStock,
      materialId: item.materialId,
      stockCode: item.material.stockCode,
      descriptionRu: item.material.descriptionRu,
      descriptionEn: item.material.descriptionEn,
      unit: item.material.unit,
      category: item.material.category?.nameRu ?? "Без категории",
      minQuantity: item.minQuantity === null ? null : minimum,
      actualQuantity: actual,
      deficit,
      status: actual === null ? "UNTRACKED" : actual === 0 ? "ZERO" : deficit! > 0 ? "DEFICIT" : "ENOUGH",
    };
  }));
}

export async function POST(request: Request) {
  if (!(await authorized())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const warehouseCode = typeof body?.warehouseCode === "string" ? body.warehouseCode.toUpperCase() : "";
  const materialId = typeof body?.materialId === "string" ? body.materialId : "";
  const minimum = parseMinimum(body?.minQuantity);
  if (!warehouseCode || !materialId || minimum === null)
    return NextResponse.json({ error: "Укажите склад, материал и минимальный запас не меньше нуля" }, { status: 400 });
  const warehouse = await prisma.warehouse.findUnique({ where: { code: warehouseCode }, select: { id: true, kind: true } });
  if (!warehouse) return NextResponse.json({ error: "Склад не найден" }, { status: 404 });
  const material = await prisma.material.findUnique({ where: { id: materialId }, select: { id: true } });
  if (!material) return NextResponse.json({ error: "Материал не найден" }, { status: 404 });
  const relation = await prisma.warehouseMaterial.upsert({
    where: { warehouseId_materialId: { warehouseId: warehouse.id, materialId } },
    update: { isCritical: true, minQuantity: minimum },
    create: { warehouseId: warehouse.id, materialId, isCritical: true, minQuantity: minimum },
  });
  revalidateTag(warehouse.kind === "STORAGE" ? inventoryCacheTag(warehouseCode) : consumerCatalogCacheTag(warehouseCode), { expire: 0 });
  return NextResponse.json({ ok: true, isCritical: relation.isCritical, minQuantity: Number(relation.minQuantity?.toString() ?? 0) }, { status: 201 });
}
