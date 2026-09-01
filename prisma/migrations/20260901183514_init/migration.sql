-- CreateEnum
CREATE TYPE "WarehouseKind" AS ENUM ('STORAGE', 'CONSUMER');

-- CreateEnum
CREATE TYPE "Unit" AS ENUM ('KG', 'ROL', 'EA');

-- CreateEnum
CREATE TYPE "MovementType" AS ENUM ('RECEIPT', 'ISSUE', 'WRITE_OFF', 'ADJUSTMENT', 'RETURN');

-- CreateTable
CREATE TABLE "Warehouse" (
    "id" UUID NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(160),
    "kind" "WarehouseKind" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Warehouse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MaterialCategory" (
    "id" UUID NOT NULL,
    "nameRu" VARCHAR(100) NOT NULL,
    "nameEn" VARCHAR(100),
    "color" VARCHAR(20),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "MaterialCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Material" (
    "id" UUID NOT NULL,
    "stockCode" VARCHAR(80) NOT NULL,
    "descriptionRu" VARCHAR(300) NOT NULL,
    "descriptionEn" VARCHAR(300),
    "unit" "Unit" NOT NULL,
    "categoryId" UUID,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Material_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WarehouseMaterial" (
    "warehouseId" UUID NOT NULL,
    "materialId" UUID NOT NULL,
    "note" VARCHAR(500),
    "minQuantity" DECIMAL(14,3),
    "maxQuantity" DECIMAL(14,3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "WarehouseMaterial_pkey" PRIMARY KEY ("warehouseId","materialId")
);

-- CreateTable
CREATE TABLE "InventoryBatch" (
    "id" UUID NOT NULL,
    "materialId" UUID NOT NULL,
    "storageWarehouseId" UUID NOT NULL,
    "batch" VARCHAR(100) NOT NULL,
    "location" VARCHAR(120) NOT NULL,
    "initialQuantity" DECIMAL(14,3) NOT NULL,
    "currentQuantity" DECIMAL(14,3) NOT NULL,
    "expiryDate" DATE NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archivedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "InventoryBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockMovement" (
    "id" UUID NOT NULL,
    "batchId" UUID NOT NULL,
    "type" "MovementType" NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "balanceAfter" DECIMAL(14,3) NOT NULL,
    "consumerWarehouseId" UUID,
    "note" VARCHAR(500),
    "happenedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Warehouse_code_key" ON "Warehouse"("code");

-- CreateIndex
CREATE INDEX "Warehouse_kind_isActive_idx" ON "Warehouse"("kind", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "MaterialCategory_nameRu_key" ON "MaterialCategory"("nameRu");

-- CreateIndex
CREATE UNIQUE INDEX "Material_stockCode_key" ON "Material"("stockCode");

-- CreateIndex
CREATE INDEX "Material_categoryId_idx" ON "Material"("categoryId");

-- CreateIndex
CREATE INDEX "Material_descriptionRu_idx" ON "Material"("descriptionRu");

-- CreateIndex
CREATE INDEX "Material_descriptionEn_idx" ON "Material"("descriptionEn");

-- CreateIndex
CREATE INDEX "WarehouseMaterial_materialId_idx" ON "WarehouseMaterial"("materialId");

-- CreateIndex
CREATE INDEX "InventoryBatch_expiryDate_archivedAt_idx" ON "InventoryBatch"("expiryDate", "archivedAt");

-- CreateIndex
CREATE INDEX "InventoryBatch_materialId_currentQuantity_idx" ON "InventoryBatch"("materialId", "currentQuantity");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryBatch_storageWarehouseId_materialId_batch_key" ON "InventoryBatch"("storageWarehouseId", "materialId", "batch");

-- CreateIndex
CREATE INDEX "StockMovement_batchId_happenedAt_idx" ON "StockMovement"("batchId", "happenedAt");

-- CreateIndex
CREATE INDEX "StockMovement_consumerWarehouseId_happenedAt_idx" ON "StockMovement"("consumerWarehouseId", "happenedAt");

-- CreateIndex
CREATE INDEX "StockMovement_type_happenedAt_idx" ON "StockMovement"("type", "happenedAt");

-- AddForeignKey
ALTER TABLE "Material" ADD CONSTRAINT "Material_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "MaterialCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WarehouseMaterial" ADD CONSTRAINT "WarehouseMaterial_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WarehouseMaterial" ADD CONSTRAINT "WarehouseMaterial_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryBatch" ADD CONSTRAINT "InventoryBatch_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryBatch" ADD CONSTRAINT "InventoryBatch_storageWarehouseId_fkey" FOREIGN KEY ("storageWarehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "InventoryBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_consumerWarehouseId_fkey" FOREIGN KEY ("consumerWarehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
