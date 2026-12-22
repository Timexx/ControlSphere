export interface ILogger {
  debug(event: string, meta?: Record<string, unknown>): void
  info(event: string, meta?: Record<string, unknown>): void
  warn(event: string, meta?: Record<string, unknown>): void
  error(event: string, meta?: Record<string, unknown>): void
}

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

const LEVELS: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 }

/** Level from LOG_LEVEL; anything missing or unknown means `info`. */
export function resolveLogLevel(value: string | undefined = process.env.LOG_LEVEL): LogLevel {
  const level = (value || '').trim().toLowerCase()
  return Object.prototype.hasOwnProperty.call(LEVELS, level) ? (level as LogLevel) : 'info'
}

/**
 * Never pass secrets, key fragments, terminal input/output or command text to
 * a logger, at any level: the journal is readable by more people than the UI.
 * Log ids, types and lengths instead.
 */
export class ConsoleLogger implements ILogger {
  private readonly threshold: number

  constructor(level: LogLevel = resolveLogLevel()) {
    this.threshold = LEVELS[level]
  }

  debug(event: string, meta: Record<string, unknown> = {}): void {
    if (this.threshold > LEVELS.debug) return
    console.debug(`[DEBUG] ${event}`, meta)
  }

  info(event: string, meta: Record<string, unknown> = {}): void {
    if (this.threshold > LEVELS.info) return
    console.info(`[INFO] ${event}`, meta)
  }

  warn(event: string, meta: Record<string, unknown> = {}): void {
    if (this.threshold > LEVELS.warn) return
    console.warn(`[WARN] ${event}`, meta)
  }

  error(event: string, meta: Record<string, unknown> = {}): void {
    console.error(`[ERROR] ${event}`, meta)
  }
}
