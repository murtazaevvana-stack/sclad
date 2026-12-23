ALTER TABLE "WarehouseMaterial"
ADD COLUMN "isCatalogOnly" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "WarehouseSupply" (
    "id" UUID NOT NULL,
    "code" VARCHAR(80),
    "name" VARCHAR(180) NOT NULL,
    "category" VARCHAR(80),
    "quantity" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "unit" "Unit" NOT NULL,
    "minQuantity" DECIMAL(14,3),
    "maxQuantity" DECIMAL(14,3),
    "location" VARCHAR(140),
    "note" VARCHAR(500),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "WarehouseSupply_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WarehouseSupply_code_key" ON "WarehouseSupply"("code");
CREATE INDEX "WarehouseSupply_category_idx" ON "WarehouseSupply"("category");
CREATE INDEX "WarehouseSupply_updatedAt_idx" ON "WarehouseSupply"("updatedAt");
