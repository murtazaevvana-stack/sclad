CREATE TABLE "WarehouseDirectoryEntry" (
    "id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "supervisorName" VARCHAR(160),
    "supervisorEmail" VARCHAR(254),
    "responsibleName" VARCHAR(160),
    "responsibleEmail" VARCHAR(254),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "WarehouseDirectoryEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WarehouseDirectoryEntry_code_key" ON "WarehouseDirectoryEntry"("code");
CREATE INDEX "WarehouseDirectoryEntry_name_idx" ON "WarehouseDirectoryEntry"("name");
CREATE INDEX "WarehouseDirectoryEntry_updatedAt_idx" ON "WarehouseDirectoryEntry"("updatedAt");
