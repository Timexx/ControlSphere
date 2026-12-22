-- AlterTable
ALTER TABLE "Machine" ADD COLUMN "securityChecks" TEXT, ADD COLUMN "vulnCheck" TEXT;

-- AlterTable
ALTER TABLE "VMPackage" ADD COLUMN "arch" TEXT NOT NULL DEFAULT '', ADD COLUMN "sourceName" TEXT, ADD COLUMN "sourceVersion" TEXT;

-- AlterTable
ALTER TABLE "VulnerabilityMatch" ADD COLUMN "fixedVersion" TEXT;

-- CreateTable
CREATE TABLE "OsvRecord" (
    "id" TEXT NOT NULL,
    "modified" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OsvRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VMPackage_machineId_name_arch_key" ON "VMPackage"("machineId", "name", "arch");
