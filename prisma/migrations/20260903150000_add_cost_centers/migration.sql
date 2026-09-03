CREATE TABLE "CostCenter" (
    "id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "objectName" VARCHAR(180) NOT NULL,
    "employees" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CostCenter_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CostCenter_code_key" ON "CostCenter"("code");
CREATE INDEX "CostCenter_objectName_idx" ON "CostCenter"("objectName");
CREATE INDEX "CostCenter_updatedAt_idx" ON "CostCenter"("updatedAt");
