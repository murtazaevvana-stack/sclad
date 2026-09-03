CREATE TABLE "Contact" (
    "id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "phone1Label" VARCHAR(60),
    "phone1" VARCHAR(40),
    "phone2Label" VARCHAR(60),
    "phone2" VARCHAR(40),
    "phone3Label" VARCHAR(60),
    "phone3" VARCHAR(40),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Contact_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Contact_name_idx" ON "Contact"("name");
CREATE INDEX "Contact_email_idx" ON "Contact"("email");
CREATE INDEX "Contact_updatedAt_idx" ON "Contact"("updatedAt");
