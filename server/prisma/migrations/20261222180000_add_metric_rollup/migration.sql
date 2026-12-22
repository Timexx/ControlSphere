-- Condensed metrics: 5-minute, hourly and daily values per machine
CREATE TABLE "MetricRollup" (
    "machineId" TEXT NOT NULL,
    "resolution" INTEGER NOT NULL,
    "bucketStart" TIMESTAMP(3) NOT NULL,
    "samples" INTEGER NOT NULL,
    "cpuAvg" DOUBLE PRECISION NOT NULL,
    "cpuMin" DOUBLE PRECISION NOT NULL,
    "cpuMax" DOUBLE PRECISION NOT NULL,
    "ramAvg" DOUBLE PRECISION NOT NULL,
    "ramMin" DOUBLE PRECISION NOT NULL,
    "ramMax" DOUBLE PRECISION NOT NULL,
    "ramTotal" DOUBLE PRECISION NOT NULL,
    "diskAvg" DOUBLE PRECISION NOT NULL,
    "diskMin" DOUBLE PRECISION NOT NULL,
    "diskMax" DOUBLE PRECISION NOT NULL,
    "diskTotal" DOUBLE PRECISION NOT NULL,
    "uptime" INTEGER NOT NULL,

    CONSTRAINT "MetricRollup_pkey" PRIMARY KEY ("machineId", "resolution", "bucketStart")
);

CREATE INDEX "MetricRollup_resolution_bucketStart_idx" ON "MetricRollup"("resolution", "bucketStart");

ALTER TABLE "MetricRollup" ADD CONSTRAINT "MetricRollup_machineId_fkey" FOREIGN KEY ("machineId") REFERENCES "Machine"("id") ON DELETE CASCADE ON UPDATE CASCADE;
