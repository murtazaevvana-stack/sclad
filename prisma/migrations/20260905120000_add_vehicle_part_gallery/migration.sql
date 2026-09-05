-- Preserve the existing main photo and add two optional gallery slots.
ALTER TABLE "VehiclePart"
ADD COLUMN "imagePath2" VARCHAR(600),
ADD COLUMN "imagePath3" VARCHAR(600);
