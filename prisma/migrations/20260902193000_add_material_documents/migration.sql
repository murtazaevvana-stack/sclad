CREATE TYPE "MaterialDocumentType" AS ENUM (
  'MSDS',
  'CERTIFICATE',
  'USAGE_PERMISSION',
  'REGISTRATION',
  'TECHNICAL_PASSPORT',
  'OTHER'
);

CREATE TABLE "MaterialDocument" (
  "id" UUID NOT NULL,
  "materialId" UUID NOT NULL,
  "batchId" UUID,
  "type" "MaterialDocumentType" NOT NULL,
  "title" VARCHAR(180) NOT NULL,
  "originalName" VARCHAR(255) NOT NULL,
  "blobPath" VARCHAR(600) NOT NULL,
  "contentType" VARCHAR(100) NOT NULL DEFAULT 'application/pdf',
  "sizeBytes" INTEGER NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "MaterialDocument_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MaterialDocument_blobPath_key" ON "MaterialDocument"("blobPath");
CREATE INDEX "MaterialDocument_materialId_createdAt_idx" ON "MaterialDocument"("materialId", "createdAt");
CREATE INDEX "MaterialDocument_batchId_createdAt_idx" ON "MaterialDocument"("batchId", "createdAt");
CREATE INDEX "MaterialDocument_type_idx" ON "MaterialDocument"("type");

ALTER TABLE "MaterialDocument" ADD CONSTRAINT "MaterialDocument_materialId_fkey"
FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MaterialDocument" ADD CONSTRAINT "MaterialDocument_batchId_fkey"
FOREIGN KEY ("batchId") REFERENCES "InventoryBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
