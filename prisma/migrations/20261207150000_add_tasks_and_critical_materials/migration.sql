CREATE TYPE "UserTaskPriority" AS ENUM ('NORMAL', 'IMPORTANT', 'URGENT');
CREATE TYPE "UserTaskStatus" AS ENUM ('NEW', 'IN_PROGRESS', 'DONE');
CREATE TYPE "UserTaskNotificationType" AS ENUM ('REMINDER', 'OVERDUE');

ALTER TABLE "WarehouseMaterial"
ADD COLUMN "isCritical" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "UserTask" (
    "id" UUID NOT NULL,
    "ownerId" VARCHAR(100) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "priority" "UserTaskPriority" NOT NULL DEFAULT 'NORMAL',
    "status" "UserTaskStatus" NOT NULL DEFAULT 'NEW',
    "dueAt" TIMESTAMPTZ(3),
    "reminderAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "UserTask_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "UserTaskNotification" (
    "id" UUID NOT NULL,
    "taskId" UUID NOT NULL,
    "ownerId" VARCHAR(100) NOT NULL,
    "type" "UserTaskNotificationType" NOT NULL,
    "dedupeKey" VARCHAR(180) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMPTZ(3),
    CONSTRAINT "UserTaskNotification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "UserTaskNotification_dedupeKey_key"
ON "UserTaskNotification"("dedupeKey");
CREATE INDEX "UserTask_ownerId_status_dueAt_idx"
ON "UserTask"("ownerId", "status", "dueAt");
CREATE INDEX "UserTask_ownerId_updatedAt_idx"
ON "UserTask"("ownerId", "updatedAt");
CREATE INDEX "UserTaskNotification_ownerId_readAt_createdAt_idx"
ON "UserTaskNotification"("ownerId", "readAt", "createdAt");
CREATE INDEX "UserTaskNotification_taskId_createdAt_idx"
ON "UserTaskNotification"("taskId", "createdAt");

ALTER TABLE "UserTaskNotification"
ADD CONSTRAINT "UserTaskNotification_taskId_fkey"
FOREIGN KEY ("taskId") REFERENCES "UserTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;
