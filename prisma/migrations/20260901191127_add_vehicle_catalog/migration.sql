-- CreateEnum
CREATE TYPE "FuelType" AS ENUM ('GASOLINE', 'DIESEL', 'HYBRID', 'ELECTRIC', 'OTHER');

-- CreateTable
CREATE TABLE "Vehicle" (
    "id" UUID NOT NULL,
    "model" VARCHAR(160) NOT NULL,
    "plateNumber" VARCHAR(30),
    "vinOrChassis" VARCHAR(80),
    "year" INTEGER,
    "fuelType" "FuelType",
    "engine" VARCHAR(120),
    "notes" VARCHAR(500),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Vehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VehiclePart" (
    "id" UUID NOT NULL,
    "vehicleId" UUID NOT NULL,
    "stockCode" VARCHAR(80) NOT NULL,
    "descriptionRu" VARCHAR(300) NOT NULL,
    "descriptionEn" VARCHAR(300),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "VehiclePart_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_plateNumber_key" ON "Vehicle"("plateNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_vinOrChassis_key" ON "Vehicle"("vinOrChassis");

-- CreateIndex
CREATE INDEX "Vehicle_model_idx" ON "Vehicle"("model");

-- CreateIndex
CREATE INDEX "Vehicle_updatedAt_idx" ON "Vehicle"("updatedAt");

-- CreateIndex
CREATE INDEX "VehiclePart_vehicleId_updatedAt_idx" ON "VehiclePart"("vehicleId", "updatedAt");

-- CreateIndex
CREATE INDEX "VehiclePart_descriptionRu_idx" ON "VehiclePart"("descriptionRu");

-- CreateIndex
CREATE INDEX "VehiclePart_descriptionEn_idx" ON "VehiclePart"("descriptionEn");

-- CreateIndex
CREATE UNIQUE INDEX "VehiclePart_vehicleId_stockCode_key" ON "VehiclePart"("vehicleId", "stockCode");

-- AddForeignKey
ALTER TABLE "VehiclePart" ADD CONSTRAINT "VehiclePart_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
