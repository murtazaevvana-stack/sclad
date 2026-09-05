-- Keep the existing first photo fields intact and add two optional gallery slots.
ALTER TABLE "Vehicle"
ADD COLUMN "imageFile2" VARCHAR(180),
ADD COLUMN "imageFile3" VARCHAR(180);

ALTER TABLE "Material"
ADD COLUMN "imagePath2" VARCHAR(600),
ADD COLUMN "imagePath3" VARCHAR(600);

-- Separate part numbers from the human-readable descriptions.
ALTER TABLE "VehiclePart"
ADD COLUMN "originalPartNumber" VARCHAR(300),
ADD COLUMN "analogPartNumber" VARCHAR(300);
