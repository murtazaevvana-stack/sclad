CREATE TABLE "SapApprover" (
    "id" UUID NOT NULL,
    "employeeName" VARCHAR(180) NOT NULL,
    "sapAccount" VARCHAR(120) NOT NULL,
    "approvalScope" VARCHAR(240),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SapApprover_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SapApprover_sapAccount_key" ON "SapApprover"("sapAccount");
CREATE INDEX "SapApprover_employeeName_idx" ON "SapApprover"("employeeName");
CREATE INDEX "SapApprover_updatedAt_idx" ON "SapApprover"("updatedAt");
