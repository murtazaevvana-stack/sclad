CREATE TYPE "VehiclePartCategory" AS ENUM (
  'ELECTRICAL',
  'LIGHTS',
  'BATTERIES',
  'ALTERNATORS',
  'SUSPENSION',
  'SHOCKS_STRUTS',
  'TIRES_WHEELS',
  'ENGINE',
  'CONSUMABLES',
  'OTHER'
);

ALTER TABLE "VehiclePart"
ADD COLUMN "category" "VehiclePartCategory" NOT NULL DEFAULT 'OTHER';

CREATE INDEX "VehiclePart_vehicleId_category_idx"
ON "VehiclePart"("vehicleId", "category");
