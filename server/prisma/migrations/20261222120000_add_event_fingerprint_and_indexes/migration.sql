-- AlterTable: add a stable fingerprint to SecurityEvent (nullable = no key known)
ALTER TABLE "SecurityEvent" ADD COLUMN "fingerprint" TEXT;

-- Backfill open integrity events, taking the path from the message ("File modified: /path").
-- "updatedAt" is deliberately left untouched.
-- Length limit: B-tree entries may be at most about 2700 bytes; the server hashes long keys.
UPDATE "SecurityEvent" SET "fingerprint" = 'integrity:' || substring("message" from '^[^:]+: (.+)$')
WHERE "type" = 'integrity' AND "status" IN ('open', 'ack') AND "fingerprint" IS NULL
  AND "message" ~ '^[^:]+: .+$' AND length("message") <= 400;

-- CreateIndex
CREATE INDEX "SecurityEvent_machineId_fingerprint_idx" ON "SecurityEvent"("machineId", "fingerprint");

-- CreateIndex
CREATE INDEX "SecurityEvent_machineId_status_severity_idx" ON "SecurityEvent"("machineId", "status", "severity");

-- CreateIndex
CREATE INDEX "VulnerabilityMatch_packageId_idx" ON "VulnerabilityMatch"("packageId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");
