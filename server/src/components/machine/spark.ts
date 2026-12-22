export interface SparkPoint {
  time: number
  value: number
}

export const SPARK_WIDTH = 300
export const SPARK_HEIGHT = 62

/** Smooth curve over the points; x follows the time, so gaps keep their width. */
export function sparkPath(points: SparkPoint[], ceiling: number): string {
  if (points.length < 2) return ''
  const first = points[0].time
  const span = points[points.length - 1].time - first || 1
  const xy = points.map(({ time, value }) => [
    ((time - first) / span) * SPARK_WIDTH,
    SPARK_HEIGHT - 2 - (Math.min(Math.max(value, 0), ceiling) / ceiling) * (SPARK_HEIGHT - 8),
  ])
  const f = (n: number) => n.toFixed(1)
  return xy.slice(1).reduce((path, [x, y], i) => {
    const [px, py] = xy[i]
    const mid = f((px + x) / 2)
    return `${path}C${mid} ${f(py)} ${mid} ${f(y)} ${f(x)} ${f(y)}`
  }, `M${f(xy[0][0])} ${f(xy[0][1])}`)
}
