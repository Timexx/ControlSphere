import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { guardMachineAccess } from '@/lib/route-guards'

// resolution: MetricRollup minutes, null reads raw values (only kept for 7 days). bucket: minutes per point
const RANGES = {
  '24h': { hours: 24, resolution: null, bucket: 2 },
  '7d': { hours: 168, resolution: 5, bucket: 15 },
  '30d': { hours: 720, resolution: 60, bucket: 60 },
  '90d': { hours: 2160, resolution: 60, bucket: 180 },
  '1y': { hours: 8760, resolution: 1440, bucket: 1440 },
}

interface Row {
  timestamp: Date
  cpuUsage: number
  ramUsage: number
  diskUsage: number
  samples: number
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const guard = await guardMachineAccess(id, 'read')
  if (!guard.ok) return guard.response
  try {
    const range = new URL(request.url).searchParams.get('range') ?? ''
    const rangeKey = Object.hasOwn(RANGES, range) ? (range as keyof typeof RANGES) : '7d'
    const { hours, resolution, bucket } = RANGES[rangeKey]

    // Start on a point boundary so that the first point is complete
    const step = bucket * 60_000
    const start = new Date(Math.floor((Date.now() - hours * 3_600_000) / step) * step)
    // Without the Z: the columns hold UTC without time zone, a Date would depend on the session time zone
    const since = start.toISOString().slice(0, -1)

    // GROUP BY 1: a repeated date_bin would get its own parameter and not match the SELECT expression
    const rows = resolution === null
      ? await prisma.$queryRaw<Row[]>`
          SELECT date_bin(make_interval(mins => ${bucket}::int), "timestamp", TIMESTAMP '2000-01-01') AS "timestamp",
            round(avg("cpuUsage")::numeric, 2)::float8 AS "cpuUsage",
            round(avg("ramUsage")::numeric, 2)::float8 AS "ramUsage",
            round(avg("diskUsage")::numeric, 2)::float8 AS "diskUsage",
            count(*)::int AS "samples"
          FROM "Metric"
          WHERE "machineId" = ${id} AND "timestamp" >= ${since}::timestamp
          GROUP BY 1
          ORDER BY 1`
      : await prisma.$queryRaw<Row[]>`
          SELECT date_bin(make_interval(mins => ${bucket}::int), "bucketStart", TIMESTAMP '2000-01-01') AS "timestamp",
            round((sum("cpuAvg" * "samples") / sum("samples"))::numeric, 2)::float8 AS "cpuUsage",
            round((sum("ramAvg" * "samples") / sum("samples"))::numeric, 2)::float8 AS "ramUsage",
            round((sum("diskAvg" * "samples") / sum("samples"))::numeric, 2)::float8 AS "diskUsage",
            sum("samples")::int AS "samples"
          FROM "MetricRollup"
          WHERE "machineId" = ${id} AND "resolution" = ${resolution}::int AND "bucketStart" >= ${since}::timestamp
          GROUP BY 1
          ORDER BY 1`

    return NextResponse.json({
      points: rows.map(({ timestamp, cpuUsage, ramUsage, diskUsage }) => ({
        timestamp: timestamp.toISOString(),
        cpuUsage,
        ramUsage,
        diskUsage,
      })),
      bucketMinutes: bucket,
      sampleCount: rows.reduce((sum, row) => sum + row.samples, 0),
      rangeKey,
      rangeHours: hours,
    })
  } catch (error) {
    console.error('Error fetching historical analytics:', error)
    return NextResponse.json(
      { error: 'Failed to fetch analytics' },
      { status: 500 }
    )
  }
}
