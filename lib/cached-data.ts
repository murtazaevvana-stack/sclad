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

  return batches.map((batch) => ({
    ...serializeInventoryBatch(batch),
    isCritical: criticalByMaterial.has(batch.material.id),
    criticalMinimum: criticalByMaterial.get(batch.material.id) ?? null,
  }));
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
