/**
 * Message Parser
 * One WebSocket message is one JSON object. There is no state between
 * messages, so a broken one cannot affect those after it.
 */

import { ILogger } from '../../types/logger'

export interface ParsedMessage {
  data: any
  timestamp: number
}

type RawMessage = Buffer | string | ArrayBuffer | Buffer[]

function toText(data: RawMessage): string {
  if (typeof data === 'string') return data
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf-8')
  if (Buffer.isBuffer(data)) return data.toString('utf-8')
  return Buffer.from(data).toString('utf-8')
}

export class MessageParser {
  constructor(private readonly logger: ILogger) {}

  /** Returns null for anything that is not a JSON object. */
  parse(raw: RawMessage): ParsedMessage | null {
    const text = toText(raw)
    try {
      const data = JSON.parse(text)
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        return { data, timestamp: Date.now() }
      }
    } catch {
      // reported below, without content
    }
    this.logger.warn('MessageNotJson', { length: text.length })
    return null
  }
}
