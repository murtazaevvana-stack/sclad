import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { serializeInventoryBatch } from "@/lib/inventory";
import { serializeCatalogMaterial } from "@/lib/consumer-catalog";
import { serializeVehicle } from "@/lib/vehicle";

const inventoryCacheProfile = {
  stale: 60 * 60 * 24 * 7,
  revalidate: 60 * 60 * 24 * 7,
  expire: 60 * 60 * 24 * 30,
} as const;

export function inventoryCacheTag(warehouseCode: string) {
  return `inventory:${warehouseCode.toUpperCase()}`;
}

export const vehiclesCacheTag = "vehicles";
export const costCentersCacheTag = "cost-centers";
export const contactsCacheTag = "contacts";
export const warehouseDirectoryCacheTag = "warehouse-directory";
export const sapApproversCacheTag = "sap-approvers";
export const warehouseSuppliesCacheTag = "warehouse-supplies";

export function tasksCacheTag(ownerId: string) {
  return `tasks:${ownerId}`;
}

export function materialDocumentsCacheTag(materialId: string) {
  return `material-documents:${materialId}`;
}

export function consumerCatalogCacheTag(warehouseCode: string) {
  return `consumer-catalog:${warehouseCode.toUpperCase()}`;
}

export function catalogImageCacheTag(_materialId?: string) {
  return "catalog-images";
}

export function vehiclePartImageCacheTag(_partId?: string) {
  return "vehicle-part-images";
}

export async function getCachedInventory(warehouseCode: string) {
  "use cache";

  cacheLife(inventoryCacheProfile);
  cacheTag(inventoryCacheTag(warehouseCode));

  const batches = await prisma.inventoryBatch.findMany({
    where: {
      storageWarehouse: { code: warehouseCode },
      archivedAt: null,
    },
    include: { material: { include: { category: true } } },
    orderBy: [{ expiryDate: "asc" }, { createdAt: "desc" }],
  });
  const criticalMaterials = await prisma.warehouseMaterial.findMany({
    where: { warehouse: { code: warehouseCode }, isCritical: true },
    select: { materialId: true, minQuantity: true },
  });
  const criticalByMaterial = new Map(criticalMaterials.map((item) => [
    item.materialId,
    item.minQuantity === null ? null : Number(item.minQuantity.toString()),
  ]));

  const catalogOnly = await prisma.warehouseMaterial.findMany({
    where: {
      warehouse: { code: warehouseCode },
      isCatalogOnly: true,
      material: {
        isActive: true,
        batches: { none: { storageWarehouse: { code: warehouseCode }, archivedAt: null } },
      },
    },
    include: { material: { include: { category: true } } },
    orderBy: [{ updatedAt: "desc" }],
  });

  return [
    ...batches.map((batch) => ({
    ...serializeInventoryBatch(batch),
    isCritical: criticalByMaterial.has(batch.material.id),
    criticalMinimum: criticalByMaterial.get(batch.material.id) ?? null,
    isCatalogOnly: false,
  })),
    ...catalogOnly.map((item) => ({
      id: item.material.id,
      materialId: item.material.id,
      code: item.material.stockCode,
      name: item.material.descriptionRu,
      descriptionEn: item.material.descriptionEn,
      category: item.material.category?.nameRu ?? "Без категории",
      location: "",
      qty: 0,
      unit: item.material.unit,
      expiry: "",
      batch: "",
      hasImage: Boolean(item.material.imagePath || item.material.imagePath2 || item.material.imagePath3),
      imageSlots: [Boolean(item.material.imagePath), Boolean(item.material.imagePath2), Boolean(item.material.imagePath3)] as [boolean, boolean, boolean],
      updatedAt: item.material.updatedAt.toISOString(),
      isCritical: item.isCritical,
      criticalMinimum: item.minQuantity === null ? null : Number(item.minQuantity.toString()),
      isCatalogOnly: true,
    })),
  ];
}

export async function getCachedVehicles() {
  "use cache";

  cacheLife(inventoryCacheProfile);
  cacheTag(vehiclesCacheTag);

  const vehicles = await prisma.vehicle.findMany({
    include: { parts: { orderBy: { createdAt: "desc" } } },
    orderBy: { updatedAt: "desc" },
  });

  return vehicles.map(serializeVehicle);
}

export async function getCachedCostCenters() {
  "use cache";

  cacheLife(inventoryCacheProfile);
  cacheTag(costCentersCacheTag);
  const centers = await prisma.costCenter.findMany({
    orderBy: [{ code: "asc" }],
  });
  return centers.map((center) => ({
    ...center,
    updatedAt: center.updatedAt.toISOString(),
  }));
}

export async function getCachedContacts() {
  "use cache";

  cacheLife(inventoryCacheProfile);
  cacheTag(contactsCacheTag);
  const contacts = await prisma.contact.findMany({
    orderBy: [{ name: "asc" }, { email: "asc" }],
  });
  return contacts.map((contact) => ({
    ...contact,
    updatedAt: contact.updatedAt.toISOString(),
  }));
}

export async function getCachedWarehouseDirectory() {
  "use cache";

  cacheLife(inventoryCacheProfile);
  cacheTag(warehouseDirectoryCacheTag);
  const entries = await prisma.warehouseDirectoryEntry.findMany({
    orderBy: [{ code: "asc" }],
  });
  return entries.map((entry) => ({
    ...entry,
    updatedAt: entry.updatedAt.toISOString(),
  }));
}

export async function getCachedSapApprovers() {
  "use cache";

  cacheLife(inventoryCacheProfile);
  cacheTag(sapApproversCacheTag);
  const approvers = await prisma.sapApprover.findMany({
    orderBy: [{ employeeName: "asc" }],
  });
  return approvers.map((approver) => ({
    ...approver,
    updatedAt: approver.updatedAt.toISOString(),
  }));
}

export async function getCachedWarehouseSupplies() {
  "use cache";

  cacheLife(inventoryCacheProfile);
  cacheTag(warehouseSuppliesCacheTag);
  const items = await prisma.warehouseSupply.findMany({
    orderBy: [{ category: "asc" }, { name: "asc" }],
  });
  return items.map((item) => ({
    ...item,
    quantity: Number(item.quantity.toString()),
    minQuantity: item.minQuantity ? Number(item.minQuantity.toString()) : null,
    maxQuantity: item.maxQuantity ? Number(item.maxQuantity.toString()) : null,
    updatedAt: item.updatedAt.toISOString(),
  }));
}

export async function getCachedTasks(ownerId: string) {
  "use cache";

  cacheLife(inventoryCacheProfile);
  cacheTag(tasksCacheTag(ownerId));
  const tasks = await prisma.userTask.findMany({
    where: { ownerId },
    orderBy: [{ status: "asc" }, { dueAt: "asc" }, { updatedAt: "desc" }],
    select: {
      id: true,
      title: true,
      description: true,
      priority: true,
      status: true,
      dueAt: true,
      reminderAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  return tasks.map((task) => ({
    ...task,
    dueAt: task.dueAt?.toISOString() ?? null,
    reminderAt: task.reminderAt?.toISOString() ?? null,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  }));
}

export async function getCachedDashboard(ownerId: string) {
  "use cache";

  cacheLife(inventoryCacheProfile);
  cacheTag(
    inventoryCacheTag("K301"),
    inventoryCacheTag("K411"),
    tasksCacheTag(ownerId),
    warehouseSuppliesCacheTag,
  );

  const [batches, criticalRelations, tasks, supplies] = await Promise.all([
    prisma.inventoryBatch.findMany({
      where: {
        archivedAt: null,
        storageWarehouse: { code: { in: ["K301", "K411"] }, isActive: true },
      },
      select: {
        id: true,
        batch: true,
        currentQuantity: true,
        expiryDate: true,
        materialId: true,
        storageWarehouse: { select: { code: true } },
        material: { select: { stockCode: true, descriptionRu: true, unit: true } },
      },
      orderBy: [{ expiryDate: "asc" }],
    }),
    prisma.warehouseMaterial.findMany({
      where: {
        isCritical: true,
        warehouse: { code: { in: ["K301", "K411"] }, kind: "STORAGE", isActive: true },
        material: { isActive: true },
      },
      select: {
        warehouseId: true,
        materialId: true,
        minQuantity: true,
        warehouse: { select: { code: true } },
        material: { select: { stockCode: true, descriptionRu: true, unit: true } },
      },
      orderBy: [{ warehouse: { code: "asc" } }, { material: { stockCode: "asc" } }],
    }),
    prisma.userTask.findMany({
      where: { ownerId },
      select: { id: true, title: true, status: true, priority: true, dueAt: true },
      orderBy: [{ status: "asc" }, { dueAt: "asc" }],
    }),
    prisma.warehouseSupply.findMany({
      orderBy: [{ category: "asc" }, { name: "asc" }],
    }),
  ]);

  const quantities = new Map<string, number>();
  for (const batch of batches) {
    const key = `${batch.storageWarehouse.code}:${batch.materialId}`;
    quantities.set(key, (quantities.get(key) ?? 0) + Number(batch.currentQuantity.toString()));
  }

  return {
    batches: batches.map((batch) => ({
      id: batch.id,
      batch: batch.batch,
      warehouseCode: batch.storageWarehouse.code,
      stockCode: batch.material.stockCode,
      description: batch.material.descriptionRu,
      quantity: Number(batch.currentQuantity.toString()),
      unit: batch.material.unit,
      expiryDate: batch.expiryDate.toISOString().slice(0, 10),
    })),
    criticalMaterials: criticalRelations.map((item) => ({
      warehouseCode: item.warehouse.code,
      stockCode: item.material.stockCode,
      description: item.material.descriptionRu,
      unit: item.material.unit,
      minimum: item.minQuantity === null ? null : Number(item.minQuantity.toString()),
      quantity: quantities.get(`${item.warehouse.code}:${item.materialId}`) ?? 0,
    })),
    tasks: tasks.map((task) => ({
      ...task,
      dueAt: task.dueAt?.toISOString() ?? null,
    })),
    supplies: supplies.map((item) => ({
      id: item.id,
      name: item.name,
      quantity: Number(item.quantity.toString()),
      unit: item.unit,
      minQuantity: item.minQuantity ? Number(item.minQuantity.toString()) : null,
    })),
  };
}

export async function getCachedBatchDocuments(batchId: string) {
  "use cache";

  cacheLife(inventoryCacheProfile);

  const batch = await prisma.inventoryBatch.findUnique({
    where: { id: batchId },
    select: { materialId: true },
  });
  if (!batch) return null;

  cacheTag(materialDocumentsCacheTag(batch.materialId));
  const documents = await prisma.materialDocument.findMany({
    where: {
      materialId: batch.materialId,
      OR: [{ batchId: null }, { batchId }],
    },
    orderBy: { createdAt: "desc" },
  });

  return documents.map((document) => ({
    id: document.id,
    type: document.type,
    title: document.title,
    originalName: document.originalName,
    sizeBytes: document.sizeBytes,
    scope: document.batchId ? ("BATCH" as const) : ("MATERIAL" as const),
    createdAt: document.createdAt.toISOString(),
  }));
}

export async function getCachedMaterialDocuments(materialId: string, batchId?: string) {
  "use cache";

  cacheLife(inventoryCacheProfile);
  cacheTag(materialDocumentsCacheTag(materialId));
  const material = await prisma.material.findUnique({ where: { id: materialId }, select: { id: true } });
  if (!material) return null;
  const documents = await prisma.materialDocument.findMany({
    where: {
      materialId,
      ...(batchId ? { OR: [{ batchId: null }, { batchId }] } : { batchId: null }),
    },
    orderBy: { createdAt: "desc" },
  });
  return documents.map((document) => ({
    id: document.id,
    type: document.type,
    title: document.title,
    originalName: document.originalName,
    contentType: document.contentType,
    sizeBytes: document.sizeBytes,
    scope: document.batchId ? ("BATCH" as const) : ("MATERIAL" as const),
    createdAt: document.createdAt.toISOString(),
  }));
}

export async function getCachedConsumerCatalog(warehouseCode: string) {
  "use cache";

  cacheLife(inventoryCacheProfile);
  cacheTag(consumerCatalogCacheTag(warehouseCode));
  const items = await prisma.warehouseMaterial.findMany({
    where: {
      warehouse: { code: warehouseCode, kind: "CONSUMER", isActive: true },
      material: { isActive: true },
    },
    include: { material: { include: { category: true } } },
    orderBy: { updatedAt: "desc" },
  });
  return items.map(serializeCatalogMaterial);
}

export async function getCachedCatalogImagePaths() {
  "use cache";

  cacheLife(inventoryCacheProfile);
  cacheTag(catalogImageCacheTag());
  const materials = await prisma.material.findMany({
    where: {
      OR: [
        { imagePath: { not: null } },
        { imagePath2: { not: null } },
        { imagePath3: { not: null } },
      ],
    },
    select: { id: true, imagePath: true, imagePath2: true, imagePath3: true },
  });
  return Object.fromEntries(materials.map(({ id, ...paths }) => [id, paths]));
}

export async function getCachedVehiclePartImagePaths() {
  "use cache";

  cacheLife(inventoryCacheProfile);
  cacheTag(vehiclePartImageCacheTag());
  const parts = await prisma.vehiclePart.findMany({
    where: {
      OR: [
        { imagePath: { not: null } },
        { imagePath2: { not: null } },
        { imagePath3: { not: null } },
      ],
    },
    select: { id: true, imagePath: true, imagePath2: true, imagePath3: true },
  });
  return Object.fromEntries(parts.map(({ id, ...paths }) => [id, paths]));
}
